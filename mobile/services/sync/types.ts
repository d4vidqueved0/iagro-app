/**
 * Contratos del motor de sincronización. El acceso remoto se inyecta (`RemoteGateway`)
 * para probar la idempotencia sin red ni dispositivo.
 */
import type { TxDatabase } from '@/db/transaction';
import type { DescargaRemota } from '@/services/sync/descarga';
import type { FilaRemota } from '@/services/sync/mappers';
import type { PayloadAlertaRoya, PayloadAnulacionAlerta } from '@/types/alertaRoya';
import type { ResultadoClima } from '@/types/clima';
import type { PayloadAnulacion, PayloadAplicacion, PayloadDictamen, PayloadPrescripcion } from '@/types/fase8';

export type RemoteResult =
  | { ok: true }
  | { ok: false; status: number | null; mensaje: string; codigo?: string | undefined };

export interface RemoteGateway {
  /** Comprueba (y refresca si hace falta) la sesión antes de enviar. */
  asegurarSesion(): Promise<RemoteResult>;
  /** `UPSERT ... ON CONFLICT (id)`; solo es éxito con HTTP 200/201 y la fila devuelta. */
  upsert(fila: FilaRemota): Promise<RemoteResult>;
  /** Sube (o reemplaza) el binario en el bucket privado. */
  subirFoto(storagePath: string, jpeg: Uint8Array<ArrayBuffer>): Promise<RemoteResult>;
  /** Tamaño del objeto en Storage, para verificar la subida. */
  tamanoFoto(storagePath: string): Promise<{ ok: true; size: number } | Extract<RemoteResult, { ok: false }>>;
  /**
   * `DELETE ... WHERE id = ?` (RLS aplica). Idempotente: si la fila no existe (nunca llegó o
   * ya se borró) también es éxito. En Supabase la cascada elimina los descendientes.
   */
  borrar(tabla: TablaBorrable, id: string): Promise<RemoteResult>;
  /** Elimina objetos del bucket privado. Idempotente: los inexistentes se ignoran. */
  borrarFotos(storagePaths: readonly string[]): Promise<RemoteResult>;
  /** Fase 8 · FastAPI con el JWT del agrónomo (la RPC revalida). Idempotente por estado. */
  dictaminar(p: PayloadDictamen): Promise<RemoteResult>;
  /** Fase 8 · FastAPI; idempotente por el `id` de cliente del tratamiento. */
  prescribir(p: PayloadPrescripcion): Promise<RemoteResult>;
  /** FastAPI `POST /v1/tratamientos/{id}/anulacion` (agrónomo asignado; `prescrito → anulado`). */
  anular(p: PayloadAnulacion): Promise<RemoteResult>;
  /** Fase 8 · RPC `registrar_aplicacion` del dueño (`prescrito → aplicado`). */
  registrarAplicacion(p: PayloadAplicacion): Promise<RemoteResult>;
  /** FastAPI `POST /v1/observaciones/{id}/alerta-roya` (agrónomo asignado; idempotente por id). */
  emitirAlertaRoya(p: PayloadAlertaRoya): Promise<RemoteResult>;
  /** FastAPI `POST /v1/alertas-roya/{id}/anulacion` (solo el emisor; idempotente). */
  anularAlertaRoya(p: PayloadAnulacionAlerta): Promise<RemoteResult>;
}

export type TablaBorrable = 'predios' | 'subparcelas' | 'observaciones' | 'fotografias' | 'tratamientos';

export interface SyncDeps {
  db: TxDatabase;
  /** Usuario de la sesión: el clima solo se completa en observaciones de sus predios. */
  usuarioId: string;
  remoto: RemoteGateway;
  clima: (lat: number, lng: number, fechaIso: string) => Promise<ResultadoClima>;
  leerJpeg: (localPath: string) => Promise<Uint8Array<ArrayBuffer>>;
  sha256: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;
  now: () => Date;
  /** Fase 8: descarga incremental tras subir la cola (se omite si no se inyecta). */
  descarga?: {
    remoto: DescargaRemota;
    borrarArchivo: (localPath: string) => void;
    /** `false`: sincronización rápida, sin reconciliar borrados (señales Realtime y tras guardar). */
    reconciliar?: boolean;
  };
}

export interface ResumenSync {
  enviados: number;
  errores: number;
  bloqueados: number;
  reprogramados: number;
  climaCompletado: number;
  /** La ejecución se detuvo por falta de red o sesión; quedan pendientes. */
  interrumpida: string | null;
  /** Filas recibidas en la descarga (Fase 8). */
  descargadas: number;
  /** La descarga falló; los datos locales siguen siendo válidos y se reintenta luego. */
  errorDescarga: string | null;
}

export function resumenVacio(): ResumenSync {
  return {
    enviados: 0,
    errores: 0,
    bloqueados: 0,
    reprogramados: 0,
    climaCompletado: 0,
    interrumpida: null,
    descargadas: 0,
    errorDescarga: null,
  };
}
