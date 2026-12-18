/**
 * Ejecuta una consulta a la base local cada vez que la pantalla gana foco.
 * Solo lee SQLite cifrado: funciona igual en modo avión.
 *
 * Si el resultado es idéntico al anterior no se actualiza el estado: volver a una pestaña o
 * una sincronización sin cambios no vuelve a dibujar la lista (QA 2026-12: parpadeos).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

/**
 * `JSON.stringify` convierte un `Map` o un `Set` en `{}`: sin esto, un resultado que solo cambia
 * dentro de un `Map` (p. ej. las predicciones por foto del detalle de una observación) tenía la
 * misma huella y no se mostraba (QA final: «el resultado se guardó, pero no pudimos mostrarlo»).
 */
function reemplazo(_clave: string, valor: unknown): unknown {
  if (valor instanceof Map) return { __map: [...valor.entries()] };
  if (valor instanceof Set) return { __set: [...valor.values()] };
  return valor;
}

/** Huella del resultado para compararlo; `null` si no se puede serializar (se actualiza siempre). */
export function huella(data: unknown): string | null {
  try {
    return JSON.stringify(data, reemplazo) ?? null;
  } catch {
    return null;
  }
}

export type LocalQueryState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; message: string };

export function useLocalQuery<T>(
  query: () => Promise<T>,
): { state: LocalQueryState<T>; reload: () => void } {
  const [state, setState] = useState<LocalQueryState<T>>({ status: 'loading' });
  const ultima = useRef<string | null>(null);

  const load = useCallback(
    (isActive: () => boolean) => {
      query()
        .then((data) => {
          if (!isActive()) return;
          const nueva = huella(data);
          if (nueva !== null && nueva === ultima.current) return;
          ultima.current = nueva;
          setState({ status: 'ready', data });
        })
        .catch((error: unknown) => {
          if (isActive()) {
            ultima.current = null;
            setState({
              status: 'error',
              message: error instanceof Error ? error.message : String(error),
            });
          }
        });
    },
    [query],
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      load(() => active);
      return () => {
        active = false;
      };
    }, [load]),
  );

  const reload = useCallback(() => load(() => true), [load]);
  return { state, reload };
}
