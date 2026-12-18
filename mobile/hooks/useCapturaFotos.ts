/**
 * Fotos de una observación en edición. Cada captura (cámara o galería) se comprime y cifra de
 * inmediato; si el formulario se abandona sin guardar, los `.enc` se eliminan al desmontar.
 */
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useCicloMapa } from '@/hooks/useCicloMapa';
import { usePermission } from '@/hooks/usePermission';
import { procesarFoto } from '@/services/photoPipeline';
import { eliminarEvidencia, eliminarTemporal } from '@/services/photoStorage';
import { MAX_FOTOS_POR_OBSERVACION } from '@/services/validation';
import type { FotoCifrada } from '@/types/forms';

type Asset = Pick<ImagePicker.ImagePickerAsset, 'uri' | 'width' | 'height'>;

function mensajeDe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * @param maximo Fotos nuevas que se pueden sumar (al editar una observación: el máximo menos las
 * que ya tiene).
 */
export function useCapturaFotos(maximo: number = MAX_FOTOS_POR_OBSERVACION) {
  const permiso = usePermission('camara');
  const { pausarMapas, reanudarMapas } = useCicloMapa();
  const [fotos, setFotos] = useState<FotoCifrada[]>([]);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fotosRef = useRef<FotoCifrada[]>([]);
  const guardadas = useRef(false);

  useEffect(() => {
    fotosRef.current = fotos;
  }, [fotos]);

  useEffect(
    () => () => {
      if (guardadas.current) return;
      for (const f of fotosRef.current) {
        try {
          eliminarEvidencia(f.localPath);
        } catch {
          // El barrido de huérfanos al iniciar la app la eliminará.
        }
      }
    },
    [],
  );

  /**
   * Comprime y cifra un asset (`procesarFoto` borra sus temporales) y lo agrega a `fotos`.
   * Si falla, borra la copia en caché del asset y devuelve el motivo; si no, `null`.
   */
  const guardarAsset = useCallback(async (asset: Asset): Promise<string | null> => {
    try {
      const foto = await procesarFoto({ uri: asset.uri, width: asset.width, height: asset.height });
      fotosRef.current = [...fotosRef.current, foto];
      setFotos((prev) => [...prev, foto]);
      return null;
    } catch (e) {
      eliminarTemporal(asset.uri);
      return mensajeDe(e);
    }
  }, []);

  const capturar = useCallback(async () => {
    setError(null);
    if (fotosRef.current.length >= maximo) return;
    if (!(await permiso.asegurar())) return;

    // CLAUDE.md §5.7: el mapa 3D y la cámara no deben coexistir en memoria (4 GB RAM).
    await pausarMapas();
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 1,
        exif: false,
        base64: false,
        allowsEditing: false,
      });
    } finally {
      reanudarMapas();
    }
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset === undefined) return;

    setProcesando(true);
    try {
      const fallo = await guardarAsset(asset);
      if (fallo !== null) setError(`No se pudo guardar la foto: ${fallo}`);
    } finally {
      setProcesando(false);
    }
  }, [permiso, pausarMapas, reanudarMapas, guardarAsset, maximo]);

  /**
   * Fotos ya tomadas, desde el Photo Picker del sistema (no requiere permiso de galería en
   * Android; `photosPermission: false` en app.config). Hasta completar el cupo de la observación.
   */
  const elegirDeGaleria = useCallback(async () => {
    setError(null);
    const restantes = maximo - fotosRef.current.length;
    if (restantes <= 0) return;

    // CLAUDE.md §5.7: igual que la cámara, el selector no convive con el mapa 3D en memoria.
    await pausarMapas();
    let result: ImagePicker.ImagePickerResult;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: restantes,
        quality: 1,
        exif: false,
        base64: false,
      });
    } finally {
      reanudarMapas();
    }
    if (result.canceled || result.assets.length === 0) return;

    // Por si el selector ignora `selectionLimit`: el excedente no se procesa y su copia se borra.
    const aProcesar = result.assets.slice(0, restantes);
    const excedente = result.assets.slice(restantes);
    for (const a of excedente) eliminarTemporal(a.uri);

    setProcesando(true);
    let fallidas = 0;
    let ultimoFallo = '';
    try {
      // De a una (4 GB RAM): nunca dos imágenes decodificadas a la vez.
      for (const asset of aProcesar) {
        const fallo = await guardarAsset(asset);
        if (fallo !== null) {
          fallidas += 1;
          ultimoFallo = fallo;
        }
      }
    } finally {
      setProcesando(false);
    }

    const avisos: string[] = [];
    if (fallidas > 0) {
      avisos.push(
        fallidas === 1
          ? `No se pudo guardar 1 foto: ${ultimoFallo}`
          : `No se pudieron guardar ${fallidas} fotos: ${ultimoFallo}`,
      );
    }
    if (excedente.length > 0) {
      avisos.push(
        `Se agregaron solo ${aProcesar.length}: el máximo es ${MAX_FOTOS_POR_OBSERVACION} fotos por observación.`,
      );
    }
    if (avisos.length > 0) setError(avisos.join(' '));
  }, [pausarMapas, reanudarMapas, guardarAsset, maximo]);

  const quitar = useCallback((id: string) => {
    const foto = fotosRef.current.find((f) => f.id === id);
    if (foto !== undefined) eliminarEvidencia(foto.localPath);
    setFotos((prev) => prev.filter((f) => f.id !== id));
  }, []);

  /** Llamar tras confirmar el guardado en SQLite: los archivos pasan a pertenecer a la base. */
  const marcarGuardadas = useCallback(() => {
    guardadas.current = true;
  }, []);

  return {
    fotos,
    procesando,
    error,
    permiso: permiso.estado,
    puedeAgregar: fotos.length < maximo && !procesando,
    capturar,
    elegirDeGaleria,
    quitar,
    marcarGuardadas,
  };
}
