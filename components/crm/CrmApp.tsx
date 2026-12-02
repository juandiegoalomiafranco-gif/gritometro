"use client";

import { useCallback, useEffect, useState } from "react";
import {
  cerrarSesion,
  crmDisponible,
  iniciarSesion,
  sesionStaff,
  usarSesionEfimera,
} from "@/lib/crm/api";
import { pendientes } from "@/lib/crm/outbox";
import { CrmLogin } from "@/components/crm/CrmLogin";
import { CrmTablero } from "@/components/crm/CrmTablero";
import { NO_AUTORIZADO, mensajeLogin } from "@/components/crm/formato";

type Estado =
  | { fase: "cargando" }
  | { fase: "sin-config" }
  | { fase: "login"; aviso: string | null }
  | { fase: "tablero"; email: string };

interface CrmAppProps {
  /**
   * Modo tótem: teclado en pantalla, tipografía grande, sin descarga de CSV
   * y sesión SOLO en memoria, que se cierra al desmontar (salir del panel,
   * bloqueo por inactividad o gesto de atrás).
   */
  teclado?: boolean;
}

function sinRed(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * CRM del Gritómetro: decide entre inicio de sesión y tablero del día.
 * En /crm (celular o computador) la sesión de Supabase Auth queda guardada
 * en el navegador. En el tótem (`teclado`) vive solo en memoria y se cierra
 * al salir: nadie que sepa el PIN ve contactos sin la contraseña.
 * Solo entra quien está en la tabla `staff`.
 */
export function CrmApp({ teclado = false }: CrmAppProps) {
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });

  // Tótem: sesión efímera y cierre al desmontar.
  useEffect(() => {
    if (!teclado) return;
    usarSesionEfimera();
    return () => {
      void cerrarSesion();
    };
  }, [teclado]);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      if (!crmDisponible()) {
        if (vivo) setEstado({ fase: "sin-config" });
        return;
      }
      if (teclado) {
        // En el tótem siempre se pide la contraseña.
        if (vivo) {
          setEstado({
            fase: "login",
            aviso: sinRed() ? "Sin conexión a internet: no se puede entrar al CRM ahora." : null,
          });
        }
        return;
      }
      const s = await sesionStaff();
      if (!vivo) return;
      if (!s) {
        setEstado({
          fase: "login",
          aviso: sinRed() ? "Sin conexión a internet: no se puede entrar al CRM ahora." : null,
        });
        return;
      }
      if (!s.esStaff) {
        if (sinRed()) {
          // No se pudo comprobar el acceso: se muestra el tablero y, si la
          // base lo rechaza al volver la red, vuelve al login.
          setEstado({ fase: "tablero", email: s.email });
          return;
        }
        await cerrarSesion();
        if (vivo) setEstado({ fase: "login", aviso: NO_AUTORIZADO });
        return;
      }
      setEstado({ fase: "tablero", email: s.email });
    })();
    return () => {
      vivo = false;
    };
  }, [teclado]);

  const entrar = async (correo: string, clave: string): Promise<string | null> => {
    if (sinRed()) return mensajeLogin();
    const r = await iniciarSesion(correo, clave);
    if (!r.ok) {
      if (r.error && /no tiene acceso|no autorizad/i.test(r.error)) return NO_AUTORIZADO;
      return mensajeLogin(r.error);
    }
    const s = await sesionStaff();
    if (!s) return "No se pudo abrir la sesión. Intenta de nuevo.";
    if (!s.esStaff) {
      await cerrarSesion();
      return NO_AUTORIZADO;
    }
    setEstado({ fase: "tablero", email: s.email });
    return null;
  };

  const salir = useCallback(async (): Promise<void> => {
    await cerrarSesion();
    setEstado({ fase: "login", aviso: null });
  }, []);

  const sesionInvalida = useCallback(async (mensaje: string): Promise<void> => {
    await cerrarSesion();
    setEstado({ fase: "login", aviso: mensaje });
  }, []);

  if (estado.fase === "cargando") {
    return (
      <p className="py-16 text-center text-xl text-white/90" role="status">
        Abriendo el CRM…
      </p>
    );
  }

  if (estado.fase === "sin-config") {
    return (
      <div className="mx-auto flex max-w-xl flex-col gap-3 rounded-[2rem] bg-white p-8 text-[#0099A2]">
        <h2 className="font-display text-3xl">CRM sin configurar</h2>
        <p className="text-lg">
          Este equipo no tiene las variables de Supabase
          (NEXT_PUBLIC_SUPABASE_URL con https:// y
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY), o están mal escritas.
          Las partidas se siguen guardando en la cola local, sin datos de
          contacto, y se enviarán cuando se configure.
        </p>
        <p className="text-lg">
          Partidas en la cola de este equipo:{" "}
          <span className="font-score text-2xl">{pendientes()}</span>
        </p>
      </div>
    );
  }

  if (estado.fase === "login") {
    return <CrmLogin onLogin={entrar} aviso={estado.aviso} teclado={teclado} />;
  }

  return (
    <CrmTablero
      email={estado.email}
      teclado={teclado}
      onCerrarSesion={() => void salir()}
      onSesionInvalida={(m) => void sesionInvalida(m)}
    />
  );
}
