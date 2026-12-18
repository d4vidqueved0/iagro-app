/**
 * Bytes de un `Blob` en memoria. El `Blob` de React Native no implementa `arrayBuffer()`
 * (lo que devuelve `supabase.storage.download`), así que se usa `FileReader.readAsArrayBuffer`,
 * que sí existe en RN y no escribe nada a disco (la foto en claro nunca toca el disco, CLAUDE.md §5.2).
 */
interface BlobLike {
  arrayBuffer?: () => Promise<ArrayBuffer>;
}

export async function blobABytes(blob: Blob): Promise<Uint8Array<ArrayBuffer>> {
  const conMetodo = blob as BlobLike;
  if (typeof conMetodo.arrayBuffer === 'function') {
    return new Uint8Array(await conMetodo.arrayBuffer());
  }
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const r: unknown = reader.result;
      if (r instanceof ArrayBuffer) resolve(r);
      else reject(new Error('No se pudo leer la foto descargada.'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer la foto descargada.'));
    reader.readAsArrayBuffer(blob);
  });
  return new Uint8Array(buffer);
}
