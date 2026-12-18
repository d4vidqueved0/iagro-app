import { useRouter } from 'expo-router';
import { Sprout } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { LimiteEditor } from '@/components/mapa/LimiteEditor';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PredioForm } from '@/components/PredioForm';
import { PantallaVacia } from '@/components/StatusScreens';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Text } from '@/components/ui/text';
import { createPredio } from '@/db/repositories/predios';
import { useUserId } from '@/hooks/useAuth';
import { useDatabase } from '@/hooks/useDatabase';
import { useRolGlobal } from '@/hooks/usePerfil';
import { useSync } from '@/hooks/useSync';
import { CENTRO_POR_DEFECTO } from '@/services/geo/estiloMapa';
import { rectanguloLimiteInicial } from '@/services/geo/limitePredio';
import type { Coordenadas, PredioInput } from '@/types/forms';

/**
 * Nuevo predio en 2 pasos en la misma pantalla: 1) nombre, superficie (opcional) y punto de
 * partida; 2) el LÍMITE del predio (obligatorio), con el mismo editor de rectángulo de las
 * subparcelas. El predio se crea con su límite en una sola transacción: sin límite no se guarda.
 * Solo el agricultor tiene predios propios: otro rol que llegue a esta ruta ve un aviso
 * (Supabase lo rechaza igual, migración 20261217000001).
 */
export default function NuevoPredioScreen() {
  const { db } = useDatabase();
  const userId = useUserId();
  const router = useRouter();
  const { solicitar } = useSync();
  const [datos, setDatos] = useState<{ input: PredioInput; partida: Coordenadas | null } | null>(null);
  const rol = useRolGlobal();

  if (rol === 'cargando') return <PantallaVacia />;
  if (rol !== 'agricultor') {
    return (
      <EmptyState
        pantallaCompleta
        icono={Sprout}
        titulo="Solo el agricultor registra predios"
        descripcion="Como agrónomo trabajas en los predios a los que te invitan."
        accion={{ etiqueta: 'Volver al inicio', onPress: () => router.replace('/'), variante: 'outline' }}
      />
    );
  }

  if (datos === null) {
    return (
      <View className="flex-1 bg-background">
        <PredioForm
          cabecera={<OfflineBanner />}
          textoGuardar="Continuar: dibujar el límite"
          pedirPartida
          onGuardar={async (input, partida) => setDatos({ input, partida })}
        />
      </View>
    );
  }

  const centro = datos.partida !== null ? ([datos.partida.lng, datos.partida.lat] as const) : CENTRO_POR_DEFECTO;
  return (
    <View className="flex-1 bg-background">
      <LimiteEditor
        cabecera={<OfflineBanner />}
        inicial={{ rect: rectanguloLimiteInicial([centro[0], centro[1]], datos.input.superficie_ha) }}
        subparcelas={[]}
        superficieDeclaradaHa={datos.input.superficie_ha}
        titulo="Guardar predio"
        mensajeExito="Predio guardado en el teléfono"
        encabezado={
          <View className="gap-1">
            <Text variant="seccion">{`Paso 2 de 2 · Límite de «${datos.input.nombre}»`}</Text>
            <Text variant="cuerpo">
              El límite marca el contorno del campo. Después divides el predio en subparcelas dentro de él: solo ellas
              muestran el estado del cultivo.
            </Text>
            {datos.partida === null && (
              <Text variant="meta">Sin punto de partida: toca el mapa donde está tu campo para llevar el límite ahí.</Text>
            )}
          </View>
        }
        secundario={
          <Button variant="outline" onPress={() => setDatos(null)}>
            Volver a los datos
          </Button>
        }
        onGuardar={async (vertices) => {
          const id = await createPredio(db, userId, datos.input, vertices);
          solicitar();
          router.replace({ pathname: '/predios/[id]', params: { id } });
        }}
      />
    </View>
  );
}
