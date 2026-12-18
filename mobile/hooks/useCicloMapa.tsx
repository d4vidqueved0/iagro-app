/**
 * Ciclo de vida del mapa 3D (CLAUDE.md §5.7). En equipos de 4 GB, el contexto GL de MapLibre
 * y la cámara no deben coexistir: antes de abrir ImagePicker se llama `await pausarMapas()`,
 * que desmonta todo `MapaSeguro` y espera a que la vista nativa se libere.
 */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

/** Margen para que la vista nativa del mapa termine de destruirse tras el desmontaje. */
const ESPERA_LIBERACION_MS = 150;

interface CicloMapa {
  pausado: boolean;
  /** Desmonta los mapas y resuelve cuando ya no están en pantalla. */
  pausarMapas: () => Promise<void>;
  reanudarMapas: () => void;
}

const SIN_PROVEEDOR: CicloMapa = {
  pausado: false,
  pausarMapas: () => Promise.resolve(),
  reanudarMapas: () => undefined,
};

const CicloMapaContext = createContext<CicloMapa>(SIN_PROVEEDOR);

function siguienteCuadro(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

export function CicloMapaProvider({ children }: { children: ReactNode }) {
  const [pausado, setPausado] = useState(false);
  // Varias capturas seguidas: el mapa se reanuda solo cuando terminó la última.
  const pausas = useRef(0);

  const pausarMapas = useCallback(async () => {
    pausas.current += 1;
    setPausado(true);
    // Dos cuadros: uno para confirmar el render sin mapa y otro para el commit nativo.
    await siguienteCuadro();
    await siguienteCuadro();
    await new Promise((resolve) => setTimeout(resolve, ESPERA_LIBERACION_MS));
  }, []);

  const reanudarMapas = useCallback(() => {
    pausas.current = Math.max(0, pausas.current - 1);
    if (pausas.current === 0) setPausado(false);
  }, []);

  const value = useMemo(() => ({ pausado, pausarMapas, reanudarMapas }), [pausado, pausarMapas, reanudarMapas]);
  return <CicloMapaContext.Provider value={value}>{children}</CicloMapaContext.Provider>;
}

export function useCicloMapa(): CicloMapa {
  return useContext(CicloMapaContext);
}
