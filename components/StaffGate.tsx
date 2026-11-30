"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";

/** Toques necesarios para abrir el panel de staff. */
const TAPS_NEEDED = 5;
/** Ventana de tiempo en la que deben caer todos los toques. */
const TAPS_WINDOW_MS = 3000;

/**
 * Zona invisible de 140x140 px en la esquina superior derecha.
 * 5 toques en menos de 3 s llevan al panel de staff (/staff).
 *
 * Es secreta: no tiene feedback visual y está oculta para lectores de
 * pantalla. Va en z-[60] para quedar por encima del BrandFrame (z-50,
 * pointer-events-none). Cada toque detiene la propagación para no
 * disparar el «Tocar para comenzar» de la pantalla de inicio.
 */
export function StaffGate() {
  const router = useRouter();
  const taps = useRef<number[]>([]);

  const onTap = (e: React.PointerEvent<HTMLDivElement>): void => {
    e.stopPropagation();
    const now = performance.now();
    // Solo cuentan los toques dentro de la ventana de 3 s.
    taps.current = [...taps.current, now].filter(
      (t) => now - t < TAPS_WINDOW_MS,
    );
    if (taps.current.length >= TAPS_NEEDED) {
      taps.current = [];
      router.push("/staff");
    }
  };

  return (
    <div
      aria-hidden
      onPointerDown={onTap}
      // El click llega después del pointerdown: también se detiene para que
      // el onClick del <main> (begin) no se dispare.
      onClick={(e) => e.stopPropagation()}
      className="absolute right-0 top-0 z-[60] h-[140px] w-[140px]"
      style={{ touchAction: "manipulation" }}
    />
  );
}
