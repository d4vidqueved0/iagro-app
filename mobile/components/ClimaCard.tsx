import { CloudRain, Droplets, Thermometer } from 'lucide-react-native';
import { View } from 'react-native';

import { OpenMeteoAttribution } from '@/components/OpenMeteoAttribution';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Dato } from '@/components/ui/dato';
import { Text } from '@/components/ui/text';
import { formatearFechaHora } from '@/services/format';
import { leerSnapshotGuardado } from '@/services/openMeteo';

interface ClimaCardProps {
  snapshotRaw: string | null;
  tieneUbicacion: boolean;
}

function fmt(v: number | null, unidad: string): string {
  return v === null ? '—' : `${v} ${unidad}`;
}

/**
 * Clima horario del momento de la observación, con atribución obligatoria a Open-Meteo.
 * UX Etapa C: los tres valores como datos destacados con ícono.
 */
export function ClimaCard({ snapshotRaw, tieneUbicacion }: ClimaCardProps) {
  const clima = leerSnapshotGuardado(snapshotRaw);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Clima en la hora de la observación</CardTitle>
      </CardHeader>
      <CardContent className="gap-2">
        {clima !== null ? (
          <>
            <View className="flex-row gap-2">
              <Dato valor={fmt(clima.temperatura, clima.unidades.temperatura)} rotulo="Temperatura" icono={Thermometer} />
              <Dato valor={fmt(clima.humedad_relativa, clima.unidades.humedad_relativa)} rotulo="Humedad relativa" icono={Droplets} />
              <Dato valor={fmt(clima.precipitacion, clima.unidades.precipitacion)} rotulo="Precipitación" icono={CloudRain} />
            </View>
            <Text variant="meta">
              Hora del dato: {formatearFechaHora(clima.hora_dato)}
              {clima.timestamp_consulta !== '' ? ` · consultado ${formatearFechaHora(clima.timestamp_consulta)}` : ''}
            </Text>
          </>
        ) : (
          <Text variant="cuerpo">
            {tieneUbicacion
              ? 'Pendiente: se consultará al sincronizar con conexión.'
              : 'No disponible: la observación no tiene ubicación.'}
          </Text>
        )}
      </CardContent>
      <CardFooter className="pt-1">
        <OpenMeteoAttribution />
      </CardFooter>
    </Card>
  );
}
