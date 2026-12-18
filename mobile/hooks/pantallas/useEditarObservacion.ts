/**
 * Estado y guardado de «Editar observación» (QA final): además de notas, subparcela y evolución,
 * el agricultor agrega y quita fotos mientras la observación no tenga dictamen final. Todo se
 * aplica al guardar: primero las fotos quitadas, luego las nuevas y al final los datos; cada paso
 * vuelve a encolar la observación con su estado como base (responde a «requiere antecedentes»).
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { agregarFotosObservacion, fotosEditables, quitarFotoObservacion } from '@/db/repositories/fotosObservacion';
import { updateObservacion } from '@/db/repositories/observaciones';
import { useUserId } from '@/hooks/useAuth';
import { useCapturaFotos } from '@/hooks/useCapturaFotos';
import { useConfirmarDescarte } from '@/hooks/useConfirmarDescarte';
import { useDatabase } from '@/hooks/useDatabase';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable } from '@/lib/mensajes';
import { eliminarEvidencia } from '@/services/photoStorage';
import { MAX_FOTOS_POR_OBSERVACION, validarEdicionObservacion } from '@/services/validation';
import type { FotografiaLocal, ObservacionLocal } from '@/types/local';
import type { EvolucionObservada } from '@/types/seguimiento';

export function useEditarObservacion(obs: ObservacionLocal, fotos: readonly FotografiaLocal[]) {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();
  const toast = useToast();
  const editables = fotosEditables(obs.estado_revision);
  const [quitadas, setQuitadas] = useState<ReadonlySet<string>>(new Set());
  const conservadas = fotos.filter((f) => !quitadas.has(f.id));
  const captura = useCapturaFotos(editables ? MAX_FOTOS_POR_OBSERVACION - conservadas.length : 0);
  const [subparcelaId, setSubparcelaId] = useState<string | null>(obs.subparcela_id);
  const [notas, setNotas] = useState(obs.notas ?? '');
  const esControl = obs.tipo_registro === 'seguimiento_tratamiento';
  const [evolucion, setEvolucion] = useState<EvolucionObservada | null>(obs.evolucion_observada);
  const [errores, setErrores] = useState<Partial<Record<string, string>>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const respondeAntecedentes = obs.estado_revision === 'requiere_antecedentes';

  const fotosCambiadas = quitadas.size > 0 || captura.fotos.length > 0;
  const datosCambiados =
    subparcelaId !== obs.subparcela_id || notas !== (obs.notas ?? '') || evolucion !== obs.evolucion_observada;
  useConfirmarDescarte((datosCambiados || fotosCambiadas) && !guardando, 'Los cambios sin guardar se perderán.');

  const quitarExistente = (id: string): void => setQuitadas((q) => new Set([...q, id]));

  const guardar = async (): Promise<void> => {
    if (guardando) return;
    const total = conservadas.length + captura.fotos.length;
    const r = validarEdicionObservacion({ subparcela_id: subparcelaId, notas }, total);
    const erroresFotos = esControl && total === 0 ? { fotos: 'Un control necesita al menos una foto.' } : {};
    if (!r.ok || Object.keys(erroresFotos).length > 0) {
      setErrores({ ...(r.ok ? {} : r.errores), ...erroresFotos });
      return;
    }
    setErrores({});
    setErrorGeneral(null);
    setGuardando(true);
    try {
      const archivos: string[] = [];
      for (const id of quitadas) {
        const ruta = await quitarFotoObservacion(db, userId, id);
        if (ruta !== null) archivos.push(ruta);
      }
      await agregarFotosObservacion(db, userId, obs.id, captura.fotos);
      captura.marcarGuardadas();
      // Sin cambios de datos, «Enviar antecedentes» igual reenvía la observación (con fotos o sin ellas).
      if (datosCambiados || respondeAntecedentes || !fotosCambiadas) {
        await updateObservacion(db, userId, obs.id, { ...r.value, evolucion_observada: evolucion });
      }
      for (const ruta of archivos) {
        try {
          eliminarEvidencia(ruta);
        } catch {
          // Un archivo huérfano lo limpia `useLimpiezaArchivos`.
        }
      }
      solicitar();
      toast.exito(respondeAntecedentes ? 'Antecedentes enviados al agrónomo' : 'Cambios guardados');
      router.back();
    } catch (error) {
      console.warn('No se pudo guardar la observación', error);
      setErrorGeneral(mensajeAmigable(error, 'guardar'));
      setGuardando(false);
    }
  };

  return {
    editables,
    conservadas,
    quitarExistente,
    captura,
    esControl,
    respondeAntecedentes,
    campos: { subparcelaId, setSubparcelaId, notas, setNotas, evolucion, setEvolucion },
    errores,
    errorGeneral,
    guardando,
    guardar,
  };
}
