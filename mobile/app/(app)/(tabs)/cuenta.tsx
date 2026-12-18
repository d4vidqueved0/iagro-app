import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, Database, LogOut, Mail, Pencil, Scale, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { EditarContactoDialog } from '@/components/cuenta/EditarContactoDialog';
import { RolProfesionalSeccion } from '@/components/cuenta/RolProfesionalSeccion';
import { TamanoLetraSeccion } from '@/components/cuenta/TamanoLetraSeccion';
import { OfflineBanner } from '@/components/OfflineBanner';
import { SyncStatusBar } from '@/components/SyncStatusBar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { DisclaimerBanner } from '@/components/ui/disclaimer-banner';
import { EncabezadoPantalla } from '@/components/ui/encabezado-pantalla';
import { FilaNavegacion } from '@/components/ui/fila-navegacion';
import { GrupoLista } from '@/components/ui/grupo-lista';
import { Text } from '@/components/ui/text';
import { useContadorSolicitudesAdmin } from '@/hooks/pantallas/useSolicitudesAdmin';
import { useAuth } from '@/hooks/useAuth';
import { useInvitacionesPendientes } from '@/hooks/useInvitacionesPendientes';
import { usePerfilPropio } from '@/hooks/usePerfil';
import { useSync } from '@/hooks/useSync';
import { useToast } from '@/hooks/useToast';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';

const ETIQUETA_ROL = { agricultor: 'Agricultor', agronomo: 'Agrónomo', admin: 'Administrador' } as const;

/**
 * Pestaña Cuenta (Bloque 1): estado de sincronización, perfil, invitaciones (agrónomo),
 * solicitudes de agrónomos (admin, con contador de pendientes si hay conexión), avisos
 * legales y cierre de sesión. «Salir» conserva la regla de no cerrar sesión con registros
 * pendientes en la cola (la aplica `signOut`).
 *
 * UX Etapa C: perfil con iniciales, accesos como filas, avisos legales plegables y confirmación
 * antes de cerrar sesión (avisando si hay registros sin enviar).
 */
export default function CuentaScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  const { perfil, recargar } = usePerfilPropio();
  const { pendientes } = useSync();
  const toast = useToast();
  const confirmar = useConfirm();
  const [saliendo, setSaliendo] = useState(false);
  const [avisosAbiertos, setAvisosAbiertos] = useState(false);
  const [editando, setEditando] = useState(false);
  const esAdmin = perfil?.rol === 'admin';
  const pendientesAdmin = useContadorSolicitudesAdmin(esAdmin);
  const invitaciones = useInvitacionesPendientes();

  const correo = session?.user.email ?? 'Sin correo';
  const nombre = perfil?.nombre_visible ?? correo;
  const inicial = nombre.trim().charAt(0).toUpperCase() || '?';

  const salir = async (): Promise<void> => {
    setSaliendo(true);
    const result = await signOut();
    setSaliendo(false);
    if (!result.ok) toast.aviso(result.message);
  };

  const confirmarSalida = async (): Promise<void> => {
    const conPendientes = pendientes !== null && pendientes > 0;
    const ok = await confirmar({
      titulo: '¿Cerrar sesión?',
      descripcion: conPendientes
        ? `Tienes ${plural(pendientes, 'registro')} sin enviar. Sincroniza con conexión antes de salir para no perderlos.`
        : 'Para volver a entrar necesitarás conexión a internet.',
      confirmar: 'Cerrar sesión',
      variante: conPendientes ? 'warning' : 'default',
      icono: LogOut,
    });
    if (ok) await salir();
  };

  return (
    <View className="flex-1 bg-background">
      <EncabezadoPantalla titulo="Cuenta" />
      <OfflineBanner />
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8">
        <Card className="flex-row items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-full bg-primary">
            {/* Círculo de 48 px: la inicial crece como máximo un 15 %. */}
            <Text escalaMaxima={1.15} className="text-lg font-bold text-primary-foreground">
              {inicial}
            </Text>
          </View>
          <View className="flex-1 gap-0.5">
            <Text variant="tarjeta" numberOfLines={1}>
              {nombre}
            </Text>
            {perfil?.nombre_visible ? <Text variant="meta" numberOfLines={1}>{correo}</Text> : null}
            {perfil?.telefono ? (
              <Text variant="meta" className="font-mono" numberOfLines={1}>
                {perfil.telefono}
              </Text>
            ) : null}
            <Text variant="meta">
              {perfil !== null ? ETIQUETA_ROL[perfil.rol] : 'El rol se descarga al sincronizar'}
            </Text>
          </View>
          {perfil !== null && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Editar nombre y teléfono"
              hitSlop={4}
              className="h-12 w-12 items-center justify-center rounded-lg active:bg-muted"
              onPress={() => setEditando(true)}
            >
              <Pencil size={20} color={paleta.primary} />
            </Pressable>
          )}
        </Card>

        {perfil !== null && <RolProfesionalSeccion perfil={perfil} onCambio={recargar} />}

        <SyncStatusBar />

        <TamanoLetraSeccion />

        {/* Skill §5: accesos y avisos legales en un solo grupo, íconos sin burbuja. */}
        <GrupoLista>
          <FilaNavegacion
            plana
            icono={Database}
            tono="neutro"
            titulo="Estado local y errores de envío"
            detalle="Cifrado y registros pendientes"
            onPress={() => router.push('/estado')}
          />
          {esAdmin && (
            <FilaNavegacion
              plana
              icono={ShieldCheck}
              titulo="Solicitudes de agrónomos"
              detalle="Aprobar o rechazar perfiles profesionales"
              contador={pendientesAdmin}
              testID="fila-solicitudes-admin"
              onPress={() => router.push('/admin/solicitudes')}
            />
          )}
          {perfil?.rol === 'agronomo' && (
            <FilaNavegacion
              plana
              icono={Mail}
              titulo="Invitaciones de predios"
              detalle="Predios que te asignan"
              contador={invitaciones}
              testID="fila-invitaciones"
              onPress={() => router.push('/invitaciones')}
            />
          )}
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: avisosAbiertos }}
              className="min-h-14 flex-row items-center gap-3.5 px-4 py-3 active:bg-muted"
              onPress={() => setAvisosAbiertos((v) => !v)}
            >
              <Scale size={22} color={paleta.warningStrong} />
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-semibold leading-5 text-titulo">Avisos legales</Text>
                <Text variant="meta">IA, dictamen, alertas y clima</Text>
              </View>
              {avisosAbiertos ? <ChevronUp size={20} color={paleta.meta} /> : <ChevronDown size={20} color={paleta.meta} />}
            </Pressable>
            {avisosAbiertos && (
              <View className="gap-3 px-4 pb-4">
                <DisclaimerBanner variant="ia" />
                <DisclaimerBanner variant="dictamen" />
                <DisclaimerBanner variant="riesgo" />
                <DisclaimerBanner variant="alerta" />
                <DisclaimerBanner variant="clima" />
              </View>
            )}
          </View>
        </GrupoLista>

        <Button
          variant="destructive-outline"
          icono={LogOut}
          loading={saliendo}
          loadingText="Cerrando sesión…"
          onPress={() => void confirmarSalida()}
        >
          Cerrar sesión
        </Button>
      </ScrollView>
      {editando && perfil !== null && (
        <EditarContactoDialog
          abierto
          onCerrar={() => setEditando(false)}
          inicial={{ nombre: perfil.nombre_visible ?? '', telefono: perfil.telefono ?? '' }}
          onGuardado={() => {
            setEditando(false);
            recargar();
          }}
        />
      )}
    </View>
  );
}
