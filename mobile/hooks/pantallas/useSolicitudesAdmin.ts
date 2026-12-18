/**
 * Lógica de la pantalla «Solicitudes de agrónomos» (admin, CLAUDE.md §5.8). Requiere conexión:
 * la lista y la resolución son RPC que validan en Postgres que el usuario sea admin.
 * Aprobar pide confirmación; rechazar recoge un motivo opcional y confirma antes de enviar.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useConfirm } from '@/components/ui/confirm-dialog';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useToast } from '@/hooks/useToast';
import { mensajeVisible } from '@/lib/mensajes';
import { listarSolicitudesAgronomos, normalizarMotivo, resolverSolicitudAgronomo } from '@/services/admin';
import type { SolicitudAgronomoPendiente } from '@/types/fase8';

export type EstadoSolicitudesAdmin =
  | { tipo: 'cargando' }
  | { tipo: 'sin_red' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; solicitudes: SolicitudAgronomoPendiente[] };

export interface AccionEnCurso {
  usuarioId: string;
  aprobar: boolean;
}

export function nombreSolicitante(s: SolicitudAgronomoPendiente): string {
  return s.nombre_visible ?? s.email;
}

/** `habilitado` es falso mientras no se sabe si el usuario es admin: no se llama a la RPC. */
export function useSolicitudesAdmin(habilitado: boolean = true) {
  const { isOnline, isOffline } = useNetworkStatus();
  const toast = useToast();
  const confirmar = useConfirm();
  const [estado, setEstado] = useState<EstadoSolicitudesAdmin>({ tipo: 'cargando' });
  const [enCurso, setEnCurso] = useState<AccionEnCurso | null>(null);
  const [rechazando, setRechazando] = useState<SolicitudAgronomoPendiente | null>(null);

  const cargar = useCallback(async () => {
    if (!habilitado) return;
    if (isOffline) {
      setEstado({ tipo: 'sin_red' });
      return;
    }
    if (!isOnline) return; // Red aún desconocida: se mantiene el esqueleto.
    const r = await listarSolicitudesAgronomos();
    setEstado(r.ok ? { tipo: 'listo', solicitudes: r.datos } : { tipo: 'error', mensaje: r.mensaje });
  }, [habilitado, isOnline, isOffline]);

  useFocusEffect(
    useCallback(() => {
      void cargar();
    }, [cargar]),
  );

  const resolver = async (s: SolicitudAgronomoPendiente, aprobar: boolean, motivo: string | null): Promise<void> => {
    setEnCurso({ usuarioId: s.usuario_id, aprobar });
    const r = await resolverSolicitudAgronomo(s.usuario_id, aprobar, motivo);
    setEnCurso(null);
    if (!r.ok) {
      toast.error(mensajeVisible(r.mensaje, 'enviar'));
      await cargar();
      return;
    }
    toast.exito(
      aprobar
        ? `${nombreSolicitante(s)} ya tiene el perfil de agrónomo.`
        : `Solicitud de ${nombreSolicitante(s)} rechazada.`,
    );
    await cargar();
  };

  const aprobar = async (s: SolicitudAgronomoPendiente): Promise<void> => {
    if (enCurso !== null) return;
    const ok = await confirmar({
      titulo: '¿Aprobar solicitud?',
      descripcion: `${nombreSolicitante(s)} podrá dictaminar observaciones y prescribir tratamientos en los predios que lo inviten.`,
      confirmar: 'Aprobar',
    });
    if (ok) await resolver(s, true, null);
  };

  /** Abre el diálogo del motivo (opcional). */
  const pedirRechazo = (s: SolicitudAgronomoPendiente): void => {
    if (enCurso === null) setRechazando(s);
  };

  const cancelarRechazo = (): void => setRechazando(null);

  /** Cierra el diálogo del motivo, confirma y envía el rechazo. */
  const confirmarRechazo = async (motivo: string): Promise<void> => {
    const s = rechazando;
    if (s === null) return;
    setRechazando(null);
    const m = normalizarMotivo(motivo);
    const ok = await confirmar({
      titulo: '¿Rechazar solicitud?',
      descripcion:
        m === null
          ? `${nombreSolicitante(s)} seguirá como agricultor y podrá postular de nuevo.`
          : `${nombreSolicitante(s)} seguirá como agricultor y verá el motivo: «${m}».`,
      confirmar: 'Rechazar',
      variante: 'destructive',
    });
    if (ok) await resolver(s, false, m);
  };

  return { estado, enCurso, rechazando, cargar, aprobar, pedirRechazo, cancelarRechazo, confirmarRechazo };
}

/**
 * Número de solicitudes pendientes para el badge de Cuenta (solo admin y con conexión; `null`
 * sin red, mientras carga o si falla: la fila se muestra igual, sin contador).
 */
export function useContadorSolicitudesAdmin(esAdmin: boolean): number | null {
  const { isOnline } = useNetworkStatus();
  const [contador, setContador] = useState<number | null>(null);
  useFocusEffect(
    useCallback(() => {
      let activo = true;
      if (!esAdmin || !isOnline) {
        setContador(null);
        return undefined;
      }
      void listarSolicitudesAgronomos().then((r) => {
        if (activo) setContador(r.ok ? r.datos.length : null);
      });
      return () => {
        activo = false;
      };
    }, [esAdmin, isOnline]),
  );
  return contador;
}
