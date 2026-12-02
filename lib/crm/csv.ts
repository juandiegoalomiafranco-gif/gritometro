/**
 * Exportación de partidas a CSV para Excel en español (Colombia).
 *
 * - BOM UTF-8 al inicio: Excel reconoce las tildes y la ñ.
 * - Separador ";": Excel con configuración regional es-CO usa coma decimal
 *   y espera punto y coma entre columnas.
 * - Saltos de línea CRLF.
 * - Campos con ; comillas o saltos de línea van entre comillas dobles y las
 *   comillas internas se duplican (RFC 4180).
 * - Protección contra inyección de fórmulas: un texto que empieza por
 *   = + - @ (salvo un número negativo simple) se antepone con apóstrofo; así
 *   el celular «+57…» se conserva como texto en Excel.
 *
 * Solo `import type`: este módulo se prueba con node --test (csv.test.ts).
 */

import type { Dificultad, PartidaConContacto } from "./types";

export const CSV_BOM = "﻿";
export const CSV_SEPARADOR = ";";
const FIN_LINEA = "\r\n";

const NOMBRE_DIFICULTAD: Record<Dificultad, string> = {
  easy: "Fácil",
  medium: "Intermedio",
  hard: "Difícil",
};

const ZONA = "America/Bogota";

/** "2026-12-01 14:05:09" en hora de Bogotá (vacío si la fecha no es válida). */
export function fechaHoraBogota(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: Intl.DateTimeFormatPartTypes) =>
    partes.find((p) => p.type === t)?.value ?? "00";
  return `${v("year")}-${v("month")}-${v("day")} ${v("hour")}:${v("minute")}:${v("second")}`;
}

/** Escapa un valor para una celda CSV. */
export function celdaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? String(valor) : "";
  }
  let s = valor;
  // Un negativo simple se deja como número. Todo lo que empiece por '+'
  // (p. ej. un celular +57…) lleva apóstrofo: Excel lo trataría como número
  // o fórmula, perdería el '+' y podría pasarlo a notación científica.
  const esNegativo = /^-[0-9][0-9\s]*$/.test(s);
  if (!esNegativo && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[";\r\n]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

const ENCABEZADOS = [
  "Fecha y hora (Bogotá)",
  "Día",
  "Dispositivo",
  "Nombre",
  "Dificultad",
  "Nivel",
  "Nombre del nivel",
  "Puntaje",
  "Pico",
  "Duración (ms)",
  "Celular",
  "Correo",
  "Autorizó datos",
  "Fecha autorización (Bogotá)",
  "Versión autorización",
  "Id partida",
] as const;

/** Convierte las partidas (con contacto) en un CSV listo para Excel. */
export function partidasACsv(rows: readonly PartidaConContacto[]): string {
  const lineas = [ENCABEZADOS.map(celdaCsv).join(CSV_SEPARADOR)];
  for (const r of rows) {
    const c = r.contacto;
    const celdas: (string | number | null)[] = [
      fechaHoraBogota(r.jugado_en),
      r.dia,
      r.dispositivo,
      r.nombre,
      NOMBRE_DIFICULTAD[r.dificultad] ?? r.dificultad,
      r.nivel,
      r.nivel_nombre,
      r.puntaje,
      r.pico,
      r.duracion_ms,
      c?.celular ?? null,
      c?.correo ?? null,
      c ? "Sí" : "No",
      c ? fechaHoraBogota(c.acepta_en) : null,
      c?.version_autorizacion ?? null,
      r.id,
    ];
    lineas.push(celdas.map(celdaCsv).join(CSV_SEPARADOR));
  }
  return CSV_BOM + lineas.join(FIN_LINEA) + FIN_LINEA;
}
