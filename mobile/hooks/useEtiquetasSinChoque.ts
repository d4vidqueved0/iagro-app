/**
 * Qué etiquetas del mapa 3D se muestran para que no se superpongan (QA fase 5, hallazgo 4).
 *
 * Proyecta el centro de cada subparcela a la pantalla con el `project` nativo de MapLibre (en
 * puntos lógicos, como `onLayout`; considera inclinación y giro) y aplica `etiquetasSinChoque` con
 * el tamaño medido de cada etiqueta. Se recalcula al cargar el mapa (`alCargarMapa`), al terminar
 * cada movimiento de cámara (`onRegionDidChange`), cuando cambian las subparcelas o la selección y
 * cuando una etiqueta cambia de tamaño, siempre después de que el mapa cargó. Mientras no hay
 * cálculo (`visibles === null`) se muestran todas.
 */
import type { MapRef } from '@maplibre/maplibre-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

import { etiquetasSinChoque } from '@/services/geo/etiquetasSinChoque';

export interface EtiquetaMapa {
  id: string;
  lngLat: [number, number];
  prioridad: number;
}

interface Tamano {
  ancho: number;
  alto: number;
}

/** Tamaño supuesto mientras la etiqueta no se ha medido (ancho máximo, 3 líneas). */
const TAMANO_ESTIMADO: Tamano = { ancho: 200, alto: 52 };

/** Devuelve también la referencia que debe recibir el `<Map ref>`. */
export function useEtiquetasSinChoque(etiquetas: readonly EtiquetaMapa[]) {
  const mapa = useRef<MapRef>(null);
  const [visibles, setVisibles] = useState<Set<string> | null>(null);
  const tamanos = useRef(new Map<string, Tamano>());
  const vuelta = useRef(0);
  // `project` antes de que el mapa nativo esté listo lanza un NullPointerException en Android (no
  // rechaza la promesa: cierra la app). Solo se proyecta tras `onDidFinishLoadingMap`.
  const listo = useRef(false);

  const recalcular = useCallback(async () => {
    const ref = mapa.current;
    if (ref === null || !listo.current) return;
    const id = ++vuelta.current;
    try {
      const puntos = await Promise.all(etiquetas.map((e) => ref.project(e.lngLat)));
      if (id !== vuelta.current) return; // Llegó un cálculo más nuevo mientras se proyectaba.
      const cajas = etiquetas.flatMap((e, i) => {
        const p = puntos[i];
        if (p === undefined) return [];
        const t = tamanos.current.get(e.id) ?? TAMANO_ESTIMADO;
        return [{ id: e.id, x: p[0], y: p[1], ancho: t.ancho, alto: t.alto, prioridad: e.prioridad }];
      });
      setVisibles(etiquetasSinChoque(cajas));
    } catch {
      // El mapa aún no cargó o se desmontó: se conserva el último resultado.
    }
  }, [etiquetas]);

  useEffect(() => {
    void recalcular();
  }, [recalcular]);

  const alMedir = useCallback(
    (id: string, e: LayoutChangeEvent) => {
      const { width, height } = e.nativeEvent.layout;
      const previo = tamanos.current.get(id);
      if (previo !== undefined && Math.abs(previo.ancho - width) < 1 && Math.abs(previo.alto - height) < 1) return;
      tamanos.current.set(id, { ancho: width, alto: height });
      void recalcular();
    },
    [recalcular],
  );

  /** Para `onDidFinishLoadingMap`: desde aquí se puede proyectar. */
  const alCargarMapa = useCallback(() => {
    listo.current = true;
    void recalcular();
  }, [recalcular]);

  return { mapa, visibles, recalcular, alMedir, alCargarMapa };
}
