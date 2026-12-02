/**
 * Cola de salida ("outbox") de partidas hacia Supabase.
 *
 * Si no hay internet cuando termina una partida, se guarda en localStorage
 * ("gritometro:cola-crm") y se reenvía al volver la conexión y cada 30 s.
 * La lógica pura vive en ./cola (probada con node --test).
 */

import {
  type AlmacenSimple,
  CLAVE_COLA,
  CLAVE_RECHAZADAS,
  CLAVE_RETENIDAS,
  agregarACola,
  guardarCola,
  guardarRechazadas,
  leerCola,
  listasParaEnviar,
  normalizarPartida,
  parsearRetenidas,
  procesarCola as procesarColaPura,
  purgarContactosViejos,
  quitarEnviada,
  quitarProcesadas,
  sinContacto,
  type PartidaRechazada,
  type ResultadoCola,
} from "./cola";
import {
  CLAVE_SESION_STAFF,
  TIMEOUT_COLA_MS,
  crmDisponible,
  enviarPartida,
} from "./cliente";
import type { PartidaPayload } from "./types";

const INTERVALO_SINCRONIZACION_MS = 30_000;
/** Retención máxima de una partida mientras el jugador está en /contact. */
export const RETENCION_MAX_MS = 5 * 60_000;

// Respaldo en memoria si localStorage no existe o está bloqueado.
const memoria = new Map<string, string>();
const almacenMemoria: AlmacenSimple = {
  getItem: (k) => memoria.get(k) ?? null,
  setItem: (k, v) => {
    memoria.set(k, v);
  },
};

function almacen(): AlmacenSimple {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Acceso a localStorage bloqueado: se usa memoria.
  }
  return almacenMemoria;
}

/** Guarda en la cola; si localStorage falla (lleno), al menos queda en memoria. */
function escribirCola(cola: readonly PartidaPayload[]): void {
  if (!guardarCola(almacen(), cola)) guardarCola(almacenMemoria, cola);
}

function leerColaActual(): PartidaPayload[] {
  const principal = leerCola(almacen());
  const enMemoria = leerCola(almacenMemoria);
  const cola =
    enMemoria.length === 0 ? principal : enMemoria.reduce(agregarACola, principal);
  // Ningún celular o correo se queda en el tótem más de CONTACTO_TTL_MS.
  return purgarContactosViejos(cola, Date.now());
}

function leerRetenidas() {
  try {
    return parsearRetenidas(almacen().getItem(CLAVE_RETENIDAS), Date.now());
  } catch {
    return {};
  }
}

function escribirRetenidas(r: Record<string, number>): void {
  try {
    almacen().setItem(CLAVE_RETENIDAS, JSON.stringify(r));
  } catch {
    // Sin almacenamiento: la retención es solo una optimización.
  }
}

/**
 * La partida queda en la cola pero NO se envía en segundo plano durante
 * `ms` (el jugador aún puede dejar su contacto en /contact). Si el navegador
 * se cierra, la retención vence sola y la partida se envía sin contacto.
 */
export function retenerPartida(id: string, ms: number = RETENCION_MAX_MS): void {
  escribirRetenidas({ ...leerRetenidas(), [id]: Date.now() + Math.min(ms, RETENCION_MAX_MS) });
}

export function liberarPartida(id: string): void {
  const r = leerRetenidas();
  if (!(id in r)) return;
  delete r[id];
  escribirRetenidas(r);
}

export { procesarColaPura as procesarCola };
export type { ResultadoCola, PartidaRechazada };

export function encolarPartida(p: PartidaPayload): void {
  const n = normalizarPartida(p);
  // Sin CRM configurado no se guardan datos personales en el equipo.
  escribirCola(agregarACola(leerColaActual(), crmDisponible() ? n : sinContacto(n)));
}

/** El servidor ya registró `p`: quita su copia de la cola (ver quitarEnviada). */
export function marcarEnviada(p: PartidaPayload): void {
  const cola = leerColaActual();
  const restante = quitarEnviada(cola, normalizarPartida(p));
  if (restante.length === cola.length) return;
  memoria.delete(CLAVE_COLA);
  escribirCola(restante);
}

export function pendientes(): number {
  return leerColaActual().length;
}

/** Guarda rechazadas para diagnóstico ("gritometro:cola-crm-rechazadas"). */
export function registrarRechazadas(items: readonly PartidaRechazada[]): void {
  guardarRechazadas(almacen(), items);
}

let enCurso: Promise<{ enviadas: number; pendientes: number }> | null = null;

async function sincronizarAhora(): Promise<{ enviadas: number; pendientes: number }> {
  try {
    const todas = leerColaActual();
    // Persiste la purga de contactos vencidos aunque no haya red.
    if (todas.length > 0) escribirCola(todas);
    const cola = listasParaEnviar(todas, leerRetenidas(), Date.now());
    if (!crmDisponible() || cola.length === 0) {
      return { enviadas: 0, pendientes: todas.length };
    }
    const r = await procesarColaPura(cola, async (p) => {
      await enviarPartida(p, TIMEOUT_COLA_MS);
    });
    registrarRechazadas(r.rechazadas);
    const procesadas = [...r.enviadas, ...r.rechazadas.map((x) => x.partida)];
    // Se relee: pudieron entrar partidas nuevas mientras se enviaba.
    const restante = quitarProcesadas(leerColaActual(), procesadas);
    memoria.delete(CLAVE_COLA);
    escribirCola(restante);
    return { enviadas: r.enviadas.length, pendientes: restante.length };
  } catch {
    return { enviadas: 0, pendientes: pendientes() };
  }
}

/**
 * Envía todo lo pendiente (secuencial; se detiene al primer error de red).
 * Si ya hay una sincronización corriendo, devuelve esa misma.
 */
export function sincronizarCola(): Promise<{ enviadas: number; pendientes: number }> {
  if (enCurso) return enCurso;
  // .finally corre siempre en un microtask posterior a la asignación, así
  // que el candado se libera aunque la cola esté vacía (sin awaits).
  const actual = sincronizarAhora().finally(() => {
    if (enCurso === actual) enCurso = null;
  });
  enCurso = actual;
  return actual;
}

/**
 * Cierre del evento: borra del tótem los datos locales del CRM (rechazadas,
 * retenciones y sesión de staff guardada). La cola solo se borra si está
 * vacía, para no perder partidas sin enviar.
 */
export function vaciarDatosLocales(): { ok: boolean; pendientes: number } {
  const n = pendientes();
  if (n > 0) return { ok: false, pendientes: n };
  memoria.clear();
  try {
    const ls = almacen();
    if (ls !== almacenMemoria && typeof window !== "undefined") {
      const s = window.localStorage;
      s.removeItem(CLAVE_COLA);
      s.removeItem(CLAVE_RECHAZADAS);
      s.removeItem(CLAVE_RETENIDAS);
      for (const k of Object.keys(s)) {
        if (k.startsWith(CLAVE_SESION_STAFF)) s.removeItem(k);
      }
    }
  } catch {
    // Almacenamiento bloqueado: no había nada guardado.
  }
  return { ok: true, pendientes: 0 };
}

/**
 * Arranca la sincronización automática: ya mismo, al volver 'online' y cada
 * 30 s. Devuelve la función de limpieza (para el useEffect que la llame).
 */
export function iniciarSincronizacion(): () => void {
  if (typeof window === "undefined") return () => {};
  const correr = () => {
    void sincronizarCola();
  };
  correr();
  window.addEventListener("online", correr);
  const intervalo = window.setInterval(correr, INTERVALO_SINCRONIZACION_MS);
  return () => {
    window.removeEventListener("online", correr);
    window.clearInterval(intervalo);
  };
}
