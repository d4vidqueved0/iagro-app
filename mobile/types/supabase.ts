export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: {
          extensions?: Json;
          operationName?: string;
          query?: string;
          variables?: Json;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      catalogo_plaguicidas_sag: {
        Row: {
          created_at: string;
          cultivo_autorizado: string[];
          dosis_etiqueta: string;
          estado_vigencia: string;
          fecha_actualizacion_fuente: string;
          id: string;
          ingrediente_activo: string;
          nombre_comercial: string;
          numero_registro_sag: string;
          periodo_carencia_dias: number;
          plaga_objetivo: string[];
          tiempo_reingreso_horas: number;
          updated_at: string;
          url_etiqueta_oficial: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          cultivo_autorizado: string[];
          dosis_etiqueta: string;
          estado_vigencia: string;
          fecha_actualizacion_fuente: string;
          id?: string;
          ingrediente_activo: string;
          nombre_comercial: string;
          numero_registro_sag: string;
          periodo_carencia_dias: number;
          plaga_objetivo: string[];
          tiempo_reingreso_horas: number;
          updated_at?: string;
          url_etiqueta_oficial: string;
        };
        Update: {
          created_at?: string;
          cultivo_autorizado?: string[];
          dosis_etiqueta?: string;
          estado_vigencia?: string;
          fecha_actualizacion_fuente?: string;
          id?: string;
          ingrediente_activo?: string;
          nombre_comercial?: string;
          numero_registro_sag?: string;
          periodo_carencia_dias?: number;
          plaga_objetivo?: string[];
          tiempo_reingreso_horas?: number;
          updated_at?: string;
          url_etiqueta_oficial?: string;
        };
        Relationships: [];
      };
      fotografias: {
        Row: {
          created_at: string;
          id: string;
          observacion_id: string;
          sha256_hash: string;
          storage_path: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          observacion_id: string;
          sha256_hash: string;
          storage_path: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          observacion_id?: string;
          sha256_hash?: string;
          storage_path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fotografias_observacion_id_fkey";
            columns: ["observacion_id"];
            isOneToOne: false;
            referencedRelation: "observaciones";
            referencedColumns: ["id"];
          },
        ];
      };
      observaciones: {
        Row: {
          clima_snapshot: Json | null;
          comentario_agronomo: string | null;
          coordenadas: unknown;
          created_at: string;
          estado_revision: string;
          evolucion_observada: string | null;
          fecha_observacion: string;
          fecha_revision: string | null;
          id: string;
          notas: string | null;
          precision_gps_m: number | null;
          predio_id: string;
          revisado_por: string | null;
          subparcela_id: string | null;
          tipo_registro: string;
          tratamiento_id: string | null;
          updated_at: string;
          user_id: string;
          variedad_trigo_snap: string;
        };
        ComputedFields: never;
        Insert: {
          clima_snapshot?: Json | null;
          comentario_agronomo?: string | null;
          coordenadas?: unknown;
          created_at?: string;
          estado_revision?: string;
          evolucion_observada?: string | null;
          fecha_observacion?: string;
          fecha_revision?: string | null;
          id?: string;
          notas?: string | null;
          precision_gps_m?: number | null;
          predio_id: string;
          revisado_por?: string | null;
          subparcela_id?: string | null;
          tipo_registro?: string;
          tratamiento_id?: string | null;
          updated_at?: string;
          user_id?: string;
          variedad_trigo_snap: string;
        };
        Update: {
          clima_snapshot?: Json | null;
          comentario_agronomo?: string | null;
          coordenadas?: unknown;
          created_at?: string;
          estado_revision?: string;
          evolucion_observada?: string | null;
          fecha_observacion?: string;
          fecha_revision?: string | null;
          id?: string;
          notas?: string | null;
          precision_gps_m?: number | null;
          predio_id?: string;
          revisado_por?: string | null;
          subparcela_id?: string | null;
          tipo_registro?: string;
          tratamiento_id?: string | null;
          updated_at?: string;
          user_id?: string;
          variedad_trigo_snap?: string;
        };
        Relationships: [
          {
            foreignKeyName: "observaciones_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "observaciones_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios_resumen";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "observaciones_subparcela_mismo_predio_fkey";
            columns: ["subparcela_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "subparcelas";
            referencedColumns: ["id", "predio_id"];
          },
          {
            foreignKeyName: "observaciones_tratamiento_mismo_predio_fkey";
            columns: ["tratamiento_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "tratamientos";
            referencedColumns: ["id", "predio_id"];
          },
          {
            foreignKeyName: "observaciones_tratamiento_mismo_predio_fkey";
            columns: ["tratamiento_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "tratamientos_v";
            referencedColumns: ["id", "predio_id"];
          },
        ];
      };
      perfiles: {
        Row: {
          created_at: string;
          estado_solicitud_agronomo: string;
          motivo_rechazo_agronomo: string | null;
          nombre_visible: string | null;
          registro_profesional: string | null;
          rol: string;
          solicitud_agronomo_at: string | null;
          telefono: string | null;
          updated_at: string;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          estado_solicitud_agronomo?: string;
          motivo_rechazo_agronomo?: string | null;
          nombre_visible?: string | null;
          registro_profesional?: string | null;
          rol?: string;
          solicitud_agronomo_at?: string | null;
          telefono?: string | null;
          updated_at?: string;
          usuario_id: string;
        };
        Update: {
          created_at?: string;
          estado_solicitud_agronomo?: string;
          motivo_rechazo_agronomo?: string | null;
          nombre_visible?: string | null;
          registro_profesional?: string | null;
          rol?: string;
          solicitud_agronomo_at?: string | null;
          telefono?: string | null;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [];
      };
      predicciones_ia: {
        Row: {
          checkpoint_version: string;
          clase_predicha: string;
          confianza: number;
          created_at: string;
          distribucion_clases: NonNullable<Json>;
          fotografia_id: string;
          id: string;
          modelo_arquitectura: string;
        };
        ComputedFields: never;
        Insert: {
          checkpoint_version: string;
          clase_predicha: string;
          confianza: number;
          created_at?: string;
          distribucion_clases: NonNullable<Json>;
          fotografia_id: string;
          id?: string;
          modelo_arquitectura?: string;
        };
        Update: {
          checkpoint_version?: string;
          clase_predicha?: string;
          confianza?: number;
          created_at?: string;
          distribucion_clases?: NonNullable<Json>;
          fotografia_id?: string;
          id?: string;
          modelo_arquitectura?: string;
        };
        Relationships: [
          {
            foreignKeyName: "predicciones_ia_fotografia_id_fkey";
            columns: ["fotografia_id"];
            isOneToOne: false;
            referencedRelation: "fotografias";
            referencedColumns: ["id"];
          },
        ];
      };
      predio_profesionales: {
        Row: {
          aceptado_at: string | null;
          activo: boolean;
          desactivado_at: string | null;
          id: string;
          invitado_at: string;
          invitado_por: string;
          predio_id: string;
          rol_en_predio: string;
          updated_at: string;
          usuario_id: string;
        };
        ComputedFields: never;
        Insert: {
          aceptado_at?: string | null;
          activo?: boolean;
          desactivado_at?: string | null;
          id?: string;
          invitado_at?: string;
          invitado_por: string;
          predio_id: string;
          rol_en_predio?: string;
          updated_at?: string;
          usuario_id: string;
        };
        Update: {
          aceptado_at?: string | null;
          activo?: boolean;
          desactivado_at?: string | null;
          id?: string;
          invitado_at?: string;
          invitado_por?: string;
          predio_id?: string;
          rol_en_predio?: string;
          updated_at?: string;
          usuario_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "predio_profesionales_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "predio_profesionales_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios_resumen";
            referencedColumns: ["id"];
          },
        ];
      };
      predios: {
        Row: {
          created_at: string;
          id: string;
          nombre: string;
          superficie_ha: number | null;
          limite: unknown;
          ubicacion: unknown;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          nombre: string;
          superficie_ha?: number | null;
          limite: unknown;
          ubicacion?: unknown;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          nombre?: string;
          superficie_ha?: number | null;
          limite?: unknown;
          ubicacion?: unknown;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      subparcelas: {
        Row: {
          area_hectareas: number;
          created_at: string;
          fecha_siembra: string | null;
          geometria: unknown;
          id: string;
          nombre: string;
          predio_id: string;
          updated_at: string;
          variedad_trigo: string;
        };
        ComputedFields: never;
        Insert: {
          area_hectareas: number;
          created_at?: string;
          fecha_siembra?: string | null;
          geometria: unknown;
          id?: string;
          nombre: string;
          predio_id: string;
          updated_at?: string;
          variedad_trigo: string;
        };
        Update: {
          area_hectareas?: number;
          created_at?: string;
          fecha_siembra?: string | null;
          geometria?: unknown;
          id?: string;
          nombre?: string;
          predio_id?: string;
          updated_at?: string;
          variedad_trigo?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subparcelas_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subparcelas_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios_resumen";
            referencedColumns: ["id"];
          },
        ];
      };
      tratamientos: {
        Row: {
          agronomo_id: string | null;
          aplicado_por: string | null;
          created_at: string;
          dosis: string | null;
          dosis_etiqueta_snap: string | null;
          dosis_prescrita: string | null;
          estado: string;
          fecha_aplicacion: string | null;
          fecha_fin_carencia: string | null;
          fecha_prescripcion: string | null;
          id: string;
          ingrediente_activo_snap: string | null;
          motivo_anulacion: string | null;
          nombre_comercial_snap: string | null;
          notas: string | null;
          numero_registro_sag_snap: string | null;
          observacion_id: string | null;
          periodo_carencia_dias_snap: number | null;
          plaguicida_sag_id: string | null;
          predio_id: string;
          producto: string | null;
          subparcela_id: string | null;
          tiempo_reingreso_horas_snap: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          agronomo_id?: string | null;
          aplicado_por?: string | null;
          created_at?: string;
          dosis?: string | null;
          dosis_etiqueta_snap?: string | null;
          dosis_prescrita?: string | null;
          estado?: string;
          fecha_aplicacion?: string | null;
          fecha_fin_carencia?: never;
          fecha_prescripcion?: string | null;
          id?: string;
          ingrediente_activo_snap?: string | null;
          motivo_anulacion?: string | null;
          nombre_comercial_snap?: string | null;
          notas?: string | null;
          numero_registro_sag_snap?: string | null;
          observacion_id?: string | null;
          periodo_carencia_dias_snap?: number | null;
          plaguicida_sag_id?: string | null;
          predio_id: string;
          producto?: string | null;
          subparcela_id?: string | null;
          tiempo_reingreso_horas_snap?: number | null;
          updated_at?: string;
        };
        Update: {
          agronomo_id?: string | null;
          aplicado_por?: string | null;
          created_at?: string;
          dosis?: string | null;
          dosis_etiqueta_snap?: string | null;
          dosis_prescrita?: string | null;
          estado?: string;
          fecha_aplicacion?: string | null;
          fecha_fin_carencia?: never;
          fecha_prescripcion?: string | null;
          id?: string;
          ingrediente_activo_snap?: string | null;
          motivo_anulacion?: string | null;
          nombre_comercial_snap?: string | null;
          notas?: string | null;
          numero_registro_sag_snap?: string | null;
          observacion_id?: string | null;
          periodo_carencia_dias_snap?: number | null;
          plaguicida_sag_id?: string | null;
          predio_id?: string;
          producto?: string | null;
          subparcela_id?: string | null;
          tiempo_reingreso_horas_snap?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tratamientos_observacion_mismo_predio_fkey";
            columns: ["observacion_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "observaciones";
            referencedColumns: ["id", "predio_id"];
          },
          {
            foreignKeyName: "tratamientos_plaguicida_sag_id_fkey";
            columns: ["plaguicida_sag_id"];
            isOneToOne: false;
            referencedRelation: "catalogo_plaguicidas_sag";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios_resumen";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_subparcela_mismo_predio_fkey";
            columns: ["subparcela_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "subparcelas";
            referencedColumns: ["id", "predio_id"];
          },
        ];
      };
    };
    Views: {
      predios_resumen: {
        Row: {
          id: string;
          n_subparcelas: number | null;
          superficie_calculada_ha: number | null;
          superficie_ha: number | null;
          superficie_limite_ha: number | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      tratamientos_v: {
        Row: {
          agronomo_id: string | null;
          aplicado_por: string | null;
          created_at: string;
          dosis: string | null;
          dosis_etiqueta_snap: string | null;
          dosis_prescrita: string | null;
          estado: string;
          fecha_aplicacion: string | null;
          fecha_fin_carencia: string | null;
          fecha_prescripcion: string | null;
          id: string;
          ingrediente_activo_snap: string | null;
          motivo_anulacion: string | null;
          nombre_comercial_snap: string | null;
          notas: string | null;
          numero_registro_sag_snap: string | null;
          observacion_id: string | null;
          periodo_carencia_dias_snap: number | null;
          plaguicida_sag_id: string | null;
          predio_id: string;
          producto: string | null;
          producto_mostrado: string | null;
          subparcela_area_hectareas: number | null;
          subparcela_id: string | null;
          subparcela_nombre: string | null;
          tiempo_reingreso_horas_snap: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "tratamientos_observacion_mismo_predio_fkey";
            columns: ["observacion_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "observaciones";
            referencedColumns: ["id", "predio_id"];
          },
          {
            foreignKeyName: "tratamientos_plaguicida_sag_id_fkey";
            columns: ["plaguicida_sag_id"];
            isOneToOne: false;
            referencedRelation: "catalogo_plaguicidas_sag";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_predio_id_fkey";
            columns: ["predio_id"];
            isOneToOne: false;
            referencedRelation: "predios_resumen";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tratamientos_subparcela_mismo_predio_fkey";
            columns: ["subparcela_id", "predio_id"];
            isOneToOne: false;
            referencedRelation: "subparcelas";
            referencedColumns: ["id", "predio_id"];
          },
        ];
      };
    };
    Functions: {
      anular_prescripcion: {
        Args: { p_motivo: string; p_tratamiento_id: string };
        Returns: {
          agronomo_id: string | null;
          aplicado_por: string | null;
          created_at: string;
          dosis: string | null;
          dosis_etiqueta_snap: string | null;
          dosis_prescrita: string | null;
          estado: string;
          fecha_aplicacion: string | null;
          fecha_fin_carencia: string | null;
          fecha_prescripcion: string | null;
          id: string;
          ingrediente_activo_snap: string | null;
          motivo_anulacion: string | null;
          nombre_comercial_snap: string | null;
          notas: string | null;
          numero_registro_sag_snap: string | null;
          observacion_id: string | null;
          periodo_carencia_dias_snap: number | null;
          plaguicida_sag_id: string | null;
          predio_id: string;
          producto: string | null;
          subparcela_id: string | null;
          tiempo_reingreso_horas_snap: number | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "tratamientos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      desactivar_profesional: {
        Args: { p_asignacion_id: string };
        Returns: undefined;
      };
      descargar_cambios: {
        Args: {
          p_desde?: string;
          p_desde_id?: string;
          p_limite?: number;
          p_predio_id: string;
          p_tabla: string;
        };
        Returns: {
          cursor_at: string;
          fila: Json;
          id: string;
        }[];
      };
      descargar_ids: {
        Args: { p_predio_id?: string; p_tabla: string };
        Returns: string[];
      };
      dictaminar_observacion: {
        Args: {
          p_comentario: string;
          p_estado: string;
          p_observacion_id: string;
        };
        Returns: {
          comentario_agronomo: string;
          estado_revision: string;
          fecha_revision: string;
          id: string;
          predio_id: string;
          revisado_por: string;
        }[];
      };
      invitar_profesional: {
        Args: { p_email: string; p_predio_id: string };
        Returns: undefined;
      };
      listar_solicitudes_agronomos: {
        Args: Record<PropertyKey, never>;
        Returns: {
          email: string;
          nombre_visible: string;
          registro_profesional: string;
          solicitud_agronomo_at: string;
          telefono: string;
          usuario_id: string;
        }[];
      };
      mi_perfil: {
        Args: Record<PropertyKey, never>;
        Returns: {
          estado_solicitud_agronomo: string;
          motivo_rechazo_agronomo: string;
          nombre_visible: string;
          registro_profesional: string;
          rol: string;
          solicitud_agronomo_at: string;
          telefono: string;
          updated_at: string;
          usuario_id: string;
        }[];
      };
      mis_invitaciones: {
        Args: Record<PropertyKey, never>;
        Returns: {
          asignacion_id: string;
          dueno_nombre: string;
          invitado_at: string;
          predio_id: string;
          predio_nombre: string;
          rol_en_predio: string;
        }[];
      };
      prescribir_tratamiento: {
        Args: {
          p_dosis_prescrita: string;
          p_id: string;
          p_notas?: string;
          p_observacion_id: string;
          p_plaguicida_sag_id: string;
        };
        Returns: {
          agronomo_id: string | null;
          aplicado_por: string | null;
          created_at: string;
          dosis: string | null;
          dosis_etiqueta_snap: string | null;
          dosis_prescrita: string | null;
          estado: string;
          fecha_aplicacion: string | null;
          fecha_fin_carencia: string | null;
          fecha_prescripcion: string | null;
          id: string;
          ingrediente_activo_snap: string | null;
          motivo_anulacion: string | null;
          nombre_comercial_snap: string | null;
          notas: string | null;
          numero_registro_sag_snap: string | null;
          observacion_id: string | null;
          periodo_carencia_dias_snap: number | null;
          plaguicida_sag_id: string | null;
          predio_id: string;
          producto: string | null;
          subparcela_id: string | null;
          tiempo_reingreso_horas_snap: number | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "tratamientos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      registrar_aplicacion: {
        Args: {
          p_fecha_aplicacion: string;
          p_notas?: string;
          p_tratamiento_id: string;
        };
        Returns: {
          agronomo_id: string | null;
          aplicado_por: string | null;
          created_at: string;
          dosis: string | null;
          dosis_etiqueta_snap: string | null;
          dosis_prescrita: string | null;
          estado: string;
          fecha_aplicacion: string | null;
          fecha_fin_carencia: string | null;
          fecha_prescripcion: string | null;
          id: string;
          ingrediente_activo_snap: string | null;
          motivo_anulacion: string | null;
          nombre_comercial_snap: string | null;
          notas: string | null;
          numero_registro_sag_snap: string | null;
          observacion_id: string | null;
          periodo_carencia_dias_snap: number | null;
          plaguicida_sag_id: string | null;
          predio_id: string;
          producto: string | null;
          subparcela_id: string | null;
          tiempo_reingreso_horas_snap: number | null;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "tratamientos";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      resolver_solicitud_agronomo: {
        Args: { p_aprobar: boolean; p_motivo?: string; p_usuario_id: string };
        Returns: undefined;
      };
      responder_invitacion: {
        Args: { p_acepta: boolean; p_asignacion_id: string };
        Returns: undefined;
      };
      solicitar_rol_agronomo: {
        Args: { p_registro_profesional: string; p_telefono: string };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
