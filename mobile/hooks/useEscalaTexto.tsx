/**
 * Tamaño de letra elegido por el usuario (Cuenta → Tamaño de letra). Escala solo el texto, no
 * los márgenes: `components/ui/texto-base.tsx` multiplica `fontSize` y `lineHeight` por la
 * escala. La preferencia es del teléfono (no se sincroniza) y se guarda en SecureStore.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { secureStoreBackend } from '@/services/secureStorage';

export const NIVELES_TEXTO = ['normal', 'grande', 'muy_grande'] as const;
export type NivelTexto = (typeof NIVELES_TEXTO)[number];

export const ESCALA_TEXTO: Record<NivelTexto, number> = { normal: 1, grande: 1.15, muy_grande: 1.3 };
export const ETIQUETA_NIVEL_TEXTO: Record<NivelTexto, string> = {
  normal: 'Normal',
  grande: 'Grande',
  muy_grande: 'Muy grande',
};

/** Tope del tamaño total (sistema × app): sobre él, filas y pestañas dejan de caber. */
export const ESCALA_TEXTO_MAXIMA = 1.5;

const CLAVE = 'ajustes.escala_texto';

interface EscalaTextoValue {
  nivel: NivelTexto;
  escala: number;
  setNivel: (nivel: NivelTexto) => void;
}

const POR_DEFECTO: EscalaTextoValue = { nivel: 'normal', escala: 1, setNivel: () => undefined };
const EscalaTextoContext = createContext<EscalaTextoValue>(POR_DEFECTO);

const esNivel = (v: string | null): v is NivelTexto => (NIVELES_TEXTO as readonly (string | null)[]).includes(v);

export function EscalaTextoProvider({ children }: { children: ReactNode }) {
  const [nivel, setNivelEstado] = useState<NivelTexto>('normal');

  useEffect(() => {
    let activo = true;
    secureStoreBackend
      .getItemAsync(CLAVE)
      .then((v) => {
        if (activo && esNivel(v)) setNivelEstado(v);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);

  const setNivel = useCallback((n: NivelTexto) => {
    setNivelEstado(n);
    secureStoreBackend.setItemAsync(CLAVE, n).catch(() => undefined);
  }, []);

  const valor = useMemo(() => ({ nivel, escala: ESCALA_TEXTO[nivel], setNivel }), [nivel, setNivel]);
  return <EscalaTextoContext.Provider value={valor}>{children}</EscalaTextoContext.Provider>;
}

export function useEscalaTexto(): EscalaTextoValue {
  return useContext(EscalaTextoContext);
}
