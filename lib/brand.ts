export const BRAND = {
  name: "Noraver Garganta",
  maker: "Tecnoquímicas",
  tagline: "Grita todo lo que quieras",
  claim: "Grita todo lo que quieras, Noraver protege tu garganta.",
  /** Paleta oficial Noraver Garganta (espejo de los tokens de app/globals.css). */
  colors: {
    teal: "#0099A2", // Fondo oscuro oficial
    onda: "#1FA4A8", // Ondas del fondo oscuro
    claro: "#DEDDDC", // Fondo claro (gris Noraver)
    white: "#FFFFFF",
    garganta: "#009BA8", // Aqua "GARGANTA" tomado del logo oficial
    tq: "#00188A", // Azul del sello tQ oficial
  },
  fonts: {
    display: "var(--font-display)", // Tondu (títulos, botones, puntajes)
    body: "var(--font-body)", // Neo Sans (texto corrido)
    legal: "var(--font-legal)", // Myriad Pro (claim y leyendas legales)
  },
} as const;

export type BrandColor = keyof typeof BRAND.colors;

/* ------------------------------------------------------------------ *
 * Opciones de diseño aprobadas en los mockups (docs/mockups/index.html)
 * ------------------------------------------------------------------ */

/** Superficies claras posibles para tarjetas/botones claros. */
export const SUPERFICIES = {
  blanco: { fondo: "#FFFFFF", texto: "#0099A2" },
  gris: { fondo: "#DEDDDC", texto: "#0099A2" },
  verde: { fondo: "#1FA4A8", texto: "#FFFFFF" },
} as const;

export type Superficie = keyof typeof SUPERFICIES;

/**
 * Superficie/tarjeta clara elegida: ÚNICO lugar para cambiarla
 * ("blanco" | "gris" | "verde"). Fija `data-superficie` en <body> y las
 * variables CSS --superficie / --superficie-texto (ver app/layout.tsx).
 */
export const SUPERFICIE: Superficie = "blanco";

/** Palabra destacada aprobada: "A · Bloque blanco" (clase en <body>). */
export const CLASE_ENFASIS = "em-bloque";

/** Orden de tarjetas aprobado: Blanco · Verde · Blanco (claro, oscuro, claro). */
export const ORDEN_TARJETAS = ["oscuro", "claro", "oscuro"] as const;

/** Indicador de dificultad aprobado: barras 1·2·3. */
export const INDICADOR_DIFICULTAD = "bars" as const;

/** Variables CSS de la superficie elegida, para el `style` de <body>. */
export function superficieVars(
  sup: Superficie = SUPERFICIE,
): Record<"--superficie" | "--superficie-texto" | "--card-claro", string> {
  const s = SUPERFICIES[sup];
  return {
    "--superficie": s.fondo,
    "--superficie-texto": s.texto,
    "--card-claro": s.fondo,
  };
}
