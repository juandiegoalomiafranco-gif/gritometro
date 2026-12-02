"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { clearRun, requestFreshIntro } from "@/lib/storage";

/** Tiempo de inactividad antes de volver al atractor (idle). */
const IDLE_MS = 30_000;
/**
 * En /contact el jugador escribe su celular o correo y puede leer la
 * autorización completa: se le da más tiempo antes de reiniciar.
 */
const IDLE_CONTACTO_MS = 90_000;

/**
 * Auto-reset de kiosk: si no hay interacción durante IDLE_MS, navega al idle.
 * Inactivo en la propia pantalla idle ("/"), en el panel de staff
 * ("/staff"), donde el personal puede tardar en ajustar el micrófono, y en
 * el CRM ("/crm"), que se consulta desde un celular o computador.
 */
export function useIdleReset(): void {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (
      pathname === "/" ||
      pathname.startsWith("/staff") ||
      pathname.startsWith("/crm")
    )
      return;

    const espera = pathname.startsWith("/contact") ? IDLE_CONTACTO_MS : IDLE_MS;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Reset por inactividad: el siguiente visitante recibe la intro
        // completa y no hereda id, puesto ni partida del anterior. (/contact
        // registra su partida al desmontarse desde su propia ref, no desde
        // sessionStorage, así que se puede limpiar ya.)
        requestFreshIntro();
        clearRun();
        router.push("/");
      }, espera);
    };

    const events: (keyof WindowEventMap)[] = [
      "pointerdown",
      "touchstart",
      "keydown",
      "mousemove",
    ];
    events.forEach((e) => window.addEventListener(e, schedule, { passive: true }));
    schedule();

    return () => {
      clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, schedule));
    };
  }, [pathname, router]);
}
