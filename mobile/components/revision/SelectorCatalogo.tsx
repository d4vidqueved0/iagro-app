import { BookOpenCheck, SearchX } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { FiltrosGestion } from '@/components/gestion/FiltrosGestion';
import { FilaPlaguicida } from '@/components/revision/FilaPlaguicida';
import { AvisoEnLinea } from '@/components/ui/aviso-en-linea';
import { FilaVacia } from '@/components/ui/fila-vacia';
import { filtrarCatalogo } from '@/services/filtroTratamientos';
import type { PlaguicidaSag } from '@/types/fase8';

interface Props {
  productos: readonly PlaguicidaSag[];
  onSeleccionar: (id: string) => void;
}

/**
 * Paso 1 de la prescripción: elegir el producto del catálogo SAG (réplica local de solo lectura,
 * solo vigentes y autorizados para trigo). QA 2026-12: lista compacta con búsqueda por nombre,
 * ingrediente o N° SAG, en vez de las fichas completas una tras otra; la ficha del elegido va en
 * el paso 2, junto a la dosis.
 */
export function SelectorCatalogo({ productos, onSeleccionar }: Props) {
  const [texto, setTexto] = useState('');
  if (productos.length === 0) {
    return (
      <AvisoEnLinea testID="catalogo-vacio" icono={BookOpenCheck} titulo="Sin productos SAG disponibles">
        El catálogo local no tiene productos vigentes para trigo. Actualiza con conexión para descargar la versión
        verificada del catálogo.
      </AvisoEnLinea>
    );
  }
  const visibles = filtrarCatalogo(productos, texto);
  return (
    <View className="gap-2">
      <FiltrosGestion texto={texto} onTexto={setTexto} placeholder="Buscar producto, ingrediente o N° SAG" />
      {visibles.length === 0 ? (
        <FilaVacia icono={SearchX} texto="Ningún producto coincide con la búsqueda" />
      ) : (
        visibles.map((p) => <FilaPlaguicida key={p.id} producto={p} onPress={() => onSeleccionar(p.id)} />)
      )}
    </View>
  );
}
