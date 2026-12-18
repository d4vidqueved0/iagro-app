import type { ReactNode } from 'react';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { FotoCifradaImage } from '@/components/FotoCifradaImage';
import { EvolucionBadge } from '@/components/seguimiento/EvolucionBadge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatearFecha } from '@/services/format';
import type { AntesDespues as Par } from '@/services/seguimiento';
import type { FotografiaLocal } from '@/types/local';

function Foto({
  foto,
  titulo,
  detalle,
  pie,
}: {
  foto: FotografiaLocal;
  titulo: string;
  detalle: string;
  pie?: ReactNode;
}) {
  return (
    <View className="flex-1 gap-1">
      <Text className="text-sm font-semibold text-titulo">{titulo}</Text>
      {foto.local_path !== null ? (
        <FotoCifradaImage localPath={foto.local_path} className="aspect-square w-full rounded-lg" />
      ) : (
        <View className="aspect-square w-full items-center justify-center rounded-lg border border-dashed border-input bg-muted p-2">
          <Text className="text-center text-xs font-medium text-meta">Se descargará con conexión</Text>
        </View>
      )}
      <Text className="text-xs font-medium text-meta">{detalle}</Text>
      {pie}
    </View>
  );
}

/**
 * Comparación antes vs. después (Bloque 3): primera foto del diagnóstico inicial junto a la del
 * control más reciente con foto. Las fotos se descifran solo en memoria.
 */
export function AntesDespues({ par, fechaAntes }: { par: Par; fechaAntes: string }) {
  const { control } = par;
  return (
    <Card testID="antes-despues">
      <CardHeader>
        <CardTitle>Antes y después</CardTitle>
      </CardHeader>
      <CardContent className="gap-2">
        <View className="flex-row gap-3">
          <Foto foto={par.antes} titulo="Antes" detalle={`Diagnóstico · ${formatearFecha(fechaAntes)}`} />
          <Foto
            foto={par.despues}
            titulo="Después"
            detalle={`Control · ${formatearFecha(control.fecha_observacion)}`}
            // La evolución describe el control: va bajo la foto «Después».
            pie={
              control.evolucion_observada !== null ? (
                <EvolucionBadge evolucion={control.evolucion_observada} className="self-start" />
              ) : undefined
            }
          />
        </View>
      </CardContent>
    </Card>
  );
}
