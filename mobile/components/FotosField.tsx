import { Camera, Images } from 'lucide-react-native';
import { View } from 'react-native';

import { PermissionNotice } from '@/components/PermissionNotice';
import { PhotoThumbnails } from '@/components/PhotoThumbnails';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { MensajeError } from '@/components/ui/mensaje-error';
import { Text as Texto } from '@/components/ui/text';
import { useAccionUnica } from '@/hooks/useAccionUnica';
import type { useCapturaFotos } from '@/hooks/useCapturaFotos';
import { MAX_FOTOS_POR_OBSERVACION } from '@/services/validation';

type Captura = ReturnType<typeof useCapturaFotos>;

/**
 * Sección de fotos del formulario de observación (captura, miniaturas y avisos).
 * UX Etapa C: «Tomar foto» queda deshabilitado desde el toque hasta que termina el proceso
 * (permiso, cámara, compresión y cifrado), así un doble toque no abre la cámara dos veces.
 * «Elegir de galería» sigue la misma regla, y mientras uno está en curso el otro se bloquea.
 */
export function FotosField({
  captura,
  error,
  ocupadas = 0,
}: {
  captura: Captura;
  error?: string | undefined;
  /** Fotos que la observación ya tiene (al editar), para el contador. */
  ocupadas?: number;
}) {
  // `capturar` pausa los mapas antes de abrir la cámara (useCapturaFotos, CLAUDE.md §5.7);
  // aquí solo se envuelve, sin cambiar ese orden.
  const tomar = useAccionUnica(captura.capturar);
  // `elegirDeGaleria` también pausa los mapas antes de abrir el selector; no usa la cámara.
  const galeria = useAccionUnica(captura.elegirDeGaleria);
  const bloqueado = !captura.puedeAgregar || tomar.enCurso || galeria.enCurso || captura.procesando;
  const textoProceso = 'Cifrando…';
  return (
    <View className="gap-2">
      <Label>
        Fotos ({ocupadas + captura.fotos.length}/{MAX_FOTOS_POR_OBSERVACION})
      </Label>
      <Texto variant="meta">Fotografía hojas con buena luz y de cerca. Se guardan cifradas en el teléfono.</Texto>
      <PhotoThumbnails fotos={captura.fotos} onQuitar={captura.quitar} />
      <PermissionNotice tipo="camara" estado={captura.permiso} />
      <MensajeError variante="campo">{captura.error}</MensajeError>
      <MensajeError variante="campo">{error}</MensajeError>
      {captura.procesando ? <Texto variant="meta">Comprimiendo y cifrando las fotos…</Texto> : null}
      <View className="flex-row gap-2">
        <Button
          variant="outline"
          icono={Camera}
          className="flex-1 px-3"
          textClassName="shrink text-center"
          loading={tomar.enCurso}
          loadingText={captura.procesando ? textoProceso : 'Abriendo cámara…'}
          disabled={bloqueado || captura.permiso === 'bloqueado'}
          onPress={() => void tomar.ejecutar()}
        >
          {captura.fotos.length === 0 ? 'Tomar foto' : 'Tomar otra foto'}
        </Button>
        <Button
          variant="outline"
          icono={Images}
          className="flex-1 bg-muted px-3"
          textClassName="shrink text-center"
          loading={galeria.enCurso}
          loadingText={captura.procesando ? textoProceso : 'Abriendo galería…'}
          disabled={bloqueado}
          onPress={() => void galeria.ejecutar()}
        >
          Elegir de galería
        </Button>
      </View>
    </View>
  );
}
