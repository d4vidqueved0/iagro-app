/**
 * Dashboard del agrónomo (Bloque 4): conteos de su bandeja de revisión.
 * UX Etapa B: datos destacados y acción secundaria (la principal de Inicio es la captura).
 */
import { useRouter } from 'expo-router';
import { FileQuestionMark, Hourglass, Inbox } from 'lucide-react-native';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dato } from '@/components/ui/dato';
import { Text } from '@/components/ui/text';
import type { ConteosBandeja } from '@/db/repositories/dashboard';
import { plural } from '@/lib/plural';

export function BandejaResumenCard({ conteos }: { conteos: ConteosBandeja }) {
  const router = useRouter();
  return (
    <Card testID="bandeja-resumen">
      <CardHeader>
        <CardTitle>Bandeja de revisión</CardTitle>
        {/* `predios` cuenta los predios con observaciones en la bandeja, no las asignaciones. */}
        <Text variant="meta">
          {conteos.predios > 0
            ? `Observaciones de ${plural(conteos.predios, 'predio', 'predios')}`
            : 'Sin observaciones esperando tu dictamen'}
        </Text>
      </CardHeader>
      <CardContent className="gap-3">
        <View className="flex-row gap-2">
          <Dato valor={conteos.pendientes} rotulo="Por revisar" icono={Hourglass} tono={conteos.pendientes > 0 ? 'aviso' : 'neutro'} />
          <Dato valor={conteos.requiereAntecedentes} rotulo="Esperando antecedentes" icono={FileQuestionMark} />
        </View>
        <Button variant="outline" icono={Inbox} onPress={() => router.push('/gestion')}>
          Abrir bandeja
        </Button>
      </CardContent>
    </Card>
  );
}
