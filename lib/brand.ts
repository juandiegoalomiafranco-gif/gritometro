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
    ink: "#1D1D1B", // Negro del wordmark Noraver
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
