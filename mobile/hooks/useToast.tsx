/**
 * Avisos breves no intrusivos (UX Etapa A): confirmaciones y errores leves en un banner
 * superior que se cierra solo. Las confirmaciones van por `useConfirm` (components/ui/confirm-dialog).
 * Se muestra uno a la vez; los siguientes esperan en cola.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { ToastBanner } from '@/components/ui/toast';

export type TipoToast = 'exito' | 'info' | 'aviso' | 'error';

export interface Toast {
  id: number;
  tipo: TipoToast;
  mensaje: string;
}

export const DURACION_TOAST_MS: Record<TipoToast, number> = {
  exito: 4000,
  info: 4000,
  aviso: 6000,
  error: 6000,
};

export interface ApiToast {
  mostrar: (tipo: TipoToast, mensaje: string) => void;
  exito: (mensaje: string) => void;
  info: (mensaje: string) => void;
  aviso: (mensaje: string) => void;
  error: (mensaje: string) => void;
}

const ToastContext = createContext<ApiToast | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [cola, setCola] = useState<Toast[]>([]);
  const siguienteId = useRef(1);
  const actual = cola[0] ?? null;

  const cerrar = useCallback((id: number) => {
    setCola((c) => c.filter((t) => t.id !== id));
  }, []);

  const mostrar = useCallback((tipo: TipoToast, mensaje: string) => {
    const id = siguienteId.current++;
    setCola((c) => {
      // Sin duplicados seguidos (p. ej. el mismo error de red dos veces).
      const ultimo = c[c.length - 1];
      if (ultimo !== undefined && ultimo.mensaje === mensaje) return c;
      return [...c, { id, tipo, mensaje }];
    });
  }, []);

  useEffect(() => {
    if (actual === null) return undefined;
    AccessibilityInfo.announceForAccessibility(actual.mensaje);
    const t = setTimeout(() => cerrar(actual.id), DURACION_TOAST_MS[actual.tipo]);
    return () => clearTimeout(t);
  }, [actual, cerrar]);

  const api = useMemo<ApiToast>(
    () => ({
      mostrar,
      exito: (m) => mostrar('exito', m),
      info: (m) => mostrar('info', m),
      aviso: (m) => mostrar('aviso', m),
      error: (m) => mostrar('error', m),
    }),
    [mostrar],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {actual !== null && <ToastBanner key={actual.id} toast={actual} onCerrar={() => cerrar(actual.id)} />}
    </ToastContext.Provider>
  );
}

/** Sin proveedor (componentes renderizados aislados, p. ej. en pruebas) los avisos se omiten. */
const SIN_PROVEEDOR: ApiToast = {
  mostrar: () => undefined,
  exito: () => undefined,
  info: () => undefined,
  aviso: () => undefined,
  error: () => undefined,
};

export function useToast(): ApiToast {
  return useContext(ToastContext) ?? SIN_PROVEEDOR;
}
