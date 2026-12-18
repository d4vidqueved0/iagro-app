/**
 * Al abrir una observación de un predio asignado, descarga con conexión las fotos que faltan en
 * el dispositivo y avisa para recargar la pantalla (Fase 8).
 */
import { useEffect, useRef } from 'react';

import { useDatabase } from '@/hooks/useDatabase';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { blobABytes } from '@/services/blobBytes';
import { descargarFotosDeObservacion, fotosPorDescargar } from '@/services/fotosRemotas';
import { sha256Hex } from '@/services/photoPipeline';
import { guardarCifrada } from '@/services/photoStorage';
import { BUCKET_EVIDENCIAS } from '@/services/storagePaths';
import { getSupabase } from '@/services/supabase';
import type { FotografiaLocal } from '@/types/local';

async function descargar(storagePath: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const { data, error } = await getSupabase().storage.from(BUCKET_EVIDENCIAS).download(storagePath);
  if (error !== null) return null;
  return blobABytes(data);
}

export function useFotosRemotas(fotos: readonly FotografiaLocal[] | null, alTerminar: () => void): void {
  const { db } = useDatabase();
  const { isOnline } = useNetworkStatus();
  const enCurso = useRef(false);
  const pendientes = fotos === null ? 0 : fotosPorDescargar(fotos).length;

  useEffect(() => {
    if (fotos === null || pendientes === 0 || !isOnline || enCurso.current) return;
    enCurso.current = true;
    let vigente = true;
    void descargarFotosDeObservacion({ db, descargar, sha256: sha256Hex, guardarCifrada }, fotos)
      .then((r) => {
        if (vigente && r.descargadas > 0) alTerminar();
      })
      .finally(() => {
        enCurso.current = false;
      });
    return () => {
      vigente = false;
    };
  }, [db, fotos, pendientes, isOnline, alTerminar]);
}
