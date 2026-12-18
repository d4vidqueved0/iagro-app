import { useCallback, useRef, useState } from 'react';

/**
 * Envuelve una acción asíncrona para que un doble toque no la ejecute dos veces (UX Etapa A).
 * El `disabled` de un botón recién se aplica en el siguiente render; esta guarda con `ref`
 * bloquea el segundo toque en el mismo cuadro (p. ej. «Guardar observación», que genera un
 * UUID nuevo en cada llamada). `enCurso` sirve para el `loading` del botón.
 */
export function useAccionUnica<A extends unknown[]>(accion: (...args: A) => Promise<void>) {
  const ocupado = useRef(false);
  const [enCurso, setEnCurso] = useState(false);

  const ejecutar = useCallback(
    async (...args: A): Promise<void> => {
      if (ocupado.current) return;
      ocupado.current = true;
      setEnCurso(true);
      try {
        await accion(...args);
      } finally {
        ocupado.current = false;
        setEnCurso(false);
      }
    },
    [accion],
  );

  return { ejecutar, enCurso };
}
