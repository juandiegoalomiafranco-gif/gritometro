"use client";

import { useRef, useState } from "react";
import { TecladoCrm } from "@/components/crm/TecladoCrm";

type Campo = "correo" | "clave";

interface CrmLoginProps {
  /** Devuelve un mensaje de error, o null si entró bien. */
  onLogin: (correo: string, clave: string) => Promise<string | null>;
  /** Mensaje que llega de fuera (p. ej. usuario sin acceso al CRM). */
  aviso?: string | null;
  /** Muestra el teclado en pantalla (tótem sin teclado físico). */
  teclado?: boolean;
}

/**
 * Inicio de sesión del CRM con correo y contraseña de Supabase Auth.
 * En el tótem (`teclado`) los campos no abren el teclado del sistema
 * (inputMode="none") y se escriben con TecladoCrm; un teclado físico
 * sigue funcionando igual.
 */
export function CrmLogin({ onLogin, aviso = null, teclado = false }: CrmLoginProps) {
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [activo, setActivo] = useState<Campo>("correo");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const correoRef = useRef<HTMLInputElement>(null);
  const claveRef = useRef<HTMLInputElement>(null);

  const mensaje = error ?? aviso;

  const enviar = async (): Promise<void> => {
    if (enviando) return;
    const c = correo.trim().toLowerCase();
    if (!c || !clave) {
      setError("Escribe tu correo y tu contraseña.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) {
      setError("Ese correo no parece válido.");
      setActivo("correo");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const err = await onLogin(c, clave);
      if (err) {
        setError(err);
        setClave("");
      }
    } finally {
      setEnviando(false);
    }
  };

  const escribir = (t: string): void => {
    setError(null);
    if (activo === "correo") setCorreo((v) => (v + t).slice(0, 120));
    else setClave((v) => (v + t).slice(0, 72));
  };

  const borrar = (): void => {
    if (activo === "correo") setCorreo((v) => v.slice(0, -1));
    else setClave((v) => v.slice(0, -1));
  };

  const enterTeclado = (): void => {
    if (activo === "correo") {
      setActivo("clave");
      claveRef.current?.focus();
      return;
    }
    void enviar();
  };

  // Tótem (teclado): todo un escalón más grande, se usa de pie a 1 m.
  const etiqueta = `${teclado ? "text-lg" : "text-sm"} uppercase tracking-[0.08em] text-[#0099A2]/80`;
  const campo = (sel: boolean): string =>
    `w-full rounded-2xl border-2 bg-white px-5 ${teclado ? "py-5 text-2xl" : "py-4 text-xl"} text-[#0099A2] outline-none placeholder:text-[#0099A2]/45 ${
      sel ? "border-[#0099A2] shadow-[0_0_0_4px_rgba(31,164,168,0.35)]" : "border-[#DEDDDC]"
    }`;

  return (
    <form
      className={`mx-auto flex w-full ${teclado ? "max-w-3xl" : "max-w-xl"} flex-col gap-6 rounded-[2rem] bg-white p-6 text-[#0099A2] shadow-[0_24px_60px_-28px_rgba(0,92,98,0.6)] sm:p-8`}
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
      noValidate
    >
      <div className="flex flex-col gap-2">
        <h2 className="font-display text-3xl sm:text-4xl">Entrar al CRM</h2>
        <p className={`${teclado ? "text-xl" : "text-base sm:text-lg"} text-[#0099A2]/80`}>
          Usa el correo y la contraseña de tu usuario autorizado.
        </p>
      </div>

      <label className="flex flex-col gap-2">
        <span className={etiqueta}>
          Correo
        </span>
        <input
          ref={correoRef}
          type="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          inputMode={teclado ? "none" : "email"}
          value={correo}
          onFocus={() => setActivo("correo")}
          onChange={(e) => {
            setError(null);
            setCorreo(e.target.value);
          }}
          placeholder="nombre@empresa.com"
          className={campo(teclado && activo === "correo")}
        />
      </label>

      <label className="flex flex-col gap-2">
        <span className={etiqueta}>
          Contraseña
        </span>
        <div className="relative">
          <input
            ref={claveRef}
            type={verClave ? "text" : "password"}
            autoComplete="current-password"
            autoCapitalize="none"
            spellCheck={false}
            inputMode={teclado ? "none" : "text"}
            value={clave}
            onFocus={() => setActivo("clave")}
            onChange={(e) => {
              setError(null);
              setClave(e.target.value);
            }}
            placeholder="••••••••"
            className={`${campo(teclado && activo === "clave")} ${teclado ? "pr-32" : "pr-24"}`}
          />
          <button
            type="button"
            onClick={() => setVerClave((v) => !v)}
            className={`absolute inset-y-2 right-2 rounded-xl text-[#0099A2] active:bg-[#DEDDDC] ${
              teclado ? "min-h-14 px-5 text-xl" : "px-3 text-base"
            }`}
            aria-label={verClave ? "Ocultar contraseña" : "Ver contraseña"}
          >
            {verClave ? "Ocultar" : "Ver"}
          </button>
        </div>
      </label>

      <p
        role="alert"
        className={`min-h-[1.5rem] text-lg ${
          mensaje ? "rounded-2xl bg-[#0099A2] px-5 py-3 text-white" : ""
        }`}
      >
        {mensaje ?? ""}
      </p>

      <button
        type="submit"
        disabled={enviando}
        className="rounded-full bg-[#0099A2] px-8 py-4 font-display text-2xl text-white shadow-[0_12px_30px_-14px_rgba(0,92,98,0.7)] transition-opacity active:opacity-80 disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>

      {teclado && (
        <div className="-mx-2 rounded-3xl bg-[#DEDDDC] p-3 sm:-mx-4">
          <TecladoCrm
            onKey={escribir}
            onBackspace={borrar}
            onEnter={enterTeclado}
            enterLabel={activo === "correo" ? "Siguiente" : "Entrar"}
            disabled={enviando}
            grande
          />
        </div>
      )}
    </form>
  );
}
