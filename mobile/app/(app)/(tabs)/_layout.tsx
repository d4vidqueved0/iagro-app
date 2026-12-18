/**
 * Barra de navegación principal (Bloque 1; UX Etapa A): 4 pestañas con ícono y etiqueta
 * visibles, de 66 px de alto más el área de la barra del sistema. La pestaña activa se marca con
 * una «píldora» verde suave detrás del ícono, trazo más grueso y etiqueta en negrita (no solo
 * con el tinte, que se pierde al sol). Cada toque da una respuesta háptica breve. Cuenta muestra
 * cuántos registros esperan envío.
 *
 * El `admin` es un rol de gestión pura: solo ve Inicio (panel de administración) y Cuenta.
 * Mientras el rol aún se lee, Observaciones y Gestión también se ocultan, para que un agrónomo o
 * un admin no vea por un instante la interfaz del agricultor.
 *
 * Las pantallas dibujan su propio `EncabezadoPantalla` (título grande + acción), así que el
 * header de React Navigation va oculto. Captura, formularios, detalle, revisión y mapa 3D viven
 * en el Stack de `app/(app)/_layout.tsx`, fuera de las pestañas.
 *
 * Las opciones de React Navigation (`tabBarStyle`, `sceneStyle`) no admiten `className`: son
 * objetos de estilo, como el `style` de MapLibre (excepción de CLAUDE.md §5.9).
 */
import * as Haptics from 'expo-haptics';
import { Tabs } from 'expo-router';
import type { BottomTabBarButtonProps } from 'expo-router/js-tabs';
import { ClipboardCheck, House, Leaf, UserRound, type LucideIcon } from 'lucide-react-native';
import { Pressable, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { useConteoDictamenesNuevos } from '@/hooks/useConteoDictamenesNuevos';
import { useConteoPorRevisar } from '@/hooks/useConteoPorRevisar';
import { useInvitacionesPendientes } from '@/hooks/useInvitacionesPendientes';
import { useRolGlobal } from '@/hooks/usePerfil';
import { useSync } from '@/hooks/useSync';
import { paleta } from '@/lib/paleta';
import { cn } from '@/lib/utils';

const ALTO_BARRA_PESTANAS = 66;

/**
 * Círculos con número de la barra: todos en el verde de la marca (QA 2026-12) y solo para lo que
 * requiere tu acción (V3: también los dictámenes nuevos del agricultor en Observaciones). Lo pendiente de envío no es un círculo: se ve en la barra de sincronización
 * de Cuenta y en el nombre accesible de la pestaña.
 */
const BADGE = { backgroundColor: paleta.primary, color: paleta.primaryForeground, fontSize: 11, fontWeight: '700' } as const;

function IconoPestana({ Icono, color, activa }: { Icono: LucideIcon; color: ColorValue; activa: boolean }) {
  return (
    <View className={cn('h-8 w-14 items-center justify-center rounded-full', activa && 'bg-primary-soft')}>
      <Icono size={24} color={String(color)} strokeWidth={activa ? 2.25 : 1.75} />
    </View>
  );
}

/** Botón de pestaña: área táctil completa (≥ 48 px), onda de Android y háptica al presionar. */
function BotonPestana(props: BottomTabBarButtonProps) {
  const { children, onPress, onLongPress, testID, style } = props;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: props['aria-selected'] === true }}
      accessibilityLabel={props['aria-label']}
      testID={testID}
      onPressIn={() => {
        Haptics.selectionAsync().catch(() => undefined);
      }}
      onPress={onPress}
      onLongPress={onLongPress ?? undefined}
      android_ripple={{ color: paleta.primarySoft, borderless: true }}
      className="min-h-12 flex-1 items-center justify-center"
      style={style}
    >
      {children}
    </Pressable>
  );
}

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  const { pendientes } = useSync();
  const porEnviar = pendientes ?? 0;
  const invitaciones = useInvitacionesPendientes();
  const rol = useRolGlobal();
  const porRevisar = useConteoPorRevisar(rol === 'agronomo');
  // Dictámenes sin abrir en las observaciones propias (agricultor; V3).
  const dictamenesNuevos = useConteoDictamenesNuevos(rol === 'agricultor');
  // `href: null` oculta la pestaña (la ruta sigue existiendo, pero no se ofrece).
  const hrefCampo = rol === 'admin' || rol === 'cargando' ? null : undefined;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarButton: (props) => <BotonPestana {...props} />,
        tabBarActiveTintColor: paleta.primary,
        tabBarInactiveTintColor: paleta.mutedForeground,
        tabBarLabel: ({ focused, color, children }) => (
          // Barra de alto fijo (66 px): la etiqueta crece como máximo un 15 % (sistema × app).
          <Text
            numberOfLines={1}
            escalaMaxima={1.15}
            className={cn('mt-0.5 text-[13px]', focused ? 'font-bold' : 'font-semibold')}
            style={{ color }}
          >
            {children}
          </Text>
        ),
        tabBarStyle: {
          height: ALTO_BARRA_PESTANAS + bottom,
          paddingTop: 6,
          paddingBottom: bottom + 8,
          backgroundColor: paleta.card,
          borderTopColor: paleta.border,
          borderTopWidth: 1,
          elevation: 0,
        },
        tabBarBadgeStyle: BADGE,
        sceneStyle: { backgroundColor: paleta.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, focused }) => <IconoPestana Icono={House} color={color} activa={focused} />,
        }}
      />
      <Tabs.Screen
        name="observaciones"
        options={{
          title: 'Observaciones',
          tabBarBadge: dictamenesNuevos > 0 ? dictamenesNuevos : undefined,
          tabBarAccessibilityLabel:
            dictamenesNuevos > 0
              ? `Observaciones, ${dictamenesNuevos} ${dictamenesNuevos === 1 ? 'dictamen nuevo' : 'dictámenes nuevos'}`
              : 'Observaciones',
          href: hrefCampo,
          tabBarIcon: ({ color, focused }) => <IconoPestana Icono={Leaf} color={color} activa={focused} />,
        }}
      />
      <Tabs.Screen
        name="gestion"
        options={{
          title: 'Gestión',
          tabBarBadge: porRevisar > 0 ? porRevisar : undefined,
          tabBarAccessibilityLabel: porRevisar > 0 ? `Gestión, ${porRevisar} observaciones por revisar` : 'Gestión',
          href: hrefCampo,
          tabBarIcon: ({ color, focused }) => <IconoPestana Icono={ClipboardCheck} color={color} activa={focused} />,
        }}
      />
      <Tabs.Screen
        name="cuenta"
        options={{
          title: 'Cuenta',
          tabBarBadge: invitaciones > 0 ? invitaciones : undefined,
          tabBarAccessibilityLabel: [
            'Cuenta',
            invitaciones > 0 ? `${invitaciones} invitaciones por responder` : null,
            porEnviar > 0 ? `${porEnviar} registros pendientes de envío` : null,
          ]
            .filter((t) => t !== null)
            .join(', '),
          tabBarIcon: ({ color, focused }) => <IconoPestana Icono={UserRound} color={color} activa={focused} />,
        }}
      />
    </Tabs>
  );
}
