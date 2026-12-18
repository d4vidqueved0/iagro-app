/**
 * Contenedor de formularios (UX Etapa A/B): el teclado nunca tapa los campos ni el botón de
 * guardar.
 *
 * Con edge-to-edge (SDK 58), Android ya no redimensiona la ventana al abrir el teclado y
 * `KeyboardAvoidingView` no reservaba el espacio en el teléfono de QA (Poco X3 Pro, Android 14):
 * el pie con «Guardar» quedaba debajo del teclado. Por eso se mide el teclado con los eventos de
 * `Keyboard` y se reserva su alto como relleno inferior.
 * El `ScrollView` usa `keyboardShouldPersistTaps="handled"`: el primer toque sobre «Guardar» con
 * el teclado abierto ya ejecuta la acción. `pie` queda fijo bajo el contenido desplazable.
 */
import { useContext, useEffect, useState, type ReactNode, type Ref } from 'react';
import { Keyboard, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { cn } from '@/lib/utils';

export interface PantallaFormularioProps {
  children: ReactNode;
  /** Acción principal fija al pie (p. ej. el botón «Guardar»). */
  pie?: ReactNode;
  /** Contenido sobre el formulario que no se desplaza (p. ej. `OfflineBanner` o un mapa). */
  cabecera?: ReactNode;
  className?: string;
  contentClassName?: string;
  /** Acceso al `ScrollView` (p. ej. para llevar a la vista un campo al final de la pantalla). */
  scrollRef?: Ref<ScrollViewInstance>;
}

/** Alto del teclado visible (0 si está cerrado). */
export function useAltoTeclado(): number {
  const [alto, setAlto] = useState(0);
  useEffect(() => {
    const mostrar = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const ocultar = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(mostrar, (e) => setAlto(e.endCoordinates.height));
    const s2 = Keyboard.addListener(ocultar, () => setAlto(0));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);
  return alto;
}

export function PantallaFormulario({ children, pie, cabecera, className, contentClassName, scrollRef }: PantallaFormularioProps) {
  const altoTeclado = useAltoTeclado();
  const bottom = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  // iOS informa el alto con el área del indicador de inicio, que el Stack ya reserva; Android
  // (edge-to-edge) informa solo el teclado, sin la barra de navegación (medido en el teléfono).
  const reserva = altoTeclado === 0 ? 0 : Platform.OS === 'ios' ? Math.max(0, altoTeclado - bottom) : altoTeclado;
  return (
    <View className={cn('flex-1 bg-background', className)} style={{ paddingBottom: reserva }}>
      {cabecera}
      <ScrollView
        ref={scrollRef}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName={cn('gap-4 px-4 py-4', contentClassName)}
      >
        {children}
      </ScrollView>
      {pie !== undefined && <View className="gap-2 border-t border-border bg-card px-4 py-3">{pie}</View>}
    </View>
  );
}
