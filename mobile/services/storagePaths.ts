/**
 * Convención de rutas del bucket privado `evidencias-campo`
 * (supabase/migrations/20261119000004_storage.sql):
 * `{user_id}/{predio_id}/{observacion_id}/{fotografia_id}.jpg`
 */
export const BUCKET_EVIDENCIAS = 'evidencias-campo';

export function rutaEvidencia(
  userId: string,
  predioId: string,
  observacionId: string,
  fotografiaId: string,
): string {
  return `${userId}/${predioId}/${observacionId}/${fotografiaId}.jpg`;
}
