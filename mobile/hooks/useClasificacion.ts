/**
 * Solicitud de clasificación ORIENTATIVA por fotografía, a petición del usuario.
 * Solo para fotos ya sincronizadas y con conexión; el resultado se guarda en SQLite para
 * poder consultarlo sin red. Evita peticiones duplicadas por foto.
 *
 * QA final: las solicitudes van en COLA, de a una (el backend de prueba atiende una petición a
 * la vez con 0,1 CPU: dos en paralelo competían y la segunda podía vencer). Tras guardar, la foto
 * queda en `guardada` hasta que la recarga muestre el resultado; nunca queda en blanco.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { guardarPrediccionServidor } from '@/db/repositories/predicciones';
import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import type { EstadoClasificacion } from '@/services/clasificacion';
import type { Clasificador } from '@/services/inference';
import { crearClasificadorApp, despertarServidorApp } from '@/services/inferenceApp';

export function useClasificacion(onGuardada: () => void) {
  const { db } = useDatabase();
  const { isOnline } = useNetworkStatus();
  const [estados, setEstados] = useState<Readonly<Record<string, EstadoClasificacion>>>({});
  const enCurso = useRef(new Set<string>());
  const clasificador = useRef<Clasificador | null>(null);
  /** Cola: cada solicitud espera a que termine la anterior. */
  const cola = useRef<Promise<void>>(Promise.resolve());

  // Al abrir la observación con conexión, despierta el backend (Render duerme tras 15 min):
  // cuando el usuario pida la clasificación, el servidor ya estará arrancando o listo.
  useEffect(() => {
    if (isOnline) despertarServidorApp();
  }, [isOnline]);

  const fijar = useCallback((fotoId: string, estado: EstadoClasificacion | null) => {
    setEstados((prev) => {
      const { [fotoId]: _anterior, ...resto } = prev;
      return estado === null ? resto : { ...resto, [fotoId]: estado };
    });
  }, []);

  const clasificar = useCallback(
    async (fotoId: string): Promise<void> => {
      if (enCurso.current.has(fotoId)) return;
      enCurso.current.add(fotoId);
      const turno = cola.current;
      const ocupada = enCurso.current.size > 1;
      fijar(fotoId, ocupada ? { fase: 'en_cola' } : { fase: 'enviando' });
      let liberar: () => void = () => undefined;
      cola.current = new Promise<void>((resolve) => {
        liberar = resolve;
      });
      await turno;
      fijar(fotoId, { fase: 'enviando' });
      try {
        clasificador.current ??= crearClasificadorApp();
        const r = await clasificador.current(fotoId);
        if (!r.ok) {
          console.warn('Clasificación rechazada', r.tipo, r.mensaje);
          fijar(fotoId, {
            fase: 'error',
            tipo: r.tipo,
            mensaje: r.mensaje,
            ...(r.fotoNoApta === true ? { fotoNoApta: true } : {}),
          });
          return;
        }
        if (r.respuesta.fotografia_id !== fotoId) {
          fijar(fotoId, { fase: 'error', tipo: 'definitivo', mensaje: 'Respuesta de otra fotografía.' });
          return;
        }
        await guardarPrediccionServidor(db, r.respuesta);
        fijar(fotoId, { fase: 'guardada' });
        onGuardada();
      } catch (error) {
        console.warn('No se pudo clasificar la foto', error);
        fijar(fotoId, {
          fase: 'error',
          tipo: 'definitivo',
          mensaje: error instanceof Error ? error.message : String(error),
        });
      } finally {
        enCurso.current.delete(fotoId);
        liberar();
      }
    },
    [db, fijar, onGuardada],
  );

  return { estados, clasificar, isOnline };
}
