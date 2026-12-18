/**
 * Canal de señales Realtime (Mejoras V3), solo con sesión, red y la app en primer plano: en
 * segundo plano o sin red se cierra (sin código en segundo plano ni push remoto, CLAUDE.md §2).
 * Devuelve si el canal está conectado, para que `useSync` alargue la sincronización periódica.
 */
import { useEffect, useRef, useState } from 'react';

import { getSupabase } from '@/services/supabase';
import { abrirSenales, type ClienteSenales } from '@/services/sync/senalesRealtime';

export interface OpcionesUseSenales {
  activo: boolean;
  usuarioId: string;
  onSenal: () => void;
  /** Solo para pruebas; por defecto, el cliente Supabase de la app. */
  cliente?: ClienteSenales;
}

export function useSenalesRealtime({ activo, usuarioId, onSenal, cliente }: OpcionesUseSenales): boolean {
  const [conectado, setConectado] = useState(false);
  // La señal siempre llama a la versión vigente sin reabrir el canal.
  const onSenalRef = useRef(onSenal);
  useEffect(() => {
    onSenalRef.current = onSenal;
  }, [onSenal]);

  useEffect(() => {
    // Al desactivarse, el cierre del canal ya informa «desconectado».
    if (!activo) return undefined;
    let cerrar: (() => void) | null = null;
    try {
      cerrar = abrirSenales({
        cliente: cliente ?? getSupabase(),
        usuarioId,
        onSenal: () => onSenalRef.current(),
        onEstado: (e) => setConectado(e === 'conectado'),
      });
    } catch {
      // Sin configuración o sin Realtime: queda la sincronización periódica.
    }
    return () => cerrar?.();
  }, [activo, usuarioId, cliente]);

  return activo && conectado;
}
