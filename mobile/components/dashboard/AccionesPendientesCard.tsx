/**
 * Acciones pendientes del agricultor (Bloque 4): controles de tratamiento atrasados,
 * observaciones que piden antecedentes y registros sin sincronizar.
 * UX Etapa B: filas con ícono por tipo y estado vacío «Todo al día».
 */
import { useRouter } from 'expo-router';
import { CircleCheck, ClipboardCheck, CloudUpload, FileQuestionMark } from 'lucide-react-native';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FilaNavegacion } from '@/components/ui/fila-navegacion';
import { DIAS_SIN_CONTROL, type AccionesPendientes } from '@/db/repositories/dashboard';
import { plural } from '@/lib/plural';
import { formatearFecha } from '@/services/format';

export function AccionesPendientesCard({ acciones }: { acciones: AccionesPendientes }) {
  const router = useRouter();
  const { controles, requiereAntecedentes, colaSinSincronizar } = acciones;
  const vacio = controles.length === 0 && requiereAntecedentes === 0 && colaSinSincronizar === 0;
  return (
    <Card testID="acciones-pendientes">
      <CardHeader className="pb-2">
        <CardTitle>Acciones pendientes</CardTitle>
      </CardHeader>
      <CardContent className="gap-2">
        {vacio && (
          <EmptyState
            compacto
            icono={CircleCheck}
            titulo="Todo al día"
            descripcion="Sin controles atrasados ni envíos pendientes."
          />
        )}
        {controles.map((c) => (
          <FilaNavegacion
            key={c.tratamiento_id}
            icono={ClipboardCheck}
            titulo={`Registrar control: ${c.producto}`}
            detalle={
              c.ultimo_control === null
                ? `Sin controles registrados (${c.estado})`
                : `Último control ${formatearFecha(c.ultimo_control)} · hace más de ${DIAS_SIN_CONTROL} días`
            }
            onPress={() => router.push({ pathname: '/tratamientos/[id]', params: { id: c.tratamiento_id } })}
          />
        ))}
        {requiereAntecedentes > 0 && (
          <FilaNavegacion
            icono={FileQuestionMark}
            tono="aviso"
            titulo={`${plural(requiereAntecedentes, 'observación requiere', 'observaciones requieren')} antecedentes`}
            detalle="El agrónomo pidió más información"
            onPress={() => router.push('/observaciones')}
          />
        )}
        {colaSinSincronizar > 0 && (
          <FilaNavegacion
            icono={CloudUpload}
            tono="neutro"
            titulo={`${plural(colaSinSincronizar, 'registro')} esperando envío`}
            detalle="Están guardados en el teléfono y se enviarán al recuperar la conexión"
            onPress={() => router.push('/estado')}
          />
        )}
      </CardContent>
    </Card>
  );
}
