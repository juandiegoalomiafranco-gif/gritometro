"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Pantallas del tótem, en el orden del recorrido. */
const RUTAS_TOTEM = [
  "/",
  "/instructions",
  "/difficulty",
  "/play",
  "/result",
  "/name",
  "/contact",
  "/leaderboard",
] as const;

/**
 * Precarga todas las pantallas del tótem una vez, apenas abre la app.
 * Sin esto cada `router.push` descargaba la pantalla siguiente al tocar el
 * botón (~0,3 s con buena red y más en el wifi de la tablet), y «Guardar»
 * se sentía lento. Va en el lienzo del tótem; no pinta nada.
 */
export function PrecargaRutas() {
  const router = useRouter();
  useEffect(() => {
    // Después del primer pintado, para no competir con la pantalla inicial.
    const t = window.setTimeout(() => {
      for (const ruta of RUTAS_TOTEM) router.prefetch(ruta);
    }, 1200);
    return () => window.clearTimeout(t);
  }, [router]);
  return null;
}
