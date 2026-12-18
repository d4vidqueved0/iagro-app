import { View } from 'react-native';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { formatearFechaHora } from '@/services/format';
import { ETIQUETA_REVISION, type RevisionObservacion } from '@/types/fase8';

interface Props {
  revision: RevisionObservacion;
  /** Nombre visible del agrónomo que dictaminó, si la réplica lo conoce. */
  revisor?: string | null;
  /** `true` si el dictamen está en la cola, aún sin confirmar por el servidor. */
  pendienteDeEnvio?: boolean;
}

/**
 * Dictamen PROFESIONAL, separado de la predicción preliminar de la IA (CLAUDE.md §1, Fase 8).
 * El aviso legal completo vive en Cuenta → Avisos legales (skill §4). Borde izquierdo verde
 * bosque: se distingue a simple vista como la resolución profesional, no como un dato más.
 */
export function DictamenCard({ revision, revisor = null, pendienteDeEnvio = false }: Props) {
  const estado = revision.estado_revision;
  // Tras un reinicio (el agricultor respondió a «requiere antecedentes»), el comentario previo se
  // conserva como antecedente: se rotula como dictamen anterior, con su autor y fecha.
  const anterior = estado === 'pendiente_revision' && revision.comentario_agronomo !== null;
  return (
    <Card testID="dictamen-card" className="border-l-4 border-l-primary">
      <CardHeader>
        <CardTitle>Dictamen agronómico</CardTitle>
      </CardHeader>
      <CardContent className="gap-2">
        <View accessible accessibilityLabel={`Estado: ${ETIQUETA_REVISION[estado]}`}>
          <StatusBadge tipo="revision" estado={estado} />
        </View>
        {anterior && (
          <Text variant="etiqueta" testID="dictamen-anterior">
            Dictamen anterior
          </Text>
        )}
        {(estado !== 'pendiente_revision' || anterior) && (
          <Text variant="meta">
            {revisor ?? 'Agrónomo asignado'}
            {revision.fecha_revision !== null ? ` · ${formatearFechaHora(revision.fecha_revision)}` : ''}
            {pendienteDeEnvio ? ' · pendiente de envío' : ''}
          </Text>
        )}
        {revision.comentario_agronomo !== null && (
          <View className="rounded-lg bg-background p-3">
            <Text variant="cuerpo" className="text-titulo">
              {revision.comentario_agronomo}
            </Text>
          </View>
        )}
      </CardContent>
    </Card>
  );
}
