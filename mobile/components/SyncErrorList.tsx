/**
 * Entradas con error permanente (p. ej. RLS 403) y reintento manual. UX Etapa C: cada error se
 * explica en lenguaje claro con el tipo de registro en español; el detalle técnico (mensaje
 * del servidor e identificador) queda plegado en «Ver detalle técnico» para soporte.
 */
import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { Text } from '@/components/ui/text';
import { listarErrores, reintentarErrores } from '@/db/repositories/syncQueue';
import { useAccionUnica } from '@/hooks/useAccionUnica';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { detalleTecnico, mensajeAmigable } from '@/lib/mensajes';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';
import type { EntidadCola } from '@/types/local';

export const ETIQUETA_ENTIDAD: Record<EntidadCola, string> = {
  predios: 'Predio',
  subparcelas: 'Subparcela',
  observaciones: 'Observación',
  fotografias: 'Fotografía',
  predicciones_ia: 'Resultado de IA',
  tratamientos: 'Tratamiento',
  dictamenes: 'Dictamen',
  prescripciones: 'Prescripción',
  anulaciones: 'Anulación de prescripción',
  aplicaciones: 'Registro de aplicación',
  alertas_roya: 'Alerta de roya a predios cercanos',
  anulaciones_alerta: 'Anulación de alerta de roya',
};

export function SyncErrorList() {
  const { db } = useDatabase();
  const { version, sincronizar } = useSync();
  const [abierto, setAbierto] = useState<string | null>(null);

  const query = useCallback(async () => {
    void version;
    return listarErrores(db);
  }, [db, version]);
  const { state } = useLocalQuery(query);
  const reintento = useAccionUnica(
    useCallback(async () => {
      await reintentarErrores(db);
      await sincronizar();
    }, [db, sincronizar]),
  );

  if (state.status !== 'ready' || state.data.length === 0) return null;

  return (
    <View className="gap-2">
      <EncabezadoSeccion titulo="Registros que no se pudieron enviar" contador={state.data.length} />
      <Text variant="meta">Siguen guardados en el teléfono. Puedes reintentar el envío cuando quieras.</Text>
      {state.data.map((e) => {
        const visible = abierto === e.id;
        return (
          <Card key={e.id} className="gap-2 border-l-4 border-l-destructive">
            <Text variant="tarjeta" className="text-sm">
              {ETIQUETA_ENTIDAD[e.entidad]} · {plural(e.intentos, 'intento')}
            </Text>
            <Text variant="cuerpo">{mensajeAmigable(e.ultimo_error ?? '', 'sincronizar')}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: visible }}
              className="min-h-12 flex-row items-center gap-1 self-start active:opacity-60"
              onPress={() => setAbierto(visible ? null : e.id)}
            >
              <Text variant="meta" className="text-primary">
                {visible ? 'Ocultar detalle técnico' : 'Ver detalle técnico'}
              </Text>
              {visible ? <ChevronUp size={16} color={paleta.primary} /> : <ChevronDown size={16} color={paleta.primary} />}
            </Pressable>
            {visible && (
              <View className="gap-1 rounded-lg bg-muted p-3">
                <Text variant="meta" selectable>
                  {detalleTecnico(e.ultimo_error ?? 'Sin detalle')}
                </Text>
                <Text variant="meta" selectable>
                  {e.entidad} · {e.entidad_id}
                </Text>
              </View>
            )}
          </Card>
        );
      })}
      <Button
        variant="outline"
        icono={RotateCcw}
        loading={reintento.enCurso}
        loadingText="Reintentando…"
        onPress={() => void reintento.ejecutar()}
      >
        Reintentar todos
      </Button>
    </View>
  );
}
