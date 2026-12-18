/**
 * Resumen del predio en el Dashboard (Bloque 4): superficie, subparcelas y estado orientativo.
 * UX Etapa B: los conteos se muestran como datos destacados con ícono, el aviso de IA usa el
 * `DisclaimerBanner` oficial (compacto) y la tarjeta reúne los accesos a la ficha y al mapa.
 */
import { useRouter } from 'expo-router';
import { CircleCheck, CircleDashed, FileText, Map, TriangleExclamationPoint } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dato } from '@/components/ui/dato';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { Skeleton } from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import type { ResumenPredio } from '@/db/repositories/dashboard';
import { plural } from '@/lib/plural';
import { formatearHectareas } from '@/services/geo/poligono';
import type { PredioLocal } from '@/types/local';

/**
 * Superficie del predio (P2): la suma de sus subparcelas cuando existen; si no, la declarada.
 * Solo sin ninguna de las dos queda «sin registrar».
 */
export function textoSuperficie(superficieHa: number | null, resumen: Pick<ResumenPredio, 'areaHa'>): string {
  if (resumen.areaHa > 0) return formatearHectareas(resumen.areaHa);
  if (superficieHa !== null && superficieHa > 0) return formatearHectareas(superficieHa);
  return 'Superficie sin registrar';
}

export function ResumenPredioCard({ predio, resumen }: { predio: PredioLocal; resumen: ResumenPredio | null }) {
  const router = useRouter();
  const e = resumen?.porEstado;
  return (
    <Card testID="resumen-predio">
      <CardHeader>
        <CardTitle>{predio.nombre}</CardTitle>
        {resumen === null ? (
          <Skeleton className="h-3 w-2/5" />
        ) : (
          <Text variant="meta">
            {textoSuperficie(predio.superficie_ha, resumen)} · {plural(resumen.subparcelas, 'subparcela')}
          </Text>
        )}
      </CardHeader>
      <CardContent className="gap-3">
        {resumen === null ? (
          <View className="flex-row gap-2">
            <Skeleton className="h-16 flex-1 rounded-xl" />
            <Skeleton className="h-16 flex-1 rounded-xl" />
            <Skeleton className="h-16 flex-1 rounded-xl" />
          </View>
        ) : e !== undefined && resumen.subparcelas > 0 ? (
          <>
            <View className="flex-row gap-2">
              <Dato valor={e.con_signos} rotulo="Con signos (orientativo)" icono={TriangleExclamationPoint} tono="aviso" />
              <Dato valor={e.sin_signos} rotulo="Sin signos" icono={CircleCheck} tono="exito" />
              <Dato valor={e.sin_clasificar + e.sin_datos} rotulo="Sin datos o sin clasificar" icono={CircleDashed} />
            </View>
            <DisclaimerBanner variant="ia" compacto />
          </>
        ) : (
          <Text variant="cuerpo">Aún no hay subparcelas. Delimítalas en el mapa 3D para ver su estado.</Text>
        )}
        <View className="flex-row gap-2">
          <Button
            variant="outline"
            icono={Map}
            className="flex-1 px-2"
            onPress={() => router.push({ pathname: '/predios/[id]/mapa', params: { id: predio.id } })}
          >
            Mapa 3D
          </Button>
          <Button
            variant="outline"
            icono={FileText}
            className="flex-1 px-2"
            onPress={() => router.push({ pathname: '/predios/[id]', params: { id: predio.id } })}
          >
            Ficha
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}
