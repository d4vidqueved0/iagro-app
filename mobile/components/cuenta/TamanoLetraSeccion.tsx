/**
 * Preferencia de tamaño de letra (QA 2026-12). Cambia al instante en toda la app y se guarda en
 * el teléfono; solo crece el texto (`components/ui/texto-base.tsx`), no los márgenes.
 */
import { Type } from 'lucide-react-native';
import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { Segmentos } from '@/components/ui/segmentos';
import { Text } from '@/components/ui/text';
import { ETIQUETA_NIVEL_TEXTO, NIVELES_TEXTO, useEscalaTexto } from '@/hooks/useEscalaTexto';
import { paleta } from '@/lib/paleta';

const OPCIONES = NIVELES_TEXTO.map((n) => ({ valor: n, etiqueta: ETIQUETA_NIVEL_TEXTO[n] }));

export function TamanoLetraSeccion() {
  const { nivel, setNivel } = useEscalaTexto();
  return (
    <Card className="gap-3" testID="tamano-letra">
      <View className="flex-row items-center gap-3">
        <Type size={22} color={paleta.primary} />
        <View className="flex-1 gap-0.5">
          <Text variant="tarjeta">Tamaño de letra</Text>
          <Text variant="meta">Se aplica en toda la aplicación</Text>
        </View>
      </View>
      <Segmentos opciones={OPCIONES} valor={nivel} onCambiar={setNivel} />
    </Card>
  );
}
