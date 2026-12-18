import { useLocalSearchParams } from 'expo-router';
import { Send, ShieldX, UserMinus, Users } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { FormField } from '@/components/FormField';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PantallaVacia } from '@/components/StatusScreens';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { EncabezadoSeccion } from '@/components/ui/encabezado-seccion';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { listProfesionalesDePredio } from '@/db/repositories/bandeja';
import { getPredio } from '@/db/repositories/predios';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useLocalQuery } from '@/hooks/useLocalQuery';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { mensajeAmigable, mensajeVisible } from '@/lib/mensajes';
import { marcarRetiroVisto } from '@/services/avisosInvitaciones';
import { formatearFecha } from '@/services/format';
import { desactivarProfesional, invitarProfesional, validarCorreo } from '@/services/profesionales';
import type { PredioProfesionalLocal } from '@/types/fase8';

function estadoAsignacion(p: PredioProfesionalLocal): string {
  if (p.activo === 0) return `Desactivado${p.desactivado_at !== null ? ` el ${formatearFecha(p.desactivado_at)}` : ''}`;
  if (p.aceptado_at === null) return 'Invitación pendiente';
  return `Activo desde ${formatearFecha(p.aceptado_at)}`;
}

/**
 * Gestión de agrónomos del predio (solo dueño, con conexión). Nunca se borran: se desactivan.
 * Toda invitación es como agrónomo: solo se pide el correo.
 * UX Etapa C: «Enviando invitación…», progreso al desactivar, avisos breves y estado vacío.
 */
export default function ProfesionalesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { db } = useDatabase();
  const userId = useUserId();
  const { isOnline } = useNetworkStatus();
  const { version, solicitar } = useSync();
  const toast = useToast();
  const confirmar = useConfirm();
  const [email, setEmail] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [desactivando, setDesactivando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** `version` de sincronización al invitar: hasta que cambie, la lista avisa que se actualiza. */
  const [versionInvitacion, setVersionInvitacion] = useState<number | null>(null);

  const query = useCallback(async () => {
    void version; // La lista se actualiza con la descarga tras cada sincronización.
    const predio = await getPredio(db, userId, id);
    if (predio === null || predio.user_id !== userId) return null;
    return { predio, profesionales: await listProfesionalesDePredio(db, id) };
  }, [db, userId, id, version]);
  const { state, reload } = useLocalQuery(query);

  if (state.status === 'loading') return <PantallaVacia />;
  if (state.status === 'error') {
    return (
      <EmptyState
        pantallaCompleta
        tono="error"
        titulo="No pudimos abrir los profesionales"
        descripcion={mensajeAmigable(state.message, 'leer')}
        accion={{ etiqueta: 'Reintentar', onPress: reload }}
      />
    );
  }
  if (state.data === null) {
    return <EmptyState pantallaCompleta icono={ShieldX} titulo="Solo el dueño del predio gestiona sus profesionales" />;
  }

  const invitar = async (): Promise<void> => {
    if (enviando) return;
    const problema = validarCorreo(email);
    if (problema !== null) {
      setError(problema);
      return;
    }
    setError(null);
    setEnviando(true);
    const r = await invitarProfesional(id, email);
    setEnviando(false);
    if (!r.ok) {
      setError(mensajeVisible(r.mensaje, 'enviar'));
      return;
    }
    // Respuesta neutra: no revela si el correo corresponde a un agrónomo registrado.
    toast.exito('Si el correo pertenece a un agrónomo registrado, recibirá la invitación en la app.');
    setEmail('');
    setVersionInvitacion(version);
    solicitar();
  };

  const desactivar = async (p: PredioProfesionalLocal): Promise<void> => {
    const ok = await confirmar({
      titulo: '¿Desactivar profesional?',
      descripcion: `${p.nombre_visible ?? 'El profesional'} perderá el acceso al predio.`,
      confirmar: 'Desactivar',
      variante: 'destructive',
    });
    if (!ok) return;
    setDesactivando(p.id);
    const r = await desactivarProfesional(p.id);
    setDesactivando(null);
    if (r.ok) {
      // Retirar una invitación pendiente no debe avisarle luego «no aceptó».
      if (p.aceptado_at === null) await marcarRetiroVisto(db, p.id).catch(() => undefined);
      toast.exito('Profesional desactivado');
      solicitar();
    } else {
      toast.error(mensajeVisible(r.mensaje, 'enviar'));
    }
  };

  const { profesionales } = state.data;
  return (
    <PantallaFormulario cabecera={<OfflineBanner />} contentClassName="pb-8">
      <Card>
        <CardHeader>
          <CardTitle>Invitar agrónomo</CardTitle>
          <Text variant="meta">El agrónomo asignado valida tus observaciones y prescribe tratamientos.</Text>
        </CardHeader>
        <CardContent className="gap-4">
          <FormField
            label="Correo del agrónomo"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="nombre@correo.cl"
          />
          <MensajeError>{error}</MensajeError>
          {!isOnline && <Text variant="meta">Las invitaciones requieren conexión a internet.</Text>}
          <Button icono={Send} loading={enviando} loadingText="Enviando invitación…" disabled={!isOnline} onPress={() => void invitar()}>
            Enviar invitación
          </Button>
        </CardContent>
      </Card>

      <EncabezadoSeccion titulo="Asignados" contador={profesionales.length} />
      {versionInvitacion === version && isOnline && (
        <Text variant="meta" accessibilityLiveRegion="polite">
          Actualizando la lista…
        </Text>
      )}
      {profesionales.length === 0 ? (
        <FilaVacia icono={Users} texto="Aún no invitas a nadie" />
      ) : (
        profesionales.map((p) => (
          <Card key={p.id} className="gap-3">
            <View className="gap-1">
              <Text variant="tarjeta">{p.nombre_visible ?? 'Profesional'}</Text>
              {/* El servidor entrega el teléfono solo con la asignación activa y aceptada. */}
              {p.telefono !== null && p.activo === 1 && p.aceptado_at !== null && (
                <Text variant="meta" className="font-mono" accessibilityLabel={`Teléfono ${p.telefono}`}>
                  {p.telefono}
                </Text>
              )}
              <View className="flex-row flex-wrap items-center gap-2">
                <Badge variant="outline">Agrónomo</Badge>
                <Text variant="meta">{estadoAsignacion(p)}</Text>
              </View>
            </View>
            {p.activo === 1 && (
              <Button
                variant="destructive-outline"
                icono={UserMinus}
                loading={desactivando === p.id}
                loadingText="Desactivando…"
                disabled={!isOnline || (desactivando !== null && desactivando !== p.id)}
                onPress={() => void desactivar(p)}
              >
                Desactivar
              </Button>
            )}
          </Card>
        ))
      )}
    </PantallaFormulario>
  );
}
