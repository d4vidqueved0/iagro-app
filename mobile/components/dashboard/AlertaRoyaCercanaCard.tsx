/**
 * Alertas de roya amarilla confirmada por un agrónomo en predios cercanos (Inicio). Solo muestra
 * la distancia aproximada, la fecha y el predio PROPIO afectado: nunca el predio, el dueño ni la
 * ubicación de origen. Orientativa: pide inspeccionar y lleva el aviso compacto `alerta`.
 * Sin alertas vigentes no se muestra.
 */
import { Siren } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardTitle } from '@/components/ui/card';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { formatearFecha } from '@/services/format';
import { textoDistancia, type AlertaRoyaRecibidaVista } from '@/types/alertaRoya';

interface Props {
  alertas: readonly AlertaRoyaRecibidaVista[];
  userId: string;
  onInspeccionar: (predioId: string) => void;
}

export function AlertaRoyaCercanaCard({ alertas, userId, onInspeccionar }: Props) {
  if (alertas.length === 0) return null;
  return (
    <Card testID="alerta-roya-cercana" className="gap-3 border-l-4 border-l-destructive">
      <View className="flex-row items-center gap-2">
        <Siren size={22} color={paleta.destructive} />
        <CardTitle className="flex-1">Roya amarilla cerca de tu predio</CardTitle>
      </View>
      {alertas.map((a) => (
        <View key={a.id} className="gap-2 border-t border-border pt-3" testID="alerta-roya-cercana-item">
          <Text variant="tarjeta">
            A {textoDistancia(a.distancia_km_aprox)} de {a.predio_nombre}
          </Text>
          <Text>
            Un agrónomo confirmó roya amarilla el {formatearFecha(a.fecha_deteccion)}. Revisa tu trigo, sobre todo
            las hojas con manchas o pústulas amarillas en franjas.
          </Text>
          <Text variant="meta">Vigente hasta {formatearFecha(a.expira_at)}</Text>
          {a.predio_user_id === userId && (
            <Button variant="outline" onPress={() => onInspeccionar(a.predio_id)}>
              Registrar inspección
            </Button>
          )}
        </View>
      ))}
      <DisclaimerBanner variant="alerta" compacto />
    </Card>
  );
}
