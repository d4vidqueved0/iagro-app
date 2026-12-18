import { ExternalLink, FlaskConical, Hourglass, Scale, type LucideIcon } from 'lucide-react-native';
import { Linking, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Text } from '@/components/ui/text';
import { paleta } from '@/lib/paleta';
import { plural } from '@/lib/plural';
import { formatearFecha } from '@/services/format';
import type { PlaguicidaSag } from '@/types/fase8';

/**
 * Datos de etiqueta de un producto del catálogo SAG (skill agritech-ui-design). Los 4 datos
 * obligatorios van destacados: el N° de registro en una píldora monoespaciada junto al nombre, y
 * el ingrediente activo, la dosis autorizada y el período de carencia en un bloque propio. Lo
 * usan el selector de prescripción y el catálogo de la pestaña Gestión (`TarjetaPlaguicida`).
 *
 * `conEnlace={false}` cuando va dentro de una opción seleccionable: así no queda un botón
 * anidado dentro de otro (el enlace se muestra aparte, `EnlaceEtiqueta`).
 */
export function DatosPlaguicida({ producto: p, conEnlace = true }: { producto: PlaguicidaSag; conEnlace?: boolean }) {
  return (
    <View className="gap-3">
      <View className="gap-1.5">
        <Text variant="tarjeta">{p.nombre_comercial}</Text>
        <View
          accessible
          accessibilityLabel={`Registro SAG N° ${p.numero_registro_sag}`}
          className="flex-row items-center gap-1.5 self-start rounded-md border border-primary bg-primary-soft px-2.5 py-1"
        >
          <Text className="text-xs font-semibold uppercase text-primary">Reg. SAG</Text>
          <Text className="font-mono text-base font-bold text-primary">{p.numero_registro_sag}</Text>
        </View>
      </View>

      <View className="gap-2.5 rounded-xl border border-border bg-background p-3">
        <DatoEtiqueta icono={FlaskConical} rotulo="Ingrediente activo" valor={p.ingrediente_activo} />
        <DatoEtiqueta icono={Scale} rotulo="Dosis autorizada" valor={p.dosis_etiqueta} />
        <View
          className="flex-row items-center gap-2 rounded-lg border border-warning bg-warning-soft px-3 py-2.5"
          accessible
          accessibilityLabel={`Período de carencia ${p.periodo_carencia_dias} días. Reingreso ${p.tiempo_reingreso_horas} horas`}
        >
          <Hourglass size={18} color={paleta.warningStrong} />
          <Text className="text-base font-bold text-warning-strong">Carencia: {plural(p.periodo_carencia_dias, 'día')}</Text>
          <Text className="text-sm text-warning-foreground">· Reingreso: {p.tiempo_reingreso_horas} h</Text>
        </View>
      </View>

      <View className="gap-0.5">
        <Text variant="meta">Objetivo: {p.plaga_objetivo.join(', ')}</Text>
        <Text variant="meta">Fuente actualizada al {formatearFecha(p.fecha_actualizacion_fuente)}</Text>
      </View>
      {conEnlace && <EnlaceEtiqueta url={p.url_etiqueta_oficial} />}
    </View>
  );
}

/** Dato de etiqueta dentro del bloque destacado: rótulo pequeño y valor en negrita. */
function DatoEtiqueta({ icono: Icono, rotulo, valor }: { icono: LucideIcon; rotulo: string; valor: string }) {
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${valor}`} className="flex-row items-start gap-2.5">
      <Icono size={18} color={paleta.primary} />
      <View className="flex-1 gap-0.5">
        <Text variant="meta">{rotulo}</Text>
        <Text className="text-base font-semibold leading-5 text-titulo">{valor}</Text>
      </View>
    </View>
  );
}

/** Tarjeta del catálogo SAG (pestaña Gestión, solo lectura). */
export function TarjetaPlaguicida({ producto }: { producto: PlaguicidaSag }) {
  return (
    <Card testID="tarjeta-plaguicida">
      <DatosPlaguicida producto={producto} />
    </Card>
  );
}

export function EnlaceEtiqueta({ url }: { url: string }) {
  return (
    <Button
      variant="ghost"
      icono={ExternalLink}
      accessibilityRole="link"
      className="self-start px-1"
      textClassName="text-sm"
      onPress={() => void Linking.openURL(url)}
    >
      Ver etiqueta oficial
    </Button>
  );
}
