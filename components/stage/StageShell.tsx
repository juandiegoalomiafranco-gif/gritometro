"use client";

import { usePathname } from "next/navigation";
import { Stage } from "@/components/stage/Stage";
import { PrecargaRutas } from "@/components/stage/PrecargaRutas";

/** Rutas de gestión que NO van en el lienzo del tótem. */
const RUTAS_SIN_STAGE = ["/crm", "/staff"];

export function rutaSinStage(pathname: string): boolean {
  return RUTAS_SIN_STAGE.some(
    (r) => pathname === r || pathname.startsWith(`${r}/`),
  );
}

/**
 * Envuelve todas las pantallas del tótem (/, /instructions, /difficulty,
 * /play, /result, /name, /contact, /leaderboard) en el lienzo 1080×1920.
 * /crm y /staff se pintan a pantalla completa, sin lienzo.
 */
export function StageShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  if (rutaSinStage(pathname)) return <>{children}</>;
  return (
    <>
      <PrecargaRutas />
      <Stage>{children}</Stage>
    </>
  );
}
