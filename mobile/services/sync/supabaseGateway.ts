/**
 * `RemoteGateway` sobre supabase-js con la sesión del usuario (anon key + JWT; RLS aplica).
 * Un upsert solo cuenta como confirmado con HTTP 200/201 y la fila devuelta por PostgREST.
 */
import type { AppSupabaseClient } from '@/services/supabase';
import { BUCKET_EVIDENCIAS } from '@/services/storagePaths';
import type { FilaRemota } from '@/services/sync/mappers';
import type { RevisionApi } from '@/services/sync/revisionApi';
import type { RemoteGateway, RemoteResult } from '@/services/sync/types';

const MARGEN_EXPIRACION_S = 60;

interface RespuestaPostgrest {
  data: { id: string }[] | null;
  error: { message: string; code?: string } | null;
  status: number;
}

function deRespuesta(r: RespuestaPostgrest, id: string | undefined): RemoteResult {
  if (r.error !== null) {
    return { ok: false, status: r.status, mensaje: r.error.message, codigo: r.error.code };
  }
  if (r.status !== 200 && r.status !== 201) {
    return { ok: false, status: r.status, mensaje: 'Respuesta inesperada del servidor' };
  }
  if (r.data === null || !r.data.some((row) => row.id === id)) {
    // Sin fila devuelta: RLS impidió leerla o no se escribió. No se confirma.
    return { ok: false, status: 403, mensaje: 'El servidor no confirmó el registro', codigo: 'sin_fila' };
  }
  return { ok: true };
}

function statusDeStorage(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const s = (error as { status: unknown }).status;
    if (typeof s === 'number') return s;
  }
  return null;
}

export function crearSupabaseGateway(supabase: AppSupabaseClient, revision: RevisionApi): RemoteGateway {
  return {
    dictaminar: (p) => revision.dictaminar(p),
    prescribir: (p) => revision.prescribir(p),
    anular: (p) => revision.anular(p),
    emitirAlertaRoya: (p) => revision.emitirAlertaRoya(p),
    anularAlertaRoya: (p) => revision.anularAlertaRoya(p),

    async registrarAplicacion(p) {
      const { error, status } = await supabase.rpc('registrar_aplicacion', {
        p_tratamiento_id: p.tratamiento_id,
        p_fecha_aplicacion: p.fecha_aplicacion,
        ...(p.notas === null ? {} : { p_notas: p.notas }),
      });
      if (error !== null) return { ok: false, status, mensaje: error.message, codigo: error.code };
      return status === 200 || status === 201
        ? { ok: true }
        : { ok: false, status, mensaje: 'Respuesta inesperada al registrar la aplicación' };
    },

    async asegurarSesion() {
      const { data, error } = await supabase.auth.getSession();
      if (error !== null) return { ok: false, status: null, mensaje: error.message };
      const sesion = data.session;
      if (sesion === null) return { ok: false, status: 401, mensaje: 'No hay sesión activa' };
      const expira = sesion.expires_at ?? 0;
      if (expira - Date.now() / 1000 > MARGEN_EXPIRACION_S) return { ok: true };
      const refresco = await supabase.auth.refreshSession();
      if (refresco.error !== null || refresco.data.session === null) {
        return {
          ok: false,
          status: refresco.error?.status ?? null,
          mensaje: refresco.error?.message ?? 'No se pudo renovar la sesión',
        };
      }
      return { ok: true };
    },

    async upsert(fila: FilaRemota) {
      const opts = { onConflict: 'id' } as const;
      switch (fila.tabla) {
        case 'predios':
          return deRespuesta(await supabase.from('predios').upsert(fila.fila, opts).select('id'), fila.fila.id);
        case 'subparcelas':
          return deRespuesta(
            await supabase.from('subparcelas').upsert(fila.fila, opts).select('id'),
            fila.fila.id,
          );
        case 'observaciones':
          return deRespuesta(
            await supabase.from('observaciones').upsert(fila.fila, opts).select('id'),
            fila.fila.id,
          );
        case 'fotografias':
          return deRespuesta(
            await supabase.from('fotografias').upsert(fila.fila, opts).select('id'),
            fila.fila.id,
          );
        case 'tratamientos':
          return deRespuesta(
            await supabase.from('tratamientos').upsert(fila.fila, opts).select('id'),
            fila.fila.id,
          );
      }
    },

    async subirFoto(storagePath, jpeg) {
      // Si el arreglo es una vista parcial, se copia para no enviar bytes ajenos del buffer.
      const completo = jpeg.byteOffset === 0 && jpeg.byteLength === jpeg.buffer.byteLength;
      const body = completo ? jpeg.buffer : jpeg.slice().buffer;
      const { error } = await supabase.storage
        .from(BUCKET_EVIDENCIAS)
        .upload(storagePath, body, { contentType: 'image/jpeg', upsert: true });
      return error === null
        ? { ok: true }
        : { ok: false, status: statusDeStorage(error), mensaje: error.message, codigo: 'storage' };
    },

    async borrar(tabla, id) {
      const { error, status, count } = await supabase.from(tabla).delete({ count: 'exact' }).eq('id', id);
      if (error !== null) return { ok: false, status, mensaje: error.message, codigo: error.code };
      if (status !== 200 && status !== 204) {
        return { ok: false, status, mensaje: 'Respuesta inesperada del servidor al borrar' };
      }
      if (count !== 0) return { ok: true };
      // 0 filas: si la fila sigue visible, RLS impidió borrarla (p. ej. un tratamiento prescrito)
      // y es un error; si ya no existe (nunca subió o un reintento), el borrado es idempotente.
      const visible = await supabase.from(tabla).select('id').eq('id', id).maybeSingle();
      if (visible.error !== null) {
        return { ok: false, status: visible.status, mensaje: visible.error.message, codigo: visible.error.code };
      }
      return visible.data === null
        ? { ok: true }
        : { ok: false, status: 403, mensaje: 'El servidor no permitió borrar el registro', codigo: 'delete_sin_efecto' };
    },

    async borrarFotos(storagePaths) {
      if (storagePaths.length === 0) return { ok: true };
      const { error } = await supabase.storage.from(BUCKET_EVIDENCIAS).remove([...storagePaths]);
      return error === null
        ? { ok: true }
        : { ok: false, status: statusDeStorage(error), mensaje: error.message, codigo: 'storage_remove' };
    },

    async tamanoFoto(storagePath) {
      const { data, error } = await supabase.storage.from(BUCKET_EVIDENCIAS).info(storagePath);
      if (error !== null) {
        return { ok: false, status: statusDeStorage(error), mensaje: error.message, codigo: 'storage_info' };
      }
      return typeof data.size === 'number'
        ? { ok: true, size: data.size }
        : { ok: false, status: 503, mensaje: 'Storage no informó el tamaño', codigo: 'storage_info' };
    },
  };
}
