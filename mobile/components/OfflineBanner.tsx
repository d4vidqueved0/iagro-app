import { WifiOff } from 'lucide-react-native';
import { View } from 'react-native';

import { TextoBase as Text } from '@/components/ui/texto-base';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { paleta } from '@/lib/paleta';

export function OfflineBanner() {
  const { isOffline } = useNetworkStatus();
  if (!isOffline) return null;
  return (
    <View accessibilityRole="alert" className="flex-row items-center justify-center gap-2 border-b border-warning bg-warning-soft px-4 py-2">
      <WifiOff size={18} color={paleta.warningStrong} />
      <Text className="text-sm font-semibold text-warning-strong">Sin conexión — trabajando con datos locales</Text>
    </View>
  );
}
