import { useRouter } from 'expo-router';
import { Camera, History } from 'lucide-react-native';
import { useState } from 'react';

import { FormField } from '@/components/FormField';
import { AnularPrescripcion } from '@/components/revision/AnularPrescripcion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePickerField } from '@/components/ui/date-picker-field';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { EncabezadoDetalle } from '@/components/ui/encabezado-detalle';
import { FilaDato } from '@/components/ui/fila-dato';
import { FilaNavegacion } from '@/components/ui/fila-navegacion';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { StatusBadge } from '@/components/ui/status-badge';
import { Text } from '@/components/ui/text';
import { hoyLocal, registrarAplicacionLocal } from '@/db/repositories/revision';
import { admiteControles } from '@/db/repositories/seguimiento';
import { useOperacionRevision } from '@/hooks/useOperacionRevision';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import { plural } from '@/lib/plural';
import { formatearFecha, formatearFechaHora } from '@/services/format';
import { productoMostrado, subparcelaMostrada, type TratamientoConVista } from '@/lib/tratamientos';

interface Props {
  tratamiento: TratamientoConVista;
  /** Solo el dueño del predio registra la aplicación. */
  puedeAplicar: boolean;
  /** Solo el agrónomo asignado anula, y solo mientras esté `prescrito`. */
  puedeAnular?: boolean;
  onAplicado: () => void;
}

/**
 * Prescripción de solo lectura (la copia fija es inmutable) y, si corresponde, el registro de
 * la aplicación por el dueño (`prescrito → aplicado`, sin fecha futura). Funciona offline.
 * UX Etapa C: estado con insignia, datos apilados legibles, seguimiento como acceso directo y
 * «Registrando…» con confirmación breve al aplicar.
 */
export function PrescripcionDetalle({ tratamiento: t, puedeAplicar, puedeAnular = false, onAplicado }: Props) {
  const op = useOperacionRevision();
  const router = useRouter();
  const toast = useToast();
  const [fecha, setFecha] = useState(hoyLocal(new Date()));
  const [notas, setNotas] = useState('');

  const aplicar = async (): Promise<void> => {
    if (op.guardando) return;
    const ok = await op.ejecutar((tx, uid) =>
      registrarAplicacionLocal(tx, uid, t.id, fecha.trim(), notas.trim() === '' ? null : notas),
    );
    if (ok) {
      toast.exito('Aplicación registrada. Se enviará al sincronizar.');
      onAplicado();
    }
  };

  return (
    <PantallaFormulario contentClassName="pb-8">
      <EncabezadoDetalle
        antetitulo="Tratamiento"
        titulo={productoMostrado(t)}
        badges={
          <>
            <StatusBadge tipo="tratamiento" estado={t.estado} />
            <StatusBadge tipo="sync" estado={t.sync_status} />
          </>
        }
      />
      {/* Skill agritech-ui-design: aviso orientativo obligatorio en toda vista de tratamientos. */}
      <DisclaimerBanner variant="ia" compacto />

      <Card className="py-1">
        <FilaDato etiqueta="Registro SAG" valor={t.numero_registro_sag_snap} />
        <FilaDato etiqueta="Subparcela" valor={subparcelaMostrada(t)} />
        <FilaDato etiqueta="Ingrediente activo" valor={t.ingrediente_activo_snap} />
        <FilaDato etiqueta="Dosis prescrita" valor={t.dosis_prescrita ?? t.dosis} />
        <FilaDato etiqueta="Dosis de etiqueta" valor={t.dosis_etiqueta_snap} />
        <FilaDato
          etiqueta="Carencia"
          valor={t.periodo_carencia_dias_snap !== null ? plural(t.periodo_carencia_dias_snap, 'día') : null}
        />
        <FilaDato etiqueta="Reingreso" valor={t.tiempo_reingreso_horas_snap !== null ? `${t.tiempo_reingreso_horas_snap} h` : null} />
        <FilaDato etiqueta="Prescrito" valor={t.fecha_prescripcion !== null ? formatearFechaHora(t.fecha_prescripcion) : null} />
        <FilaDato etiqueta="Aplicado" valor={t.fecha_aplicacion !== null ? formatearFecha(t.fecha_aplicacion) : null} />
        <FilaDato etiqueta="Fin de carencia" valor={t.fecha_fin_carencia !== null ? formatearFecha(t.fecha_fin_carencia) : null} />
        <FilaDato etiqueta="Motivo de anulación" valor={t.motivo_anulacion} />
        <FilaDato etiqueta="Indicaciones" valor={t.notas} />
      </Card>
      {t.estado !== 'historico' && (
        <Text variant="meta">Los datos de etiqueta son una copia fija tomada del catálogo SAG al prescribir.</Text>
      )}

      {/* Bloque 3: seguimiento temporal. El dueño registra controles mientras el tratamiento
          esté prescrito o aplicado; todos los que ven el predio ven la línea de tiempo. */}
      {t.estado !== 'historico' && (
        <Card testID="seguimiento-acciones" className="gap-3">
          <CardTitle>Seguimiento</CardTitle>
          {puedeAplicar && admiteControles(t) && (
            <Button
              icono={Camera}
              onPress={() =>
                router.push({ pathname: '/predios/[id]/observaciones/nueva', params: { id: t.predio_id, tratamiento: t.id } })
              }
            >
              Registrar control con fotos
            </Button>
          )}
          <FilaNavegacion
            icono={History}
            titulo="Ver línea de tiempo"
            detalle="Diagnóstico inicial y controles, antes y después"
            onPress={() => router.push({ pathname: '/tratamientos/[id]/seguimiento', params: { id: t.id } })}
          />
        </Card>
      )}

      {puedeAnular && t.estado === 'prescrito' && (
        <AnularPrescripcion tratamientoId={t.id} producto={productoMostrado(t)} onAnulado={onAplicado} />
      )}

      {puedeAplicar && t.estado === 'prescrito' && (
        <Card testID="aplicacion-form">
          <CardHeader>
            <CardTitle>Registrar aplicación</CardTitle>
            <Text variant="meta">Indica cuándo aplicaste el producto; se calcula el fin de la carencia.</Text>
          </CardHeader>
          <CardContent className="gap-4">
            {/* Sin fecha futura: el selector no la ofrece y la operación local la vuelve a rechazar. */}
            <DatePickerField
              label="Fecha de aplicación"
              value={fecha === '' ? null : fecha}
              onChange={(iso) => setFecha(iso ?? '')}
              maximumDate={new Date()}
            />
            <FormField label="Notas (opcional)" value={notas} onChangeText={setNotas} multiline maxLength={2000} />
            <MensajeError>{op.error !== null ? mensajeVisible(op.error, 'guardar') : null}</MensajeError>
            <Button loading={op.guardando} loadingText="Registrando…" onPress={() => void aplicar()}>
              Registrar aplicación
            </Button>
          </CardContent>
        </Card>
      )}
    </PantallaFormulario>
  );
}
