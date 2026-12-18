/**
 * Estado del rectángulo en edición. Si está pegado a una subparcela vecina, cambiar el ancho
 * o deslizarlo a lo largo del lado lo mantiene pegado; centrarlo, girarlo o moverlo de lado
 * lo suelta.
 */
import { useCallback, useState } from 'react';

import {
  acotarLado,
  estirarRectangulo,
  moverRectangulo,
  pegarRectangulo,
  type LadoRectangulo,
  type Rectangulo,
} from '@/services/geo/rectangulo';
import type { SubparcelaGeo } from '@/services/geo/solape';
import type { PosicionGeo } from '@/types/forms';

export interface Pegado {
  vecina: SubparcelaGeo;
  indice: number;
  /** Metros desde el punto medio del lado. */
  desplazamiento: number;
}

interface Estado {
  rect: Rectangulo;
  pegado: Pegado | null;
  modificado: boolean;
}

function repegar(rect: Rectangulo, pegado: Pegado): Rectangulo {
  return pegarRectangulo(rect, pegado.vecina.geometria, pegado.indice, pegado.desplazamiento) ?? rect;
}

export function useRectangulo(inicial: Rectangulo) {
  const [estado, setEstado] = useState<Estado>({ rect: inicial, pegado: null, modificado: false });

  const actualizar = useCallback((f: (e: Estado) => Pick<Estado, 'rect' | 'pegado'>) => {
    setEstado((e) => ({ ...f(e), modificado: true }));
  }, []);

  const fijarLargo = useCallback(
    (m: number) =>
      actualizar(({ rect, pegado }) => {
        const r = { ...rect, largo: acotarLado(m) };
        return { rect: pegado === null ? r : repegar(r, pegado), pegado };
      }),
    [actualizar],
  );

  const fijarAncho = useCallback(
    (m: number) =>
      actualizar(({ rect, pegado }) => {
        const r = { ...rect, ancho: acotarLado(m) };
        return { rect: pegado === null ? r : repegar(r, pegado), pegado };
      }),
    [actualizar],
  );

  const girar = useCallback(
    (grados: number) =>
      actualizar(({ rect }) => ({ rect: { ...rect, giro: (((rect.giro + grados) % 360) + 360) % 360 }, pegado: null })),
    [actualizar],
  );

  /** Giro absoluto (tirador de giro en el mapa). Suelta el pegado, como `girar`. */
  const fijarGiro = useCallback(
    (grados: number) =>
      actualizar(({ rect }) => ({ rect: { ...rect, giro: ((grados % 360) + 360) % 360 }, pegado: null })),
    [actualizar],
  );

  /**
   * Estira un lado desde la forma `base` (la que había al empezar el arrastre) dejando fijo el
   * opuesto. Si está pegada, sigue pegada: el pegado vuelve a ubicarla junto a la vecina.
   */
  const estirarLado = useCallback(
    (base: Rectangulo, lado: LadoRectangulo, metros: number) =>
      actualizar(({ pegado }) => {
        const r = estirarRectangulo(base, lado, metros);
        return { rect: pegado === null ? r : repegar(r, pegado), pegado };
      }),
    [actualizar],
  );

  const centrarEn = useCallback(
    (p: PosicionGeo) => actualizar(({ rect }) => ({ rect: { ...rect, centro: p }, pegado: null })),
    [actualizar],
  );

  /**
   * Mueve en direcciones de pantalla (el mapa no gira): `norte` y `este` en metros. Si está
   * pegado y la flecha va más a lo largo del borde que hacia afuera, solo desliza por el
   * borde y sigue pegado; si no, se suelta y se mueve libre.
   */
  const mover = useCallback(
    (norte: number, este: number) =>
      actualizar(({ rect, pegado }) => {
        const g = (rect.giro * Math.PI) / 180;
        // Proyección sobre los ejes del rectángulo: u = (sin g, cos g), v = (cos g, −sin g).
        const adelante = este * Math.sin(g) + norte * Math.cos(g);
        const derecha = este * Math.cos(g) - norte * Math.sin(g);
        if (pegado !== null && Math.abs(adelante) >= Math.abs(derecha)) {
          const p = { ...pegado, desplazamiento: pegado.desplazamiento + adelante };
          return { rect: repegar(rect, p), pegado: p };
        }
        return { rect: moverRectangulo(rect, adelante, derecha), pegado: null };
      }),
    [actualizar],
  );

  const pegar = useCallback(
    (vecina: SubparcelaGeo, indice: number) =>
      actualizar(({ rect }) => {
        const p: Pegado = { vecina, indice, desplazamiento: 0 };
        const r = pegarRectangulo(rect, vecina.geometria, indice, 0);
        return r === null ? { rect, pegado: null } : { rect: r, pegado: p };
      }),
    [actualizar],
  );

  const soltar = useCallback(() => setEstado((e) => ({ ...e, pegado: null })), []);

  return { ...estado, fijarLargo, fijarAncho, girar, fijarGiro, estirarLado, centrarEn, mover, pegar, soltar };
}
