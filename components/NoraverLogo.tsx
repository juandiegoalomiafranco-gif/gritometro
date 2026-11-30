/* eslint-disable @next/next/no-img-element -- export estático: SVG servidos tal cual desde /public */

interface NoraverLogoProps {
  /** sm: barra de marca · md: preloader/resultado · lg: idle/claim · xl: reserva */
  size?: "sm" | "md" | "lg" | "xl";
  /** Muestra el sello tQ de Tecnoquímicas junto al logo. */
  withSeal?: boolean;
  className?: string;
}

/*
 * Arte oficial entregado por la marca (public/brand/). Sobre el fondo oscuro
 * oficial (teal #0099A2 con ondas) se usa la versión blanca; la versión a
 * color tiene el wordmark en negro (#1D1D1B) y solo sirve sobre el fondo
 * claro (gris #DEDDDC).
 * Proporciones: Noraver Garganta 2398×952 (≈2.52:1) · tQ 1200×1081.56.
 */
const LOGO_SRC = "/brand/noraver-garganta-blanco.svg";
const TQ_SRC = "/brand/tq-blanco.svg";

const SIZES = {
  sm: { logo: "w-36", seal: "h-7" },
  md: { logo: "w-64", seal: "h-12" },
  lg: { logo: "w-[22rem]", seal: "h-16" },
  xl: { logo: "w-[28rem]", seal: "h-20" },
} as const;

/** Sello tQ oficial de Tecnoquímicas (versión blanca). */
export function TqMark({ className = "h-7" }: { className?: string }) {
  return (
    <img
      src={TQ_SRC}
      alt="Tecnoquímicas"
      width={1200}
      height={1082}
      draggable={false}
      className={`w-auto select-none ${className}`}
    />
  );
}

/** Logo oficial Noraver® Garganta, con el sello tQ opcional. */
export function NoraverLogo({
  size = "md",
  withSeal = false,
  className = "",
}: NoraverLogoProps) {
  const s = SIZES[size];
  return (
    <div className={`flex items-center gap-5 ${className}`}>
      {withSeal && <TqMark className={s.seal} />}
      <img
        src={LOGO_SRC}
        alt="Noraver Garganta"
        width={2398}
        height={952}
        draggable={false}
        className={`h-auto max-w-full select-none ${s.logo}`}
      />
    </div>
  );
}
