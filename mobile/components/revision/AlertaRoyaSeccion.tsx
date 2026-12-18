import { AlertaRoyaForm } from '@/components/revision/AlertaRoyaForm';
import { useAlertaRoya } from '@/hooks/pantallas/useAlertaRoya';

/** Conecta `AlertaRoyaForm` con la alerta local de la observación (solo agrónomo asignado). */
export function AlertaRoyaSeccion({ observacionId }: { observacionId: string }) {
  const a = useAlertaRoya(observacionId);
  if (a.cargando) return null;
  return (
    <AlertaRoyaForm
      alerta={a.alerta}
      errorCola={a.errorCola}
      guardando={a.guardando}
      error={a.error}
      onEmitir={(r) => void a.emitir(r)}
      onAnular={() => void a.anular()}
    />
  );
}
