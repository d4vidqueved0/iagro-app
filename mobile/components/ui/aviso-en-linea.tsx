/**
 * Aviso en línea (UI Etapa 1): franja ámbar con borde izquierdo para situaciones que el usuario
 * debe atender (permiso denegado, catálogo vacío, aviso de sesión). Reemplaza los bloques
 * `border-l-4 border-warning` repetidos. Los avisos legales obligatorios NO van aquí: usan
 * `DisclaimerBanner`, que tiene los textos oficiales.
 */
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View, type AccessibilityRole } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export function AvisoEnLinea({
  titulo,
  children,
  icono: Icono,
  accion,
  accessibilityRole,
  testID,
  className,
}: {
  titulo?: string;
  /** Un texto se pinta con el estilo del aviso; otro nodo se muestra tal cual. */
  children: ReactNode;
  icono?: LucideIcon;
  /** Botón u otra acción bajo el texto (p. ej. «Abrir ajustes»). */
  accion?: ReactNode;
  accessibilityRole?: AccessibilityRole;
  testID?: string;
  className?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole={accessibilityRole}
      className={cn('flex-row gap-3 rounded-lg border-l-4 border-warning bg-warning-soft p-3', className)}
    >
      {Icono !== undefined && <Icono size={22} color={paleta.warningStrong} />}
      <View className="flex-1 gap-2">
        <View className="gap-1">
          {titulo !== undefined && <Text className="text-sm font-semibold text-warning-strong">{titulo}</Text>}
          {typeof children === 'string' ? (
            <Text className="text-sm leading-5 text-warning-foreground">{children}</Text>
          ) : (
            children
          )}
        </View>
        {accion}
      </View>
    </View>
  );
}
