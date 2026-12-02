import type { Dificultad } from "@/lib/crm/types";

/** Zona horaria de los datos: el tótem y la base cuentan el día en Bogotá. */
export const ZONA = "America/Bogota";

export const DIFICULTADES: Dificultad[] = ["easy", "medium", "hard"];

export const DIFICULTAD_LABEL: Record<Dificultad, string> = {
  easy: "Fácil",
  medium: "Intermedio",
  hard: "Difícil",
};

const numero = new Intl.NumberFormat("es-CO");

export function fmtNumero(n: number): string {
  return numero.format(Math.round(n));
}

/** Porcentaje entero: 0,333 → «33 %». */
export function fmtPorcentaje(parte: number, total: number): string {
  if (total <= 0) return "0 %";
  return `${Math.round((parte / total) * 100)} %`;
}

/** Fecha de hoy en Bogotá como AAAA-MM-DD (igual que `dia` en la base). */
export function hoyBogota(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** Resta días a una fecha AAAA-MM-DD sin depender de la zona del equipo. */
export function restarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

const horaFmt = new Intl.DateTimeFormat("es-CO", {
  timeZone: ZONA,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** Hora local de Bogotá (HH:MM) de un timestamp ISO. */
export function fmtHora(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return horaFmt.format(d);
}

const fechaCorta = new Intl.DateTimeFormat("es-CO", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const fechaLarga = new Intl.DateTimeFormat("es-CO", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

function aFecha(dia: string): Date {
  return new Date(`${dia}T12:00:00Z`);
}

/** «Hoy», «Ayer» o «lun, 24 nov». */
export function fmtDiaCorto(dia: string): string {
  const hoy = hoyBogota();
  if (dia === hoy) return "Hoy";
  if (dia === restarDias(hoy, 1)) return "Ayer";
  return fechaCorta.format(aFecha(dia)).replace(/\./g, "");
}

/** «lunes, 1 de diciembre de 2026». */
export function fmtDiaLargo(dia: string): string {
  return fechaLarga.format(aFecha(dia));
}

/** Hora del reloj del equipo para «Actualizado a las …». */
export function fmtHoraLocal(d: Date): string {
  return new Intl.DateTimeFormat("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
}

/** ¿El error viene de un usuario sin permiso de staff (42501)? */
export function esNoAutorizado(e: unknown): boolean {
  if (typeof e === "object" && e !== null) {
    const { code, codigo } = e as { code?: unknown; codigo?: unknown };
    if (code === "42501" || codigo === "42501" || codigo === "PGRST301") return true;
  }
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /42501|no autorizado|no tiene acceso|not authorized|permission denied/i.test(msg);
}

/** ¿El error parece de red (sin internet, timeout)? */
export function esErrorDeRed(e: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  const msg = e instanceof Error ? e.message : String(e ?? "");
  return /fetch|network|red|conexi[oó]n|timeout|tiempo|offline/i.test(msg);
}

/** Traduce el error de inicio de sesión a un mensaje claro en español. */
export function mensajeLogin(error?: string): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Sin conexión a internet. Revisa el wifi e intenta de nuevo.";
  }
  const e = (error ?? "").toLowerCase();
  if (!e) return "No se pudo iniciar sesión. Intenta de nuevo.";
  if (/invalid login|invalid credentials|credenciales|incorrect/.test(e)) {
    return "Correo o contraseña incorrectos.";
  }
  if (/not confirmed|no confirmado/.test(e)) {
    return "Ese correo aún no está confirmado. Revisa tu bandeja de entrada.";
  }
  if (/fetch|network|conexi|timeout|tiempo/.test(e)) {
    return "Sin conexión con el servidor. Revisa el internet e intenta de nuevo.";
  }
  if (/rate|too many|demasiad/.test(e)) {
    return "Demasiados intentos. Espera un minuto e intenta de nuevo.";
  }
  if (/configur|variables/.test(e)) {
    return "El CRM no está configurado en este equipo.";
  }
  // El módulo lib/crm ya puede devolver el mensaje en español.
  return error ?? "No se pudo iniciar sesión.";
}

export const NO_AUTORIZADO = "Tu usuario no está autorizado, pide acceso.";

/** Mensaje para el login cuando la base rechaza la sesión del tablero. */
export function motivoSesionInvalida(e: unknown): string {
  const codigo =
    typeof e === "object" && e !== null ? (e as { codigo?: unknown }).codigo : undefined;
  return codigo === "PGRST301"
    ? "Tu sesión expiró. Inicia sesión de nuevo."
    : NO_AUTORIZADO;
}
