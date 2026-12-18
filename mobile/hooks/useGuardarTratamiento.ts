/**
 * Validación + guardado de un registro `historico` del agricultor. Desde la Fase 8 no hay alta libre
 * de tratamientos (los prescribe el agrónomo): solo queda la edición.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { updateTratamiento } from '@/db/repositories/tratamientos';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useSync } from '@/hooks/useSync';
import { validarTratamiento, type TratamientoForm } from '@/services/validacionTratamiento';

export type Destino = { tipo: 'editar'; id: string };

export function useGuardarTratamiento(destino: Destino, observacionesDelPredio: readonly string[]) {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();
  const [errores, setErrores] = useState<Partial<Record<string, string>>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const guardar = async (form: TratamientoForm): Promise<void> => {
    const r = validarTratamiento(form, observacionesDelPredio);
    if (!r.ok) {
      setErrores(r.errores);
      return;
    }
    setErrores({});
    setErrorGeneral(null);
    setGuardando(true);
    try {
      await updateTratamiento(db, userId, destino.id, r.value);
      solicitar();
      router.back();
    } catch (error) {
      setErrorGeneral(error instanceof Error ? error.message : String(error));
      setGuardando(false);
    }
  };

  return { errores, errorGeneral, guardando, guardar };
}
