/**
 * Cultivo de la observación (P2): variedad de trigo (copia fija al capturar), subparcela con su
 * superficie y fecha de siembra. Datos con `FilaDato`, sin banner (no es un resultado de IA).
 */
import { View } from 'react-native';

import { Card } from '@/components/ui/card';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaDato } from '@/components/ui/fila-dato';
import { etiquetaVariedad } from '@/lib/variedadesTrigo';
import { formatearFecha } from '@/services/format';
import { formatearHectareas } from '@/services/geo/poligono';

interface Props {
  variedad: string;
  subparcela: { nombre: string; area_hectareas: number; fecha_siembra: string | null } | null;
}

export function CultivoObservacion({ variedad, subparcela }: Props) {
  return (
    <View className="gap-2" testID="cultivo-observacion">
      <EncabezadoSeccion titulo="Cultivo" />
      <Card className="py-1">
        <FilaDato etiqueta="Variedad" valor={`Trigo ${etiquetaVariedad(variedad)}`} />
        <FilaDato
          etiqueta="Subparcela · ha"
          valor={
            subparcela !== null
              ? `${subparcela.nombre} · ${formatearHectareas(subparcela.area_hectareas)}`
              : 'Sin subparcela'
          }
        />
        <FilaDato
          etiqueta="Fecha de siembra"
          valor={subparcela?.fecha_siembra != null ? formatearFecha(subparcela.fecha_siembra) : 'Sin registrar'}
          ultima
        />
      </Card>
    </View>
  );
}
