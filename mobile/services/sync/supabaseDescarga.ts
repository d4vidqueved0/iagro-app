/**
 * `DescargaRemota` sobre supabase-js con la sesión del usuario (RLS aplica). Las filas con
 * geometrías llegan por las RPC `descargar_cambios`/`descargar_ids` (SECURITY INVOKER), que ya
 * convierten a `lat`/`lng` y GeoJSON; perfil y catálogo se leen directo con PostgREST.
 */
import type { AppSupabaseClient } from '@/services/supabase';
import type { DescargaRemota, FilaCambio, PerfilRemoto, Resultado } from '@/services/sync/descarga';
import type { EstadoVigencia, PlaguicidaSag } from '@/types/fase8';

interface ErrorPostgrest {
  message: string;
}

function fallo<T>(error: ErrorPostgrest, status: number): Resultado<T> {
  return { ok: false, status, mensaje: error.message };
}

export function crearSupabaseDescarga(supabase: AppSupabaseClient): DescargaRemota {
  return {
    async perfilPropio() {
      const { data: sesion } = await supabase.auth.getSession();
      if (sesion.session === null) return { ok: false, status: 401, mensaje: 'No hay sesión activa' };
      // `telefono` y `registro_profesional` no se leen directo de `perfiles` (privilegios por
      // columna): la fila propia completa llega por la RPC `mi_perfil` (SECURITY DEFINER).
      const { data, error, status } = await supabase.rpc('mi_perfil').maybeSingle();
      if (error !== null) return fallo(error, status);
      return { ok: true, datos: data === null ? null : (data as PerfilRemoto) };
    },

    async versionCatalogo() {
      const { data, error, status } = await supabase
        .from('catalogo_plaguicidas_sag')
        .select('updated_at')
        .order('updated_at', { ascending: false })
        .limit(1);
      if (error !== null) return fallo(error, status);
      return { ok: true, datos: data[0]?.updated_at ?? null };
    },

    async catalogo() {
      const { data, error, status } = await supabase
        .from('catalogo_plaguicidas_sag')
        .select(
          'id, numero_registro_sag, nombre_comercial, ingrediente_activo, cultivo_autorizado, plaga_objetivo, ' +
            'dosis_etiqueta, periodo_carencia_dias, tiempo_reingreso_horas, estado_vigencia, ' +
            'fecha_actualizacion_fuente, url_etiqueta_oficial, updated_at',
        )
        .returns<(Omit<PlaguicidaSag, 'estado_vigencia'> & { estado_vigencia: string; updated_at: string })[]>();
      if (error !== null) return fallo(error, status);
      return {
        ok: true,
        datos: data.map((p) => ({ ...p, estado_vigencia: p.estado_vigencia as EstadoVigencia })),
      };
    },

    async idsPredios() {
      const { data, error, status } = await supabase.rpc('descargar_ids', { p_tabla: 'predios' });
      if (error !== null) return fallo(error, status);
      return { ok: true, datos: data };
    },

    async cambios(tabla, predioId, desde, desdeId, limite) {
      const { data, error, status } = await supabase.rpc('descargar_cambios', {
        p_tabla: tabla,
        p_predio_id: predioId,
        ...(desde === null ? {} : { p_desde: desde }),
        ...(desdeId === null ? {} : { p_desde_id: desdeId }),
        p_limite: limite,
      });
      if (error !== null) return fallo(error, status);
      return { ok: true, datos: data as unknown as FilaCambio[] };
    },

    async ids(tabla, predioId) {
      const { data, error, status } = await supabase.rpc('descargar_ids', {
        p_tabla: tabla,
        p_predio_id: predioId,
      });
      if (error !== null) return fallo(error, status);
      return { ok: true, datos: data };
    },
  };
}
