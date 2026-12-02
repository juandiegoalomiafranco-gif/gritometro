"use client";

import { usePathname } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { NoraverLogo, TqMark } from "@/components/NoraverLogo";

/** Rutas de gestión donde el marco taparía el contenido (tablero, panel). */
const RUTAS_SIN_MARCO = ["/crm", "/staff"];

function sinMarco(pathname: string): boolean {
  return RUTAS_SIN_MARCO.some(
    (r) => pathname === r || pathname.startsWith(`${r}/`),
  );
}

/**
 * Marco de marca global no invasivo (pointer-events-none) sobre el fondo
 * oscuro oficial (teal con ondas, puesto por el body):
 * - Barra superior con el logo oficial Noraver® Garganta en blanco.
 * - Pie con el claim de campaña (Myriad Pro) y el sello tQ de
 *   Tecnoquímicas en blanco.
 * Todo el texto va en blanco sólido o /90: el teal es de contraste medio
 * y el tótem se lee a ~1 m.
 * No se pinta en /crm ni en /staff, que tienen su propio encabezado.
 */
export function BrandFrame() {
  const pathname = usePathname() ?? "/";
  if (sinMarco(pathname)) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 z-50 select-none"
    >
      {/* Barra de marca superior */}
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-6 py-4 portrait:px-8 portrait:py-6">
        <NoraverLogo size="sm" />
        <span className="text-xs uppercase tracking-[0.4em] text-white/90">
          Gritómetro
        </span>
      </div>

      {/* Claim de campaña */}
      <div className="absolute bottom-4 left-6 max-w-[62%] portrait:bottom-6 portrait:left-8">
        <span className="font-legal text-sm uppercase tracking-[0.12em] text-white/90">
          {BRAND.claim}
        </span>
      </div>

      {/* Sello corporativo tQ (versión blanca, opacidad completa) */}
      <div className="absolute bottom-4 right-6 flex items-center gap-2.5 portrait:bottom-6 portrait:right-8">
        <TqMark className="h-8" />
        <span className="text-xs uppercase tracking-[0.3em] text-white">
          {BRAND.maker}
        </span>
      </div>
    </div>
  );
}
