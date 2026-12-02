/**
 * API del CRM del Gritómetro (Supabase). Punto de entrada para las pantallas.
 *
 * - Juego (anon): registrarPartida, topDelDia.
 * - Panel de staff (Supabase Auth + tabla staff): iniciarSesion, cerrarSesion,
 *   sesionStaff, resumenDia, listarPartidas, partidasACsv.
 *
 * Si faltan NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
 * nada se rompe: crmDisponible() es false, topDelDia devuelve null, las
 * partidas quedan en la cola local y el login responde ok:false.
 * resumenDia y listarPartidas LANZAN Error con mensaje en español cuando
 * fallan (el panel debe envolverlas en try/catch).
 */

import {
  ErrorCrm,
  codigoDeError,
  esRechazoValidacion,
  mensajeDeError,
  normalizarPartida,
  sinContacto,
} from "./cola";
import {
  TIMEOUT_REGISTRO_MS,
  conTimeout,
  crmDisponible,
  dispositivo,
  enviarPartida,
  clienteJuego,
  clienteStaff,
} from "./cliente";
import {
  encolarPartida,
  liberarPartida,
  marcarEnviada,
  registrarRechazadas,
  retenerPartida,
  sincronizarCola,
} from "./outbox";
import type {
  Dificultad,
  PartidaConContacto,
  PartidaPayload,
  Resumen,
  TopRow,
} from "./types";

export { crmDisponible, dispositivo };
export { usarSesionEfimera } from "./cliente";
export { partidasACsv } from "./csv";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** UUID v4. randomUUID exige contexto seguro (https/localhost); si el tótem
 * corre por http en una IP, se arma con getRandomValues. */
export function nuevoIdPartida(): string {
  const c: Crypto | undefined = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") {
    try {
      return c.randomUUID();
    } catch {
      // Contexto no seguro: se sigue con getRandomValues.
    }
  }
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(b);
  } else {
    for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  }
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const DIFICULTADES: readonly Dificultad[] = ["easy", "medium", "hard"];

function comoDificultad(v: unknown): Dificultad {
  return DIFICULTADES.includes(v as Dificultad) ? (v as Dificultad) : "easy";
}

function num(v: unknown, porDefecto = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : porDefecto;
}

function numONull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : v === null || v === undefined ? "" : String(v);
}

function strONull(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/** Mensaje en español para errores del panel. */
function errorPanel(err: unknown): Error {
  const codigo = codigoDeError(err);
  if (codigo === "42501" || codigo === "PGRST301") {
    return new ErrorCrm("Tu cuenta no tiene acceso al panel. Inicia sesión de nuevo.", codigo);
  }
  if (codigo === "") {
    return new ErrorCrm("No hay conexión con el servidor. Revisa el internet e intenta de nuevo.", codigo);
  }
  return new ErrorCrm(`Error del servidor: ${mensajeDeError(err)}`, codigo);
}

// ---------------------------------------------------------------------------
// Juego
// ---------------------------------------------------------------------------

/**
 * Registra una partida. Intenta la RPC (timeout ~4 s); si no hay red o
 * falla de forma transitoria, la deja en la cola local para reenviarla.
 * Nunca lanza.
 *
 * @returns posicion en el ranking del día (si respondió el servidor) y
 *          enCola = true si quedó pendiente de envío.
 */
export async function registrarPartida(
  p: PartidaPayload,
): Promise<{ posicion: number | null; enCola: boolean }> {
  const partida = normalizarPartida(p);
  if (!crmDisponible()) {
    // Desde aquí la partida ya puede salir en segundo plano.
    liberarPartida(partida.id);
    // Se guarda igual (sin contacto): si luego se configura el CRM, se envía.
    encolarPartida(partida);
    return { posicion: null, enCola: true };
  }
  // Mientras este envío está en vuelo, el sincronizador de la cola no manda
  // la misma partida otra vez (salía duplicada si el intervalo de 30 s caía
  // justo aquí). Al terminar se libera: si falló, la cola la reintenta.
  retenerPartida(partida.id, RETENCION_ENVIO_MS);
  try {
    return await enviarConReintento(partida);
  } finally {
    liberarPartida(partida.id);
  }
}

/** Dos envíos seguidos como máximo (con y sin contacto) más margen. */
const RETENCION_ENVIO_MS = TIMEOUT_REGISTRO_MS * 2 + 2000;

async function enviarConReintento(
  partida: PartidaPayload,
): Promise<{ posicion: number | null; enCola: boolean }> {
  const exito = (posicion: number | null) => {
    marcarEnviada(partida);
    // Hay red: aprovecha para vaciar lo que estuviera pendiente.
    void sincronizarCola();
    return { posicion, enCola: false };
  };
  const rechazo = (err: unknown, mensaje = mensajeDeError(err)) => {
    registrarRechazadas([
      { partida, codigo: codigoDeError(err), mensaje, en: new Date().toISOString() },
    ]);
  };
  try {
    const { posicion } = await enviarPartida(partida, TIMEOUT_REGISTRO_MS);
    return exito(posicion);
  } catch (err) {
    if (esRechazoValidacion(err)) {
      // Un contacto inválido no debe tumbar la partida: se reintenta sin él.
      if (partida.contacto) {
        try {
          const { posicion } = await enviarPartida(sinContacto(partida), TIMEOUT_REGISTRO_MS);
          rechazo(err, `Contacto descartado: ${mensajeDeError(err)}`);
          return exito(posicion);
        } catch (err2) {
          if (!esRechazoValidacion(err2)) {
            encolarPartida(partida);
            return { posicion: null, enCola: true };
          }
        }
      }
      rechazo(err);
      marcarEnviada(partida);
      return { posicion: null, enCola: false };
    }
    encolarPartida(partida);
    return { posicion: null, enCola: true };
  }
}

type ResultadoRegistro = Awaited<ReturnType<typeof registrarPartida>>;

/** Registros lanzados sin esperar (por id de partida). */
const registrosEnCurso = new Map<string, Promise<ResultadoRegistro>>();

/**
 * Registra la partida sin bloquear la pantalla: /contact navega de inmediato
 * y el ranking espera este mismo envío (registroEnCurso) antes de pedir el
 * top a la nube, para que la partida recién jugada ya aparezca.
 * La promesa nunca lanza (registrarPartida encola si falla).
 */
export function registrarEnSegundoPlano(p: PartidaPayload): Promise<ResultadoRegistro> {
  const envio = registrarPartida(p).catch(
    (): ResultadoRegistro => ({ posicion: null, enCola: true }),
  );
  registrosEnCurso.set(p.id, envio);
  // Se olvida al rato: solo importa mientras el jugador ve el ranking.
  void envio.then(() => {
    setTimeout(() => {
      if (registrosEnCurso.get(p.id) === envio) registrosEnCurso.delete(p.id);
    }, 60_000);
  });
  return envio;
}

/** El envío en segundo plano de esa partida, si hay uno reciente. */
export function registroEnCurso(id: string | null): Promise<ResultadoRegistro> | null {
  return id ? registrosEnCurso.get(id) ?? null : null;
}

/**
 * Top del día (hora Bogotá) desde el servidor. null si no hay conexión/CRM.
 *
 * El servidor NO devuelve los ids reales de las partidas (con un id se podía
 * pegar un contacto falso a la partida de otra persona): devuelve una
 * referencia opaca y `es_mia` para la partida `miId`. Aquí, la fila propia
 * recibe `id = miId` (para resaltarla) y las demás `id = "ref:<ref>"`.
 */
export async function topDelDia(
  dificultad?: Dificultad,
  limite = 10,
  miId?: string | null,
): Promise<TopRow[] | null> {
  const sb = clienteJuego();
  if (!sb) return null;
  const mio = miId && /^[0-9a-f-]{36}$/i.test(miId) ? miId : null;
  try {
    const { data, error } = await conTimeout(TIMEOUT_REGISTRO_MS, (senal) =>
      sb
        .rpc("top_del_dia", {
          p_dificultad: dificultad ?? null,
          p_limite: limite,
          p_mi_id: mio,
        })
        .abortSignal(senal),
    );
    if (error || !Array.isArray(data)) return null;
    return (data as unknown[]).map((fila) => {
      const r = obj(fila);
      return {
        id: r.es_mia === true && mio ? mio : `ref:${str(r.ref)}`,
        nombre: str(r.nombre),
        puntaje: num(r.puntaje),
        nivel: num(r.nivel, 1),
        nivel_nombre: str(r.nivel_nombre),
        dificultad: comoDificultad(r.dificultad),
        jugado_en: str(r.jugado_en),
      };
    });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

/**
 * ¿El usuario de la sesión está en public.staff?
 * true/false si el servidor respondió; null si no se pudo verificar (sin red,
 * timeout o error de servidor). Distinguirlo evita decir «no autorizado»
 * cuando en realidad se cayó la conexión. La protección real está en RLS.
 */
async function esStaffActual(): Promise<boolean | null> {
  const sb = clienteStaff();
  if (!sb) return null;
  try {
    const { data, error } = await conTimeout(8000, (senal) =>
      sb.rpc("es_staff").abortSignal(senal),
    );
    if (error) return null;
    return data === true;
  } catch {
    return null;
  }
}

export async function iniciarSesion(
  email: string,
  password: string,
): Promise<{ ok: boolean; error?: string }> {
  const sb = clienteStaff();
  if (!sb) {
    return { ok: false, error: "El CRM no está configurado en este equipo." };
  }
  const correo = email.trim().toLowerCase();
  if (!correo || !password) {
    return { ok: false, error: "Escribe el correo y la contraseña." };
  }
  try {
    const { error } = await sb.auth.signInWithPassword({ email: correo, password });
    if (error) {
      const m = error.message.toLowerCase();
      if (m.includes("invalid login credentials")) {
        return { ok: false, error: "Correo o contraseña incorrectos." };
      }
      if (m.includes("email not confirmed")) {
        return { ok: false, error: "Ese correo aún no está confirmado." };
      }
      if (m.includes("fetch") || m.includes("network")) {
        return { ok: false, error: "No hay conexión con el servidor." };
      }
      return { ok: false, error: "No se pudo iniciar sesión. Intenta de nuevo." };
    }
  } catch {
    return { ok: false, error: "No hay conexión con el servidor." };
  }
  const staff = await esStaffActual();
  if (staff === null) {
    await cerrarSesion();
    return {
      ok: false,
      error: "No se pudo verificar el acceso. Revisa la conexión e intenta de nuevo.",
    };
  }
  if (!staff) {
    await cerrarSesion();
    return { ok: false, error: "Esta cuenta no tiene acceso al panel." };
  }
  return { ok: true };
}

export async function cerrarSesion(): Promise<void> {
  const sb = clienteStaff();
  if (!sb) return;
  try {
    await sb.auth.signOut();
  } catch {
    // Sin red: igual se limpia la sesión local.
    try {
      await sb.auth.signOut({ scope: "local" });
    } catch {
      // Nada más que hacer.
    }
  }
}

/** Sesión actual del panel. null si no hay sesión (o no hay CRM). */
export async function sesionStaff(): Promise<{ email: string; esStaff: boolean } | null> {
  const sb = clienteStaff();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    const email = data.session?.user.email;
    if (!email) return null;
    // Si no se pudo verificar (sin red) no se cierra la sesión guardada:
    // el tablero mostrará el error de conexión y RLS sigue protegiendo los datos.
    return { email, esStaff: (await esStaffActual()) !== false };
  } catch {
    return null;
  }
}

/** Resumen del día (YYYY-MM-DD, hora Bogotá; por defecto hoy). Lanza si falla. */
export async function resumenDia(dia?: string): Promise<Resumen> {
  const sb = clienteStaff();
  if (!sb) throw new ErrorCrm("El CRM no está configurado en este equipo.");
  let data: unknown;
  try {
    const r = await conTimeout(15000, (senal) =>
      sb.rpc("resumen_dia", { p_dia: dia ?? null }).abortSignal(senal),
    );
    if (r.error) throw r.error;
    data = r.data;
  } catch (err) {
    throw errorPanel(err);
  }
  const r = obj(data);
  const rec = r.record ? obj(r.record) : null;
  const porDif = obj(r.por_dificultad);
  const por_dificultad: Resumen["por_dificultad"] = {};
  for (const d of DIFICULTADES) {
    if (porDif[d]) {
      const x = obj(porDif[d]);
      por_dificultad[d] = {
        partidas: num(x.partidas),
        promedio: num(x.promedio),
        maximo: num(x.maximo),
      };
    }
  }
  const por_nivel: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(r.por_nivel))) por_nivel[k] = num(v);
  return {
    dia: str(r.dia) || (dia ?? ""),
    partidas: num(r.partidas),
    jugadores: num(r.jugadores),
    contactos: num(r.contactos),
    promedio: num(r.promedio),
    record: rec
      ? {
          nombre: str(rec.nombre),
          puntaje: num(rec.puntaje),
          nivel_nombre: str(rec.nivel_nombre),
          dificultad: comoDificultad(rec.dificultad),
        }
      : null,
    primera: strONull(r.primera),
    ultima: strONull(r.ultima),
    por_dificultad,
    por_nivel,
    por_nivel_dificultad: (Array.isArray(r.por_nivel_dificultad) ? r.por_nivel_dificultad : []).map(
      (h) => {
        const x = obj(h);
        return {
          dificultad: comoDificultad(x.dificultad),
          nivel: num(x.nivel, 1),
          nivel_nombre: str(x.nivel_nombre),
          partidas: num(x.partidas),
        };
      },
    ),
    por_hora: (Array.isArray(r.por_hora) ? r.por_hora : []).map((h) => {
      const x = obj(h);
      return { hora: num(x.hora), partidas: num(x.partidas) };
    }),
    dias: (Array.isArray(r.dias) ? r.dias : []).map((h) => {
      const x = obj(h);
      return { dia: str(x.dia), partidas: num(x.partidas) };
    }),
  };
}

/** Borra una partida (y su contacto, en cascada). Solo staff; lanza si falla. */
export async function borrarPartida(id: string): Promise<void> {
  const sb = clienteStaff();
  if (!sb) throw new ErrorCrm("El CRM no está configurado en este equipo.");
  try {
    const { error, count } = await conTimeout(15000, (senal) =>
      sb.from("partidas").delete({ count: "exact" }).eq("id", id).abortSignal(senal),
    );
    if (error) throw error;
    if (count === 0) throw new ErrorCrm("No se pudo borrar: la partida ya no existe o no tienes permiso.", "P0002");
  } catch (err) {
    throw errorPanel(err);
  }
}

const PAGINA = 1000;

function mapearPartida(fila: unknown): PartidaConContacto {
  const r = obj(fila);
  // La relación 1:1 puede llegar como objeto o como arreglo.
  const crudo = Array.isArray(r.contactos) ? r.contactos[0] : r.contactos;
  const c = crudo ? obj(crudo) : null;
  return {
    id: str(r.id),
    jugado_en: str(r.jugado_en),
    dia: str(r.dia),
    dispositivo: str(r.dispositivo),
    nombre: str(r.nombre),
    dificultad: comoDificultad(r.dificultad),
    nivel: num(r.nivel, 1),
    nivel_nombre: str(r.nivel_nombre),
    puntaje: num(r.puntaje),
    pico: numONull(r.pico),
    duracion_ms: numONull(r.duracion_ms),
    contacto: c
      ? {
          celular: strONull(c.celular),
          correo: strONull(c.correo),
          acepta_en: str(c.acepta_en),
          version_autorizacion: str(c.version_autorizacion),
        }
      : null,
  };
}

/** Todas las partidas del día con su contacto (solo staff). Lanza si falla. */
export async function listarPartidas(dia: string): Promise<PartidaConContacto[]> {
  const sb = clienteStaff();
  if (!sb) return [];
  const filas: PartidaConContacto[] = [];
  try {
    for (let desde = 0; ; desde += PAGINA) {
      const { data, error } = await conTimeout(15000, (senal) =>
        sb
          .from("partidas")
          .select("*, contactos(*)")
          .eq("dia", dia)
          .order("puntaje", { ascending: false })
          .order("jugado_en", { ascending: true })
          .order("id", { ascending: true })
          .range(desde, desde + PAGINA - 1)
          .abortSignal(senal),
      );
      if (error) throw error;
      const lote = Array.isArray(data) ? (data as unknown[]) : [];
      filas.push(...lote.map(mapearPartida));
      if (lote.length < PAGINA) break;
    }
  } catch (err) {
    throw errorPanel(err);
  }
  return filas;
}
