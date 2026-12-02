/**
 * Tipos compartidos del CRM del Gritómetro (Supabase).
 *
 * Este archivo es el contrato entre lib/crm y el resto de la app: no cambies
 * las formas sin coordinar con las pantallas que lo importan.
 */

export type Dificultad = "easy" | "medium" | "hard";

/** Datos de contacto que se envían SOLO si la persona aceptó la autorización. */
export interface ContactoPayload {
  celular?: string;
  correo?: string;
  acepta_datos: true;
  /** ISO 8601 del momento en que aceptó. */
  acepta_en: string;
  version_autorizacion: string;
}

/** Partida tal como se envía a la RPC `registrar_partida`. */
export interface PartidaPayload {
  /** UUID generado en el cliente (idempotencia: reintentos no duplican). */
  id: string;
  /** ISO 8601 del momento en que se jugó. */
  jugado_en: string;
  dispositivo: string;
  nombre: string;
  dificultad: Dificultad;
  nivel: number;
  nivel_nombre: string;
  puntaje: number;
  pico?: number;
  duracion_ms?: number;
  contacto?: ContactoPayload;
}

/** Fila pública del top del día (sin datos de contacto). */
export interface TopRow {
  id: string;
  nombre: string;
  puntaje: number;
  nivel: number;
  nivel_nombre: string;
  dificultad: Dificultad;
  jugado_en: string;
}

/** Resumen del día para el panel de staff (RPC `resumen_dia`). */
export interface Resumen {
  dia: string;
  partidas: number;
  jugadores: number;
  contactos: number;
  promedio: number;
  record: {
    nombre: string;
    puntaje: number;
    nivel_nombre: string;
    dificultad: Dificultad;
  } | null;
  primera: string | null;
  ultima: string | null;
  por_dificultad: Partial<
    Record<Dificultad, { partidas: number; promedio: number; maximo: number }>
  >;
  por_nivel: Record<string, number>;
  /** Partidas por dificultad y nivel (más preciso que por_nivel, que agrupa solo por nombre). */
  por_nivel_dificultad?: {
    dificultad: Dificultad;
    nivel: number;
    nivel_nombre: string;
    partidas: number;
  }[];
  por_hora: { hora: number; partidas: number }[];
  dias: { dia: string; partidas: number }[];
}

/** Partida con su contacto (solo visible para staff). */
export interface PartidaConContacto {
  id: string;
  jugado_en: string;
  dia: string;
  dispositivo: string;
  nombre: string;
  dificultad: Dificultad;
  nivel: number;
  nivel_nombre: string;
  puntaje: number;
  pico: number | null;
  duracion_ms: number | null;
  contacto: {
    celular: string | null;
    correo: string | null;
    acepta_en: string;
    version_autorizacion: string;
  } | null;
}
