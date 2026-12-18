/**
 * Tipos de la Fase 8 (SPEC §2.8–2.10, R8–R9): roles, dictamen profesional, catálogo SAG y
 * prescripción de tratamientos.
 */

/** Aviso obligatorio junto a la predicción preliminar y el dictamen (CLAUDE.md §1). */
export const AVISO_DICTAMEN =
  'La IA es preliminar. Solo el dictamen de tu agrónomo habilita prescribir productos SAG vigentes.';

export const ESTADOS_REVISION = [
  'pendiente_revision',
  'requiere_antecedentes',
  'aceptada',
  'rechazada',
] as const;
export type EstadoRevision = (typeof ESTADOS_REVISION)[number];

/** Estados que puede fijar el agrónomo (`pendiente_revision` es el inicial). */
export type EstadoDictamen = Exclude<EstadoRevision, 'pendiente_revision'>;

export const ETIQUETA_REVISION: Record<EstadoRevision, string> = {
  pendiente_revision: 'Pendiente de revisión',
  requiere_antecedentes: 'Requiere antecedentes',
  aceptada: 'Aceptada por agrónomo',
  rechazada: 'Rechazada por agrónomo',
};

/** Cuándo elegir cada dictamen (se muestra bajo cada opción del formulario del agrónomo). */
export const DESCRIPCION_DICTAMEN: Record<EstadoDictamen, string> = {
  aceptada: 'Confirmas el diagnóstico con la evidencia. Habilita prescribir un tratamiento y avisar a predios cercanos.',
  requiere_antecedentes:
    'Faltan fotos o datos para decidir. El agricultor los agrega editando la observación y vuelve a tu bandeja.',
  rechazada: 'La evidencia no corresponde o no sirve para diagnosticar. Se cierra para el agricultor.',
};

export type EstadoTratamiento = 'historico' | 'prescrito' | 'aplicado' | 'anulado';

export const ETIQUETA_TRATAMIENTO: Record<EstadoTratamiento, string> = {
  historico: 'Registro previo',
  prescrito: 'Prescrito',
  aplicado: 'Aplicado',
  anulado: 'Anulado',
};

/** Rol global (`perfiles.rol`). `admin` aprueba las solicitudes de agrónomo (CLAUDE.md §5.8). */
export type RolUsuario = 'agricultor' | 'agronomo' | 'admin';
/** Rol en el predio: siempre `agronomo` (el rol `tecnico` se eliminó). */
export type RolEnPredio = 'agronomo';
export type EstadoVigencia = 'vigente' | 'suspendido' | 'cancelado';

export type EstadoSolicitudAgronomo = 'ninguna' | 'pendiente' | 'aprobada' | 'rechazada';

export interface PerfilLocal {
  usuario_id: string;
  rol: RolUsuario;
  nombre_visible: string | null;
  /** Contacto del propio usuario (solo lo ve él y los vinculados a sus predios). */
  telefono: string | null;
  estado_solicitud_agronomo: EstadoSolicitudAgronomo;
  /** Privado: N° de registro profesional o institución de la solicitud. */
  registro_profesional: string | null;
  /** Privado: motivo opcional con que un admin rechazó la solicitud de agrónomo. */
  motivo_rechazo_agronomo: string | null;
  /** Fecha de la última solicitud de agrónomo (migración local 10). */
  solicitud_agronomo_at: string | null;
  updated_at: string | null;
  descargado_at: string;
}

/** Solicitud de agrónomo pendiente, tal como la entrega `listar_solicitudes_agronomos()` (admin). */
export interface SolicitudAgronomoPendiente {
  usuario_id: string;
  email: string;
  nombre_visible: string | null;
  telefono: string | null;
  registro_profesional: string | null;
  solicitud_agronomo_at: string | null;
}

export interface PredioProfesionalLocal {
  id: string;
  predio_id: string;
  usuario_id: string;
  rol_en_predio: RolEnPredio;
  /** 1 activo, 0 desactivado (SQLite no tiene booleanos). */
  activo: number;
  invitado_por: string | null;
  invitado_at: string | null;
  aceptado_at: string | null;
  desactivado_at: string | null;
  nombre_visible: string | null;
  /** Teléfono del profesional; el servidor lo entrega solo con la asignación activa y aceptada. */
  telefono: string | null;
  updated_at: string;
  descargado_at: string;
}

/** Fila de SQLite: los arreglos se guardan como JSON. */
export interface PlaguicidaSagLocal {
  id: string;
  numero_registro_sag: string;
  nombre_comercial: string;
  ingrediente_activo: string;
  cultivo_autorizado: string;
  plaga_objetivo: string;
  dosis_etiqueta: string;
  periodo_carencia_dias: number;
  tiempo_reingreso_horas: number;
  estado_vigencia: EstadoVigencia;
  fecha_actualizacion_fuente: string;
  url_etiqueta_oficial: string;
  updated_at: string | null;
  descargado_at: string;
}

export interface PlaguicidaSag
  extends Omit<PlaguicidaSagLocal, 'cultivo_autorizado' | 'plaga_objetivo' | 'updated_at' | 'descargado_at'> {
  cultivo_autorizado: string[];
  plaga_objetivo: string[];
}

/** Columnas de revisión en `observaciones` (solo las escribe el agrónomo vía FastAPI). */
export interface RevisionObservacion {
  estado_revision: EstadoRevision;
  comentario_agronomo: string | null;
  revisado_por: string | null;
  fecha_revision: string | null;
}

/** Columnas de prescripción y aplicación en `tratamientos`. */
export interface PrescripcionTratamiento {
  estado: EstadoTratamiento;
  agronomo_id: string | null;
  plaguicida_sag_id: string | null;
  fecha_prescripcion: string | null;
  dosis_prescrita: string | null;
  numero_registro_sag_snap: string | null;
  nombre_comercial_snap: string | null;
  dosis_etiqueta_snap: string | null;
  periodo_carencia_dias_snap: number | null;
  tiempo_reingreso_horas_snap: number | null;
  aplicado_por: string | null;
  motivo_anulacion: string | null;
  fecha_fin_carencia: string | null;
}

/** Payloads de la cola de subida (entidades nuevas de la Fase 8). */
export interface PayloadDictamen {
  observacion_id: string;
  estado_revision: EstadoDictamen;
  comentario_agronomo: string | null;
}

export interface PayloadPrescripcion {
  id: string;
  observacion_id: string;
  plaguicida_sag_id: string;
  dosis_prescrita: string;
  notas: string | null;
}

/** Anulación de una prescripción aún no aplicada (agrónomo asignado, motivo obligatorio). */
export interface PayloadAnulacion {
  tratamiento_id: string;
  motivo: string;
}

export const MAX_MOTIVO_ANULACION = 500;

export interface PayloadAplicacion {
  tratamiento_id: string;
  fecha_aplicacion: string;
  notas: string | null;
}
