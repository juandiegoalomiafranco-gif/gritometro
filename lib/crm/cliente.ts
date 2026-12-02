/**
 * Clientes Supabase del CRM (singletons perezosos) y llamada a `registrar_partida`.
 *
 * Usa la llave PUBLICABLE: es pública por diseño. La seguridad está en RLS y
 * en las funciones de la base (anon no lee tablas; solo llama RPC).
 * Si faltan (o están mal escritas) las variables de entorno, los clientes son
 * null y todo el CRM se apaga sin romper el juego.
 *
 * Hay DOS clientes:
 * - Juego (`clienteJuego`): registrar_partida y top_del_dia. Nunca guarda ni
 *   refresca sesión, así que una sesión de staff vencida no puede demorar el
 *   registro de una partida (supabase-js espera el refresh antes de cada rpc).
 * - Staff (`clienteStaff`): login, resumen y tabla. En el tótem la sesión vive
 *   solo en memoria (`usarSesionEfimera`) y se cierra al salir del panel.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { ErrorCrm } from "./cola";
import type { PartidaPayload } from "./types";

// Acceso literal: Next solo reemplaza `process.env.NEXT_PUBLIC_*` escrito así.
const URL_SUPABASE = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const LLAVE_PUBLICABLE = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "").trim();
const DISPOSITIVO = process.env.NEXT_PUBLIC_DISPOSITIVO ?? "";

/** Timeout de la RPC al terminar una partida (el tótem no debe quedarse esperando). */
export const TIMEOUT_REGISTRO_MS = 4000;
/** Timeout por partida al sincronizar la cola en segundo plano. */
export const TIMEOUT_COLA_MS = 8000;

/** Clave de la sesión de staff persistida (solo /crm en celular o computador). */
export const CLAVE_SESION_STAFF = "gritometro-crm-auth";

let juego: SupabaseClient | null = null;
let staff: SupabaseClient | null = null;
let fallo = false;

export function crmDisponible(): boolean {
  return (
    !fallo &&
    /^https:\/\/[^\s/]+/.test(URL_SUPABASE) &&
    LLAVE_PUBLICABLE.length > 0
  );
}

function crear(opciones: Parameters<typeof createClient>[2]): SupabaseClient | null {
  if (!crmDisponible()) return null;
  try {
    return createClient(URL_SUPABASE, LLAVE_PUBLICABLE, opciones);
  } catch {
    // URL inválida u otro error de configuración: el CRM queda apagado.
    fallo = true;
    return null;
  }
}

/** Cliente sin sesión para el juego (rol anon). */
export function clienteJuego(): SupabaseClient | null {
  if (!juego) {
    juego = crear({
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: "gritometro-juego",
      },
    });
  }
  return juego;
}

/* --- Sesión de staff: persistida (/crm) o en memoria (tótem) ---------- */

let efimera = false;
const memoria = new Map<string, string>();

function localStorageSeguro(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Forma del almacenamiento de sesión que acepta supabase-js (auth.storage). */
interface AlmacenSesion {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
  removeItem(clave: string): void;
}

const almacenSesion: AlmacenSesion = {
  getItem: (k) => (efimera ? memoria.get(k) ?? null : localStorageSeguro()?.getItem(k) ?? null),
  setItem: (k, v) => {
    if (efimera) {
      memoria.set(k, v);
      return;
    }
    try {
      localStorageSeguro()?.setItem(k, v);
    } catch {
      memoria.set(k, v);
    }
  },
  removeItem: (k) => {
    memoria.delete(k);
    try {
      localStorageSeguro()?.removeItem(k);
    } catch {
      // Nada más que hacer.
    }
  },
};

/**
 * Tótem: la sesión de staff vive solo en memoria y se borra cualquier sesión
 * que hubiera quedado guardada en este navegador. Llamar antes de usar el CRM.
 */
export function usarSesionEfimera(): void {
  efimera = true;
  try {
    const ls = localStorageSeguro();
    if (ls) {
      for (const k of Object.keys(ls)) {
        if (k.startsWith(CLAVE_SESION_STAFF)) ls.removeItem(k);
      }
    }
  } catch {
    // localStorage bloqueado: no había nada guardado.
  }
}

/** Cliente con sesión de Supabase Auth para el panel de staff y /crm. */
export function clienteStaff(): SupabaseClient | null {
  if (!staff) {
    staff = crear({
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        storageKey: CLAVE_SESION_STAFF,
        storage: almacenSesion,
      },
    });
  }
  return staff;
}

export function dispositivo(): string {
  return DISPOSITIVO.trim() || "totem-1";
}

/**
 * Ejecuta `fn` con una señal que se aborta a los `ms` milisegundos y, además,
 * corta la espera con un temporizador: el tiempo máximo se cumple aunque
 * supabase-js esté esperando algo que no respeta la señal.
 * El corte es un ErrorCrm con code "" (transitorio).
 */
export async function conTimeout<T>(
  ms: number,
  fn: (senal: AbortSignal) => PromiseLike<T>,
): Promise<T> {
  const control = new AbortController();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const corte = new Promise<never>((_, reject) => {
    reloj = setTimeout(() => {
      control.abort();
      reject(new ErrorCrm(`Tiempo de espera agotado (${ms} ms)`, ""));
    }, ms);
  });
  try {
    return await Promise.race([Promise.resolve(fn(control.signal)), corte]);
  } finally {
    clearTimeout(reloj);
  }
}

interface RespuestaRegistro {
  id?: string;
  dia?: string;
  posicion?: number | null;
}

/**
 * Llama a la RPC `registrar_partida`. Lanza ErrorCrm (con el código de
 * Postgres cuando lo hay) si falla. La partida debe venir normalizada.
 * `enviado_en` se calcula en cada intento (no se guarda en la cola): con él
 * el servidor corrige el reloj desfasado del tótem.
 */
export async function enviarPartida(
  p: PartidaPayload,
  ms: number = TIMEOUT_REGISTRO_MS,
): Promise<{ posicion: number | null }> {
  const sb = clienteJuego();
  if (!sb) throw new ErrorCrm("CRM no configurado", "");
  const { data, error } = await conTimeout(ms, (senal) =>
    sb
      .rpc("registrar_partida", { p: { ...p, enviado_en: new Date().toISOString() } })
      .abortSignal(senal),
  );
  if (error) throw new ErrorCrm(error.message, error.code ?? "");
  const r = (data ?? {}) as RespuestaRegistro;
  const pos = Number(r.posicion);
  return { posicion: Number.isFinite(pos) && pos > 0 ? pos : null };
}
