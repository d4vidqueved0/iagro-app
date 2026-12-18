/**
 * Diálogo modal sobre @rn-primitives/dialog (se dibuja en el `<PortalHost />` de app/_layout).
 * Sin animaciones de entrada/salida a propósito: ahorra memoria en equipos de 4 GB.
 */
import * as DialogPrimitive from '@rn-primitives/dialog';
import { X } from 'lucide-react-native';
import { useContext, type ComponentProps } from 'react';
import { View, type ViewProps } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

type ConClase<T> = T & { className?: string };

export function DialogContent({
  className,
  children,
  ocultarCerrar = false,
  ...props
}: ConClase<ComponentProps<typeof DialogPrimitive.Content>> & { ocultarCerrar?: boolean }) {
  // El overlay cubre la pantalla completa (edge-to-edge): el contenido respeta las áreas seguras.
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className="absolute inset-0 items-center justify-center bg-black/60 px-4"
        style={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}
      >
        <DialogPrimitive.Content
          className={cn('w-full max-w-lg gap-4 rounded-2xl border border-border bg-card p-5', className)}
          {...props}
        >
          {children}
          {!ocultarCerrar && (
            <DialogPrimitive.Close
              accessibilityLabel="Cerrar"
              hitSlop={8}
              className="absolute right-2 top-2 h-12 w-12 items-center justify-center rounded-lg"
            >
              <X size={22} color={paleta.mutedForeground} />
            </DialogPrimitive.Close>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('gap-1.5 pr-10', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ConClase<ViewProps>) {
  return <View className={cn('flex-row flex-wrap justify-end gap-2', className)} {...props} />;
}

export function DialogTitle({ className, ...props }: ConClase<ComponentProps<typeof DialogPrimitive.Title>>) {
  return <DialogPrimitive.Title className={cn('text-lg font-semibold text-titulo', className)} {...props} />;
}

export function DialogDescription({
  className,
  ...props
}: ConClase<ComponentProps<typeof DialogPrimitive.Description>>) {
  return <DialogPrimitive.Description className={cn('text-sm leading-5 text-cuerpo', className)} {...props} />;
}
