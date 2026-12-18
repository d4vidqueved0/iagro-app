/**
 * Confirmación modal (UI Etapa 1): reemplaza a `Alert.alert` con el `Dialog` de components/ui
 * (@rn-primitives/dialog, en el `<PortalHost />`), **sin animaciones de entrada** (CLAUDE.md
 * §5.9, RAM en equipos de 4 GB). Ícono en círculo suave, título, descripción y dos botones de
 * ≥ 48 px. `useConfirm()` devuelve `Promise<boolean>`: `true` solo si se toca la acción.
 *
 * Una sola confirmación a la vez: si se pide otra mientras hay una abierta, la anterior se
 * resuelve como cancelada. Sin proveedor (componentes aislados en pruebas) se resuelve `false`:
 * nunca se ejecuta una acción destructiva sin que alguien la haya confirmado.
 */
import { CircleQuestionMark, TriangleExclamationPoint, Trash2, type LucideIcon } from 'lucide-react-native';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export type VarianteConfirmacion = 'default' | 'warning' | 'destructive';

export interface OpcionesConfirmacion {
  titulo: string;
  descripcion?: string;
  /** Texto de la acción (p. ej. «Eliminar»). Por defecto «Confirmar». */
  confirmar?: string;
  /** Texto para volver sin hacer nada. Por defecto «Cancelar». */
  cancelar?: string;
  variante?: VarianteConfirmacion;
  /** Reemplaza el ícono por defecto de la variante. */
  icono?: LucideIcon;
}

export type Confirmar = (opciones: OpcionesConfirmacion) => Promise<boolean>;

const VISUAL: Record<VarianteConfirmacion, { icono: LucideIcon; fondo: string; color: string }> = {
  default: { icono: CircleQuestionMark, fondo: 'bg-primary-soft', color: paleta.primary },
  warning: { icono: TriangleExclamationPoint, fondo: 'bg-warning-soft', color: paleta.warningStrong },
  destructive: { icono: Trash2, fondo: 'bg-destructive-soft', color: paleta.destructive },
};

const ConfirmContext = createContext<Confirmar | null>(null);

interface Pendiente {
  opciones: OpcionesConfirmacion;
  resolver: (ok: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [actual, setActual] = useState<Pendiente | null>(null);
  // Copia síncrona: resolver dos veces (toque + cierre del diálogo) no tiene efecto.
  const vigente = useRef<Pendiente | null>(null);

  const responder = useCallback((ok: boolean) => {
    const p = vigente.current;
    if (p === null) return;
    vigente.current = null;
    setActual(null);
    p.resolver(ok);
  }, []);

  const confirmar = useCallback<Confirmar>(
    (opciones) =>
      new Promise<boolean>((resolver) => {
        vigente.current?.resolver(false);
        const p = { opciones, resolver };
        vigente.current = p;
        setActual(p);
      }),
    [],
  );

  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      {actual !== null && <DialogoConfirmacion opciones={actual.opciones} onResponder={responder} />}
    </ConfirmContext.Provider>
  );
}

/** Pide confirmación; sin `ConfirmProvider` resuelve `false`. */
export function useConfirm(): Confirmar {
  const contexto = useContext(ConfirmContext);
  return useMemo(() => contexto ?? (() => Promise.resolve(false)), [contexto]);
}

export function DialogoConfirmacion({
  opciones,
  onResponder,
}: {
  opciones: OpcionesConfirmacion;
  onResponder: (ok: boolean) => void;
}) {
  const variante = opciones.variante ?? 'default';
  const visual = VISUAL[variante];
  const Icono = opciones.icono ?? visual.icono;
  return (
    <Dialog
      open
      onOpenChange={(abierto) => {
        if (!abierto) onResponder(false);
      }}
    >
      <DialogContent ocultarCerrar testID="confirm-dialog">
        <View className={cn('h-14 w-14 items-center justify-center self-center rounded-full', visual.fondo)}>
          <Icono size={28} color={visual.color} strokeWidth={2} />
        </View>
        <DialogHeader className="items-center pr-0">
          <DialogTitle className="text-center">{opciones.titulo}</DialogTitle>
          {opciones.descripcion !== undefined && opciones.descripcion !== '' && (
            <DialogDescription className="text-center text-base leading-6">{opciones.descripcion}</DialogDescription>
          )}
        </DialogHeader>
        {/* Apilados a lo ancho: textos largos («Seguir editando») caben y se tocan con el pulgar. */}
        <DialogFooter className="flex-col justify-start gap-2">
          <Button
            variant={variante === 'destructive' ? 'destructive' : 'default'}
            className="w-full"
            onPress={() => onResponder(true)}
          >
            {opciones.confirmar ?? 'Confirmar'}
          </Button>
          <Button variant="outline" className="w-full" onPress={() => onResponder(false)}>
            {opciones.cancelar ?? 'Cancelar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
