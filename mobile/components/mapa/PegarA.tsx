/**
 * «Pegar a…»: elige una subparcela vecina y uno de sus lados; el rectángulo queda alineado y
 * pegado por fuera de ese lado, compartiendo el borde sin solaparse.
 */
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { BotonPaso } from '@/components/mapa/ControlMedida';
import { ladosPegables } from '@/services/geo/rectangulo';
import type { SubparcelaGeo } from '@/services/geo/solape';

interface PegarAProps {
  vecinas: readonly SubparcelaGeo[];
  pegadoA: { vecinaId: string; indice: number } | null;
  onPegar: (vecina: SubparcelaGeo, indice: number) => void;
  onSoltar: () => void;
}

export function PegarA({ vecinas, pegadoA, onPegar, onSoltar }: PegarAProps) {
  const [vecinaId, setVecinaId] = useState<string | null>(pegadoA?.vecinaId ?? null);
  const vecina = vecinas.find((v) => v.id === vecinaId) ?? null;
  const lados = useMemo(() => (vecina === null ? [] : ladosPegables(vecina.geometria)), [vecina]);

  if (vecinas.length === 0) return null;
  return (
    <View className="gap-2">
      <Text className="text-sm font-semibold text-titulo">Pegar a otra subparcela</Text>
      <View className="flex-row flex-wrap gap-2">
        {vecinas.map((v) => (
          <BotonPaso key={v.id} texto={v.nombre} etiqueta={`Elegir ${v.nombre}`} activo={v.id === vecinaId} onPress={() => setVecinaId(v.id)} />
        ))}
      </View>
      {vecina !== null && (
        <>
          <Text className="text-xs font-medium text-meta">¿En qué lado de «{vecina.nombre}»?</Text>
          <View className="flex-row flex-wrap gap-2">
            {lados.map((l) => (
              <BotonPaso
                key={l.indice}
                texto={`${l.orientacion} · ${l.largoM} m`}
                etiqueta={`Pegar al lado ${l.orientacion} de ${vecina.nombre}, ${l.largoM} metros`}
                activo={pegadoA?.vecinaId === vecina.id && pegadoA.indice === l.indice}
                onPress={() => onPegar(vecina, l.indice)}
              />
            ))}
          </View>
        </>
      )}
      {pegadoA !== null && <BotonPaso texto="Soltar" etiqueta="Soltar la forma" onPress={onSoltar} />}
    </View>
  );
}
