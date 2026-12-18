import { useRef, useState, type ReactNode } from 'react';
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
import { CLASES_MARCA, NOMBRE_APP } from '@/lib/marca';
import { mensajeVisible } from '@/lib/mensajes';
import { MIN_PASSWORD_LENGTH } from '@/services/authErrors';

interface AuthFormProps {
  title: string;
  subtitle?: string;
  submitLabel: string;
  /** Etiqueta mientras se envía (p. ej. «Ingresando…»). */
  loadingLabel: string;
  /**
   * `registro` muestra la barra de seguridad y no deja enviar con menos de
   * `MIN_PASSWORD_LENGTH` caracteres. Ningún modo usa Autofill (diálogo de Google al entrar).
   */
  modo: 'login' | 'registro';
  /** Devuelve un mensaje de error para mostrar, o `null` si todo salió bien. */
  onSubmit: (email: string, password: string) => Promise<string | null>;
  notice?: string | null;
  /** Campos antes del correo (registro: nombre y teléfono). */
  camposExtra?: ReactNode;
  /** Nota breve bajo el botón principal (p. ej. privacidad de los datos de contacto). */
  nota?: ReactNode;
  footer?: ReactNode;
}

/**
 * Inicio de sesión y registro. UX Etapa C: sin header (el título va en la pantalla, una sola
 * vez), marca tipográfica «IAgro» (sin logo), teclado gestionado, etiqueta de carga y errores en español. Reserva el
 * área de la barra de estado por su cuenta.
 * Skill §5: los campos van directo sobre el fondo #F8FAF9 (sin caja blanca), alineados a la
 * izquierda, y «mostrar contraseña» es un botón de 48 × 48 px dentro del campo
 * (`CampoContrasena`).
 */
export function AuthForm({ title, subtitle, submitLabel, loadingLabel, modo, onSubmit, notice, camposExtra, nota, footer }: AuthFormProps) {
  const { top } = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const enCurso = useRef(false);

  const handleSubmit = async (): Promise<void> => {
    if (enCurso.current) return;
    enCurso.current = true;
    setLoading(true);
    setError(null);
    try {
      const mensaje = await onSubmit(email, password);
      setError(mensaje === null ? null : mensajeVisible(mensaje, 'sesion'));
    } finally {
      enCurso.current = false;
      setLoading(false);
    }
  };

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: top }}>
      <PantallaFormulario cabecera={<OfflineBanner />} contentClassName="flex-grow justify-center gap-5 p-6">
        <View className="gap-4">
          {/* Solo la tipografía de la marca: el logo representa la app desde fuera (launcher). */}
          <Text accessibilityRole="header" className={CLASES_MARCA}>
            {NOMBRE_APP}
          </Text>
          <View className="gap-1">
            <Text variant="titulo">{title}</Text>
            {subtitle ? <Text variant="cuerpo">{subtitle}</Text> : null}
          </View>
        </View>
        {notice ? (
          <AvisoEnLinea>{notice}</AvisoEnLinea>
        ) : null}
        <View className="gap-4">
            {camposExtra}
            <FormField
              label="Correo electrónico"
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                setError(null);
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              {...PROPS_SIN_AUTOFILL}
              placeholder="nombre@correo.cl"
            />
            <CampoContrasena
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                setError(null);
              }}
              mostrarSeguridad={modo === 'registro'}
            />
            <MensajeError>{error}</MensajeError>
            <Button
              size="lg"
              disabled={modo === 'registro' && password.length < MIN_PASSWORD_LENGTH}
              loading={loading}
              loadingText={loadingLabel}
              onPress={() => void handleSubmit()}
            >
              {submitLabel}
            </Button>
            {nota}
        </View>
        {footer}
      </PantallaFormulario>
    </View>
  );
}
