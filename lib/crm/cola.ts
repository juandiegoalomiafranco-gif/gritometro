/**
 * Lógica pura de la cola de partidas pendientes por enviar a Supabase.
 *
 * Sin dependencias de navegador ni de red: el almacenamiento y el envío se
 * inyectan, así que todo se prueba con `node --test` (ver cola.test.ts).
 *
 * Importante: solo `import type` desde otros módulos. Node ejecuta las
 * pruebas por type stripping y no resolvería imports sin extensión.
 */

import type { ContactoPayload, Dificultad, PartidaPayload } from "./types";

export const CLAVE_COLA = "gritometro:cola-crm";
export const CLAVE_RECHAZADAS = "gritometro:cola-crm-rechazadas";
/** Partidas que no se deben enviar todavía (el jugador sigue en /contact). */
export const CLAVE_RETENIDAS = "gritometro:cola-crm-retenidas";
/**
 * Tiempo máximo que un celular o correo puede quedarse en la cola local del
 * tótem. Pasado ese plazo se borra el contacto (la partida se conserva).
 */
export const CONTACTO_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Tope de partidas en cola. Si se supera se descartan las más viejas. */
export const MAX_COLA = 2000;
/** Tope de rechazadas guardadas para diagnóstico. */
export const MAX_RECHAZADAS = 200;

/** Subconjunto de `Storage` que usa la cola (inyectable en pruebas). */
export interface AlmacenSimple {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
}

/**
 * Partida descartada porque el servidor la rechazó por validación.
 * Al guardarse para diagnóstico se le quita el contacto (sin datos personales).
 */
export interface PartidaRechazada {
  partida: PartidaPayload;
  codigo: string;
  mensaje: string;
  /** ISO 8601 del momento del rechazo. */
  en: string;
}

export interface ResultadoCola {
  enviadas: PartidaPayload[];
  restantes: PartidaPayload[];
  rechazadas: PartidaRechazada[];
}

// ---------------------------------------------------------------------------
// Errores
// ---------------------------------------------------------------------------

/** Error con el código de Postgres/PostgREST (si lo hay). */
export class ErrorCrm extends Error {
  readonly codigo: string;
  constructor(mensaje: string, codigo = "") {
    super(mensaje);
    this.name = "ErrorCrm";
    this.codigo = codigo;
  }
}

/** Extrae `code` de un error de supabase-js, de ErrorCrm o de cualquier objeto. */
export function codigoDeError(err: unknown): string {
  if (err instanceof ErrorCrm) return err.codigo;
  if (err && typeof err === "object") {
    const code = (err as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return "";
}

export function mensajeDeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return String(err);
}

/**
 * ¿El servidor rechazó la partida por datos inválidos? Esos errores no se
 * arreglan reintentando: clase 22 (datos: casts, rangos) y 23 (restricciones:
 * check, not null, FK). P0001 es el `raise exception` de la RPC (p. ej. falta
 * id), también permanente. Cualquier otro error (red, timeout, 5xx, auth) se
 * considera transitorio y la partida se conserva.
 */
export function esRechazoValidacion(err: unknown): boolean {
  const codigo = codigoDeError(err);
  return /^2[23][0-9A-Z]{3}$/.test(codigo) || codigo === "P0001";
}

// ---------------------------------------------------------------------------
// Normalización (evita rechazos del servidor por datos fuera de rango)
// ---------------------------------------------------------------------------

const DIFICULTADES: readonly Dificultad[] = ["easy", "medium", "hard"];

function entero(valor: unknown, min: number, max: number): number | undefined {
  const n = typeof valor === "number" ? valor : Number(valor);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function texto(valor: unknown, max: number): string {
  return (typeof valor === "string" ? valor : "").trim().slice(0, max);
}

/** Celular: solo dígitos y un '+' inicial; válido si cumple ^\+?[0-9]{7,15}$. */
export function normalizarCelular(valor: unknown): string | undefined {
  if (typeof valor !== "string") return undefined;
  const limpio = valor.replace(/[^0-9+]/g, "");
  const sinMasInternos = limpio.replace(/(?!^)\+/g, "");
  return /^\+?[0-9]{7,15}$/.test(sinMasInternos) ? sinMasInternos : undefined;
}

/** Correo en minúsculas, ≤120 caracteres y con forma usuario@dominio.tld. */
export function normalizarCorreo(valor: unknown): string | undefined {
  if (typeof valor !== "string") return undefined;
  const limpio = valor.trim().toLowerCase();
  if (limpio.length === 0 || limpio.length > 120) return undefined;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(limpio) ? limpio : undefined;
}

/**
 * Deja el contacto listo para el servidor. Si no hay aceptación o no queda
 * ni un celular ni un correo válido, devuelve undefined (se envía la partida
 * sin contacto en lugar de perderla entera por un dato mal digitado).
 */
export function normalizarContacto(
  c: ContactoPayload | undefined,
): ContactoPayload | undefined {
  if (!c || c.acepta_datos !== true) return undefined;
  const celular = normalizarCelular(c.celular);
  const correo = normalizarCorreo(c.correo);
  if (!celular && !correo) return undefined;
  const fecha = new Date(c.acepta_en);
  return {
    ...(celular ? { celular } : {}),
    ...(correo ? { correo } : {}),
    acepta_datos: true,
    acepta_en: Number.isNaN(fecha.getTime())
      ? new Date().toISOString()
      : fecha.toISOString(),
    version_autorizacion: texto(c.version_autorizacion, 40) || "v0-sin-version",
  };
}

/** Ajusta una partida a las restricciones de la tabla `partidas`. */
export function normalizarPartida(p: PartidaPayload): PartidaPayload {
  const fecha = new Date(p.jugado_en);
  // Mayúsculas ANTES de recortar: hay letras que crecen al pasar a mayúscula
  // («ß» → «SS») y el servidor exige 1 a 12 caracteres.
  const nombre =
    (typeof p.nombre === "string" ? p.nombre : "").trim().toUpperCase().slice(0, 12).trim() ||
    "JUGADOR";
  const pico = entero(p.pico, 0, 100);
  const duracion = entero(p.duracion_ms, 0, 60000);
  const contacto = normalizarContacto(p.contacto);
  return {
    id: p.id,
    jugado_en: Number.isNaN(fecha.getTime())
      ? new Date().toISOString()
      : fecha.toISOString(),
    dispositivo: texto(p.dispositivo, 40) || "totem-1",
    nombre,
    dificultad: DIFICULTADES.includes(p.dificultad) ? p.dificultad : "easy",
    nivel: entero(p.nivel, 1, 5) ?? 1,
    nivel_nombre: texto(p.nivel_nombre, 24) || "-",
    puntaje: entero(p.puntaje, 0, 200) ?? 0,
    ...(pico !== undefined ? { pico } : {}),
    ...(duracion !== undefined ? { duracion_ms: duracion } : {}),
    ...(contacto ? { contacto } : {}),
  };
}

// ---------------------------------------------------------------------------
// Cola en almacenamiento
// ---------------------------------------------------------------------------

function esPartidaGuardada(x: unknown): x is PartidaPayload {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    o.id.length > 0 &&
    typeof o.nombre === "string" &&
    typeof o.puntaje === "number"
  );
}

/** Quita duplicados por id. Gana la ÚLTIMA versión, en la posición de la primera. */
export function sinDuplicados(cola: readonly PartidaPayload[]): PartidaPayload[] {
  const porId = new Map<string, PartidaPayload>();
  for (const p of cola) porId.set(p.id, p);
  return [...porId.values()];
}

/** Lee la cola desde el texto guardado. Tolera JSON corrupto y basura. */
export function parsearCola(raw: string | null): PartidaPayload[] {
  if (!raw) return [];
  let datos: unknown;
  try {
    datos = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(datos)) return [];
  return sinDuplicados(datos.filter(esPartidaGuardada)).slice(-MAX_COLA);
}

/** Copia de la partida sin datos de contacto. */
export function sinContacto(p: PartidaPayload): PartidaPayload {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { contacto, ...resto } = p;
  return resto;
}

/**
 * Borra el contacto de las partidas que llevan en la cola más de `ttlMs`
 * (según la fecha de aceptación, o la de juego si no es válida).
 */
export function purgarContactosViejos(
  cola: readonly PartidaPayload[],
  ahoraMs: number,
  ttlMs: number = CONTACTO_TTL_MS,
): PartidaPayload[] {
  return cola.map((p) => {
    if (!p.contacto) return p;
    const t = new Date(p.contacto.acepta_en || p.jugado_en).getTime();
    const ref = Number.isNaN(t) ? new Date(p.jugado_en).getTime() : t;
    return Number.isNaN(ref) || ahoraMs - ref > ttlMs ? sinContacto(p) : p;
  });
}

/**
 * Quita de la cola la copia de una partida que el servidor ya registró:
 * la misma versión, o una versión sin contacto (la enviada la cubre).
 * Si en la cola hay una versión CON contacto distinto, se conserva.
 */
export function quitarEnviada(
  cola: readonly PartidaPayload[],
  enviada: PartidaPayload,
): PartidaPayload[] {
  const json = JSON.stringify(enviada);
  return cola.filter(
    (q) => q.id !== enviada.id || (q.contacto !== undefined && JSON.stringify(q) !== json),
  );
}

/** Retenciones vigentes: id → epoch ms hasta el que no se envía. */
export type Retenidas = Record<string, number>;

export function parsearRetenidas(raw: string | null, ahoraMs: number): Retenidas {
  if (!raw) return {};
  try {
    const datos: unknown = JSON.parse(raw);
    if (!datos || typeof datos !== "object" || Array.isArray(datos)) return {};
    const r: Retenidas = {};
    for (const [id, hasta] of Object.entries(datos as Record<string, unknown>)) {
      if (typeof hasta === "number" && hasta > ahoraMs) r[id] = hasta;
    }
    return r;
  } catch {
    return {};
  }
}

/** Partidas de la cola que ya se pueden enviar (sin retención vigente). */
export function listasParaEnviar(
  cola: readonly PartidaPayload[],
  retenidas: Retenidas,
  ahoraMs: number,
): PartidaPayload[] {
  return cola.filter((p) => !(retenidas[p.id] > ahoraMs));
}

/** Agrega (o reemplaza por id) una partida y aplica el tope. */
export function agregarACola(
  cola: readonly PartidaPayload[],
  p: PartidaPayload,
): PartidaPayload[] {
  return sinDuplicados([...cola, p]).slice(-MAX_COLA);
}

export function leerCola(almacen: AlmacenSimple): PartidaPayload[] {
  try {
    return parsearCola(almacen.getItem(CLAVE_COLA));
  } catch {
    return [];
  }
}

/** Guarda la cola. Devuelve false si el almacenamiento falló (lleno, bloqueado). */
export function guardarCola(
  almacen: AlmacenSimple,
  cola: readonly PartidaPayload[],
): boolean {
  try {
    almacen.setItem(CLAVE_COLA, JSON.stringify(sinDuplicados(cola).slice(-MAX_COLA)));
    return true;
  } catch {
    return false;
  }
}

export function leerRechazadas(almacen: AlmacenSimple): PartidaRechazada[] {
  try {
    const raw = almacen.getItem(CLAVE_RECHAZADAS);
    if (!raw) return [];
    const datos: unknown = JSON.parse(raw);
    if (!Array.isArray(datos)) return [];
    return (datos as PartidaRechazada[])
      .filter((r) => r && typeof r === "object" && esPartidaGuardada(r.partida))
      .map((r) => ({ ...r, partida: sinContacto(r.partida) }));
  } catch {
    return [];
  }
}

export function guardarRechazadas(
  almacen: AlmacenSimple,
  nuevas: readonly PartidaRechazada[],
): void {
  if (nuevas.length === 0) return;
  try {
    const todas = [
      ...leerRechazadas(almacen),
      ...nuevas.map((r) => ({ ...r, partida: sinContacto(r.partida) })),
    ].slice(-MAX_RECHAZADAS);
    almacen.setItem(CLAVE_RECHAZADAS, JSON.stringify(todas));
  } catch {
    // Diagnóstico opcional: si no se puede guardar, no se rompe nada.
  }
}

/**
 * Quita de la cola las partidas ya procesadas. Si mientras se enviaba se
 * reencoló la misma partida con datos distintos, esa versión nueva se conserva.
 */
export function quitarProcesadas(
  cola: readonly PartidaPayload[],
  procesadas: readonly PartidaPayload[],
): PartidaPayload[] {
  const enviadasPorId = new Map(procesadas.map((p) => [p.id, JSON.stringify(p)]));
  return cola.filter((p) => enviadasPorId.get(p.id) !== JSON.stringify(p));
}

// ---------------------------------------------------------------------------
// Procesamiento
// ---------------------------------------------------------------------------

/**
 * Envía la cola en orden, una por una.
 * - Éxito → `enviadas`.
 * - Rechazo por validación (22xxx/23xxx/P0001) → si traía contacto se
 *   reintenta una vez SIN contacto (un dato de contacto inválido no debe
 *   tumbar la partida); si igual falla → `rechazadas` y sigue.
 * - Cualquier otro error (red, timeout…) → se detiene; esa partida y las
 *   siguientes quedan en `restantes` (no se pierde nada).
 */
export async function procesarCola(
  cola: readonly PartidaPayload[],
  enviar: (p: PartidaPayload) => Promise<void>,
): Promise<ResultadoCola> {
  const enviadas: PartidaPayload[] = [];
  const rechazadas: PartidaRechazada[] = [];
  const intentar = async (p: PartidaPayload): Promise<unknown> => {
    try {
      await enviar(p);
      return null;
    } catch (err) {
      return err ?? new Error("error desconocido");
    }
  };
  for (let i = 0; i < cola.length; i++) {
    const p = cola[i];
    let err = await intentar(p);
    if (err === null) {
      enviadas.push(p);
      continue;
    }
    if (esRechazoValidacion(err) && p.contacto) {
      const errContacto = err;
      err = await intentar(sinContacto(p));
      if (err === null) {
        enviadas.push(p);
        rechazadas.push({
          partida: p,
          codigo: codigoDeError(errContacto),
          mensaje: `Contacto descartado: ${mensajeDeError(errContacto)}`,
          en: new Date().toISOString(),
        });
        continue;
      }
    }
    if (esRechazoValidacion(err)) {
      rechazadas.push({
        partida: p,
        codigo: codigoDeError(err),
        mensaje: mensajeDeError(err),
        en: new Date().toISOString(),
      });
      continue;
    }
    return { enviadas, restantes: cola.slice(i), rechazadas };
  }
  return { enviadas, restantes: [], rechazadas };
}
