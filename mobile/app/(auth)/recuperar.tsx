import { useRouter } from 'expo-router';
import { KeyRound, WifiOff } from 'lucide-react-native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CampoContrasena } from '@/components/CampoContrasena';
import { FormField } from '@/components/FormField';
import { OfflineBanner } from '@/components/OfflineBanner';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { Button } from '@/components/ui/button';
import { PROPS_SIN_AUTOFILL } from '@/components/ui/input';
import { MensajeError } from '@/components/ui/mensaje-error';
import { PantallaFormulario } from '@/components/ui/pantalla-formulario';
import { Text } from '@/components/ui/text';
import { AVISO_SIN_RED_RECUPERACION, useRecuperacion } from '@/hooks/pantallas/useRecuperacion';
import { paleta } from '@/lib/paleta';
import { LARGO_CODIGO_MAX } from '@/services/recuperacion';

/**
 * Recuperación de contraseña con código numérico enviado por correo (requiere red). Mismo layout que
 * `AuthForm`: sin header, campos directo sobre el fondo y acciones de 48 px (skill §5).
 */
export default function RecuperarScreen() {
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const r = useRecuperacion();
  const enCodigo = r.paso === 'codigo';

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: top }}>
      <PantallaFormulario cabecera={<OfflineBanner />} contentClassName="flex-grow justify-center gap-5 p-6">
        <View className="gap-4">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-primary">
            <KeyRound size={30} color={paleta.primaryForeground} />
          </View>
          <View className="gap-1">
            <Text variant="titulo">Recuperar contraseña</Text>
            <Text variant="cuerpo">
              {enCodigo
                ? `Enviamos un código a ${r.email.trim()}. Escríbelo y elige una contraseña nueva.`
                : 'Te enviaremos un código de verificación a tu correo.'}
            </Text>
          </View>
        </View>

        {r.isOffline ? (
          <AvisoEnLinea icono={WifiOff} accessibilityRole="alert">
            {AVISO_SIN_RED_RECUPERACION}
          </AvisoEnLinea>
        ) : null}

        {/* Sin Autofill en ningún campo (diálogo de Google al entrar a la app). */}
        <View className="gap-4">
          <FormField
            label="Correo electrónico"
            value={r.email}
            onChangeText={r.setEmail}
            editable={!enCodigo}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            {...PROPS_SIN_AUTOFILL}
            placeholder="nombre@correo.cl"
          />
          {enCodigo ? (
            <>
              {r.verificado ? null : (
                <FormField
                  label="Código de verificación"
                  value={r.codigo}
                  onChangeText={r.setCodigo}
                  keyboardType="number-pad"
                  maxLength={LARGO_CODIGO_MAX}
                  {...PROPS_SIN_AUTOFILL}
                  placeholder="Código del correo"
                  className="font-mono text-lg tracking-widest"
                />
              )}
              <CampoContrasena
                label="Nueva contraseña"
                value={r.password}
                onChangeText={r.setPassword}
                mostrarSeguridad
              />
            </>
          ) : null}
          <MensajeError>{r.error}</MensajeError>
          {enCodigo ? (
            <Button
              size="lg"
              disabled={r.isOffline}
              loading={r.enCurso === 'cambiar'}
              loadingText="Cambiando contraseña…"
              onPress={() => void r.cambiar()}
            >
              Cambiar contraseña
            </Button>
          ) : (
            <Button
              size="lg"
              disabled={r.isOffline}
              loading={r.enCurso === 'enviar'}
              loadingText="Enviando código…"
              onPress={() => void r.enviarCodigo('enviar')}
            >
              Enviar código de recuperación
            </Button>
          )}
        </View>

        <View className="gap-1">
          {enCodigo && !r.verificado ? (
            <Button
              variant="ghost"
              disabled={r.isOffline || r.enCurso !== null}
              loading={r.enCurso === 'reenviar'}
              loadingText="Reenviando…"
              onPress={() => void r.enviarCodigo('reenviar')}
            >
              Reenviar código
            </Button>
          ) : null}
          {enCodigo ? (
            <Button variant="ghost" disabled={r.enCurso !== null} onPress={() => void r.usarOtroCorreo()}>
              Usar otro correo
            </Button>
          ) : null}
          <Button variant="ghost" accessibilityRole="link" onPress={() => router.back()}>
            Volver al inicio de sesión
          </Button>
        </View>
      </PantallaFormulario>
    </View>
  );
}
