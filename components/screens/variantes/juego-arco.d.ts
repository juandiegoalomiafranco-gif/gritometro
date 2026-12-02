import type { VarianteMockup } from "./variantes";
export interface EstadoArco {
  phase: "count" | "game" | "end";
  /** Segundos de grito transcurridos. */
  g: number;
  /** Volumen actual en escala 0–100 (curva de la dificultad aplicada). */
  vol: number;
  /** Pico en escala 0–100. */
  peak: number;
  /** Puntos = pico × multiplicador. */
  pts: number;
  /** Índice del nivel alcanzado. */
  lvl: number;
  /** Segundos que faltan. */
  left: number;
}
export interface HooksArco {
  reset(): void;
  count(n: number): void;
  go(st: EstadoArco): void;
  level(i: number, st: EstadoArco): void;
  end(st: EstadoArco): void;
  frame(st: EstadoArco, dt: number): void;
}
export function crearArcoPotencia(cfg: {
  LV: [string, number][];
  MULT: number;
  T_GAME: number;
  CHIP: string;
}): { variante: VarianteMockup; hooks: () => HooksArco | null };
