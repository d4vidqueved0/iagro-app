import { usePreventRemove } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useConfirm } from '@/components/ui/confirm-dialog';

/**
 * Pide confirmación antes de salir de un formulario con evidencia sin guardar (botón atrás,
 * gesto o flecha del encabezado). Sin esto, las fotos tomadas se descartaban sin aviso
 * (QA fase 5, 2026-11-20).
 */
export function useConfirmarDescarte(hayCambios: boolean, mensaje: string): void {
  const [descartar, setDescartar] = useState(false);
  const pendiente = useRef<(() => void) | null>(null);
  const confirmar = useConfirm();

  // `usePreventRemove` ya detuvo la salida (equivale a `e.preventDefault()`); `repeat` la
  // reanuda (equivale a `navigation.dispatch(e.data.action)`) solo si se confirma.
  usePreventRemove(hayCambios && !descartar, ({ repeat }) => {
    void confirmar({
      titulo: '¿Descartar la observación?',
      descripcion: mensaje,
      confirmar: 'Descartar',
      cancelar: 'Seguir editando',
      variante: 'destructive',
    }).then((ok) => {
      if (!ok) return;
      pendiente.current = repeat;
      setDescartar(true);
    });
  });

  // `repeat` solo avanza cuando la prevención ya está desactivada (tras el nuevo render).
  useEffect(() => {
    if (!descartar || pendiente.current === null) return;
    const repetir = pendiente.current;
    pendiente.current = null;
    repetir();
  }, [descartar]);
}
