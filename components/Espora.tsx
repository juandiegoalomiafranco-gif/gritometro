import { ESPORA_DOTS, ESPORA_STREAKS, ESPORA_VIEWBOX } from "@/lib/espora";

interface EsporaProps {
  /** Llenado de 0 a 1: proporción de puntos encendidos (1 = espora llena). */
  fill?: number;
  /** Color de la espora (por defecto, el color del texto). */
  color?: string;
  /** Opacidad de los puntos apagados, para que se vea lo que falta por llenar. */
  ghostOpacity?: number;
  className?: string;
}

/**
 * Espora de Noraver (rocío del logo) como medidor: los puntos se encienden de
 * izquierda a derecha según `fill`. Fácil ≈ 1/3, intermedio ≈ 2/3, difícil = llena.
 */
export function Espora({
  fill = 1,
  color = "currentColor",
  ghostOpacity = 0.22,
  className = "",
}: EsporaProps) {
  const lit = Math.round(Math.min(1, Math.max(0, fill)) * ESPORA_DOTS.length);
  return (
    <svg
      viewBox={ESPORA_VIEWBOX}
      aria-hidden
      className={className}
      fill={color}
    >
      <path
        d={ESPORA_STREAKS.d}
        transform={`translate(${ESPORA_STREAKS.x},${ESPORA_STREAKS.y})`}
      />
      {ESPORA_DOTS.map((dot, i) => (
        <path
          key={i}
          d={dot.d}
          transform={`translate(${dot.x},${dot.y})`}
          opacity={i < lit ? 1 : ghostOpacity}
        />
      ))}
    </svg>
  );
}
