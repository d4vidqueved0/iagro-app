import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Combina clases NativeWind resolviendo conflictos de Tailwind (la última gana). */
export function cn(...entradas: ClassValue[]): string {
  return twMerge(clsx(entradas));
}
