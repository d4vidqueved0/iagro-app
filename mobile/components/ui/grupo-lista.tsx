/**
 * Grupo de filas relacionadas en un solo contenedor (skill §5, «agrupación sobre card-itis»):
 * fondo blanco, borde `slate-200`, esquinas de 16 px y un divisor `slate-100` entre filas (no
 * después de la última). Los hijos nulos o `false` se ignoran, así una fila condicional no deja
 * un divisor suelto. Pensado para `FilaNavegacion plana` y filas propias sin borde.
 */
import { Children, isValidElement, type ReactNode } from 'react';
import { View } from 'react-native';

import { cn } from '@/lib/utils';

export function GrupoLista({ children, className, testID }: { children: ReactNode; className?: string; testID?: string }) {
  const filas = Children.toArray(children).filter(isValidElement);
  return (
    <View testID={testID} className={cn('overflow-hidden rounded-2xl border border-slate-200 bg-white', className)}>
      {filas.map((fila, i) => (
        <View key={fila.key ?? i} className={cn(i < filas.length - 1 && 'border-b border-slate-100')}>
          {fila}
        </View>
      ))}
    </View>
  );
}
