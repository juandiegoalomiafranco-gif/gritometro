import type { VarianteMockup } from "./variantes";
export interface FilaTabla {
  n: string;
  s: number;
  lv: string;
  d: string;
  k: number;
  me?: boolean;
  /** Puesto real (si no es el índice + 1). */
  pos?: number;
}
export function crearTablaLimpia(cfg: {
  DATA: FilaTabla[];
  TAB: number;
  SUB: string;
}): VarianteMockup;
