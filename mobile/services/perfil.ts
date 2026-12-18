/**
 * Perfil propio (IAgro): validación de nombre y teléfono, edición del contacto y solicitud del
 * rol agrónomo. Requieren conexión. §5.8: la app nunca cambia `perfiles.rol`; la RPC
 * `solicitar_rol_agronomo` solo deja la solicitud en revisión y un administrador la aprueba.
 */
import { getSupabase } from '@/services/supabase';
import type { ResultadoRpc } from '@/services/profesionales';

/** Mismo patrón que el CHECK de `perfiles.telefono` (8 a 15 dígitos). */
const PATRON_TELEFONO = /^\+?[0-9 ()-]{8,20}$/;
export const MAX_NOMBRE = 120;
export const MAX_REGISTRO = 80;

export const NOTA_PRIVACIDAD_CONTACTO =
  'Tus datos de contacto se cifran y solo se comparten con los agrónomos o agricultores vinculados a tus predios.';

export type Validacion<T> = { ok: true; valor: T } | { ok: false; mensaje: string };

/** Espacios repetidos colapsados y bordes recortados. */
export function normalizarTelefono(telefono: string): string {
  return telefono.trim().replace(/\s+/g, ' ');
}

export function validarNombre(nombre: string): Validacion<string> {
  const n = nombre.trim().replace(/\s+/g, ' ');
  if (n.length < 2) return { ok: false, mensaje: 'Ingresa tu nombre completo.' };
  if (n.length > MAX_NOMBRE) return { ok: false, mensaje: `Máximo ${MAX_NOMBRE} caracteres.` };
  return { ok: true, valor: n };
}

/** Teléfono opcional: vacío → `null`. */
export function validarTelefono(telefono: string, obligatorio = false): Validacion<string | null> {
  const t = normalizarTelefono(telefono);
  if (t === '') {
    return obligatorio ? { ok: false, mensaje: 'Ingresa un teléfono de contacto.' } : { ok: true, valor: null };
  }
  const digitos = t.replace(/[^0-9]/g, '').length;
  if (!PATRON_TELEFONO.test(t) || digitos < 8 || digitos > 15) {
    return { ok: false, mensaje: 'Ingresa un teléfono válido, p. ej. +56 9 1234 5678.' };
  }
  return { ok: true, valor: t };
}

export interface SolicitudAgronomo {
  registro: string;
  telefono: string;
}

export function validarSolicitudAgronomo(
  datos: SolicitudAgronomo,
): { ok: true; valor: SolicitudAgronomo } | { ok: false; errores: Partial<Record<keyof SolicitudAgronomo, string>> } {
  const errores: Partial<Record<keyof SolicitudAgronomo, string>> = {};
  const registro = datos.registro.trim();
  if (registro.length < 3 || registro.length > MAX_REGISTRO) {
    errores.registro = `Indica tu N° de registro profesional o institución (3 a ${MAX_REGISTRO} caracteres).`;
  }
  const telefono = validarTelefono(datos.telefono, true);
  if (!telefono.ok) errores.telefono = telefono.mensaje;
  if (Object.keys(errores).length > 0 || !telefono.ok || telefono.valor === null) return { ok: false, errores };
  return { ok: true, valor: { registro, telefono: telefono.valor } };
}

function resultado(error: { message: string } | null): ResultadoRpc {
  return error === null ? { ok: true } : { ok: false, mensaje: error.message };
}

/** Envía la solicitud ya validada (`validarSolicitudAgronomo`). */
export async function solicitarRolAgronomo(solicitud: SolicitudAgronomo): Promise<ResultadoRpc> {
  const { error } = await getSupabase().rpc('solicitar_rol_agronomo', {
    p_registro_profesional: solicitud.registro,
    p_telefono: solicitud.telefono,
  });
  return resultado(error);
}

/** Edita nombre y teléfono propios (únicas columnas de `perfiles` que el usuario puede escribir). */
export async function actualizarContacto(
  usuarioId: string,
  datos: { nombre_visible: string; telefono: string | null },
): Promise<ResultadoRpc> {
  const { error } = await getSupabase()
    .from('perfiles')
    .update({ nombre_visible: datos.nombre_visible, telefono: datos.telefono })
    .eq('usuario_id', usuarioId);
  return resultado(error);
}
