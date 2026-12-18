/**
 * Lógica de la captura de una observación (`predios/[id]/observaciones/nueva`), movida SIN
 * cambios desde la pantalla (CLAUDE.md §5.10): misma consulta local, sugerencia de subparcela
 * por GPS (salvo elección manual), guarda síncrona `enCurso` contra el doble toque (cada guardado
 * crea un UUID nuevo) y confirmación al descartar. La cámara (y con ella `pausarMapas()` /
 * `reanudarMapas()`) sigue en `useCapturaFotos`, que este hook solo reexpone.
 *
 * P2 (cultivo en subparcelas): la variedad de trigo viaja como copia fija. Con subparcela (por GPS o
 * elegida) es la suya; sin subparcela el usuario la elige (obligatoria). Un control hereda la
 * subparcela y la variedad de la observación inicial del tratamiento y no las cambia el GPS.
 */
import { useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { createObservacion, getObservacion } from '@/db/repositories/observaciones';
import { getPredio } from '@/db/repositories/predios';
import { admiteControles } from '@/db/repositories/seguimiento';
import { aGeo, listSubparcelasDePredio } from '@/db/repositories/subparcelas';
import { getTratamiento } from '@/db/repositories/tratamientos';
import { useUserId } from '@/hooks/useAuth';
import { useCapturaFotos } from '@/hooks/useCapturaFotos';
import { useConfirmarDescarte } from '@/hooks/useConfirmarDescarte';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { subparcelaQueContiene } from '@/services/geo/asignacion';
import { validarObservacion } from '@/services/validation';
import type { Coordenadas } from '@/types/forms';
import type { EvolucionObservada } from '@/types/seguimiento';

export function useNuevaObservacion(predioId: string, tratamientoId: string | undefined) {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const captura = useCapturaFotos();
  const { solicitar } = useSync();
  const toast = useToast();

  const [variedadManual, setVariedadManual] = useState('');
  const [subparcelaId, setSubparcelaId] = useState<string | null>(null);
  const [sugeridaId, setSugeridaId] = useState<string | null>(null);
  const [subparcelaManual, setSubparcelaManual] = useState(false);
  const [ubicacion, setUbicacion] = useState<Coordenadas | null>(null);
  const [notas, setNotas] = useState('');
  const [evolucion, setEvolucion] = useState<EvolucionObservada | null>(null);
  const [errores, setErrores] = useState<Partial<Record<string, string>>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  // Guarda síncrona: `guardando` recién llega en el siguiente render y un doble toque crearía
  // dos observaciones con UUID distintos.
  const enCurso = useRef(false);

  const query = useCallback(async () => {
    const predio = await getPredio(db, userId, predioId);
    if (predio === null) return null;
    const subparcelas = await listSubparcelasDePredio(db, userId, predio.id);
    const tratamiento = tratamientoId ? await getTratamiento(db, userId, tratamientoId) : null;
    // Un control hereda el cultivo de la observación inicial que motivó el tratamiento.
    const inicial =
      tratamiento?.observacion_id != null ? await getObservacion(db, userId, tratamiento.observacion_id) : null;
    const heredado =
      inicial !== null
        ? { subparcela_id: inicial.subparcela_id, variedad_trigo_snap: inicial.variedad_trigo_snap }
        : null;
    return { predio, subparcelas, geos: subparcelas.map(aGeo), tratamiento, heredado };
  }, [db, userId, predioId, tratamientoId]);
  const { state, reload } = useLocalQuery(query);
  // Al guardar, `guardando` desactiva la confirmación antes del `router.replace`.
  useConfirmarDescarte(
    (captura.fotos.length > 0 || notas.trim() !== '') && !guardando,
    'Las fotos tomadas y las notas se perderán.',
  );

  const datos = state.status === 'ready' ? state.data : null;
  const tratamiento = datos?.tratamiento ?? null;
  const esControl = tratamiento !== null;
  /** Con `?tratamiento=` solo se registran controles de tratamientos vigentes de este predio. */
  const controlNoAdmitido =
    datos !== null &&
    Boolean(tratamientoId) &&
    (tratamiento === null || tratamiento.predio_id !== predioId || !admiteControles(tratamiento));

  const heredado = esControl ? (datos?.heredado ?? null) : null;
  /** Subparcela efectiva: la heredada en un control; si no, la sugerida por GPS o la elegida. */
  const subparcelaEfectiva = heredado !== null ? heredado.subparcela_id : subparcelaId;
  const subparcela = datos?.subparcelas.find((s) => s.id === subparcelaEfectiva) ?? null;
  /** Copia fija de la variedad: heredada, de la subparcela o elegida a mano (sin subparcela). */
  const variedad =
    heredado !== null ? heredado.variedad_trigo_snap : (subparcela?.variedad_trigo ?? variedadManual);
  /** Sin subparcela (y fuera de un control heredado) la variedad la elige el usuario. */
  const pideVariedad = heredado === null && subparcela === null;

  /** Al llegar el GPS se sugiere la subparcela que lo contiene, salvo elección manual o control. */
  const cambiarUbicacion = (c: Coordenadas | null): void => {
    setUbicacion(c);
    const sugerida = c === null || datos === null ? null : subparcelaQueContiene(c, datos.geos);
    setSugeridaId(sugerida);
    if (!subparcelaManual) setSubparcelaId(sugerida);
  };

  const elegirSubparcela = (id: string | null): void => {
    setSubparcelaManual(true);
    setSubparcelaId(id);
  };

  const guardar = async (): Promise<void> => {
    if (datos === null || enCurso.current) return;
    if (esControl && evolucion === null) {
      setErrores({ evolucion: 'Indica cómo evolucionó el cultivo desde el registro anterior.' });
      toast.aviso('Revisa los campos marcados en rojo.');
      return;
    }
    const seguimiento = tratamiento !== null && evolucion !== null ? { tratamiento_id: tratamiento.id, evolucion } : null;
    const r = validarObservacion({
      subparcela_id: subparcelaEfectiva,
      variedad_trigo_snap: variedad.trim() === '' ? null : variedad,
      ubicacion,
      notas,
      fotos: captura.fotos,
      seguimiento,
    });
    if (!r.ok) {
      setErrores(r.errores);
      toast.aviso('Revisa los campos marcados en rojo.');
      return;
    }
    enCurso.current = true;
    setErrores({});
    setErrorGeneral(null);
    setGuardando(true);
    try {
      const id = await createObservacion(db, userId, predioId, r.value);
      captura.marcarGuardadas();
      solicitar(); // Con red: consulta el clima y envía de inmediato.
      toast.exito(
        esControl ? 'Control guardado en el teléfono' : 'Observación guardada en el teléfono; se enviará al haber conexión',
      );
      router.replace({ pathname: '/observaciones/[id]', params: { id } });
    } catch (error) {
      console.warn('No se pudo guardar la observación', error);
      setErrorGeneral(mensajeAmigable(error, 'guardar'));
      setGuardando(false);
      enCurso.current = false;
    }
  };

  return {
    state,
    reload,
    captura,
    esControl,
    controlNoAdmitido,
    campos: { subparcelaId: subparcelaEfectiva, sugeridaId, ubicacion, notas, evolucion, variedad, variedadManual },
    subparcela,
    heredado,
    pideVariedad,
    setVariedadManual,
    setNotas,
    setEvolucion,
    cambiarUbicacion,
    elegirSubparcela,
    errores,
    errorGeneral,
    guardando,
    guardar,
  };
}
