"use client";

import { useState } from "react";
import { BackspaceIcon } from "@/components/icons";

const FILAS: string[][] = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ"],
  ["z", "x", "c", "v", "b", "n", "m"],
];

/** Símbolos frecuentes en correos y contraseñas. */
const SIMBOLOS = ["@", ".", "_", "-", "+", "!", "?", "#", "$", "*"];

interface TecladoCrmProps {
  onKey: (texto: string) => void;
  onBackspace: () => void;
  /** Tecla «Entrar»: envía el formulario o pasa al siguiente campo. */
  onEnter?: () => void;
  enterLabel?: string;
  disabled?: boolean;
  /** Teclas más altas y con letra más grande (login en el tótem). */
  grande?: boolean;
}

/**
 * Teclado en pantalla del CRM para el tótem (sin teclado físico).
 * A diferencia del teclado del nombre, escribe minúsculas, mayúsculas
 * (tecla Mayús) y los símbolos de un correo o una contraseña.
 * Usa Tondu sin mayúsculas forzadas (.font-score) para que se vea la
 * diferencia entre «a» y «A».
 */
export function TecladoCrm({
  onKey,
  onBackspace,
  onEnter,
  enterLabel = "Entrar",
  disabled = false,
  grande = false,
}: TecladoCrmProps) {
  const [mayus, setMayus] = useState(false);

  const alto = grande ? "h-[4.5rem]" : "h-14";
  const tecla = `flex ${alto} min-w-0 flex-1 items-center justify-center rounded-xl bg-white font-score ${grande ? "text-3xl" : "text-2xl"} text-[#0099A2] shadow-[0_4px_12px_-6px_rgba(0,92,98,0.45)] transition-[scale,opacity] duration-100 active:scale-95 active:opacity-75 disabled:opacity-40`;
  const especialBase = `flex ${alto} items-center justify-center rounded-xl border-2 border-white/85 bg-[#1FA4A8] px-3 text-white transition-[scale,opacity] duration-100 active:scale-95 active:opacity-75 disabled:opacity-40`;
  const especial = `${especialBase} font-display ${grande ? "text-2xl" : "text-lg"}`;

  const escribir = (t: string): void => {
    onKey(mayus ? t.toUpperCase() : t);
    if (mayus) setMayus(false);
  };

  return (
    <div
      className="flex w-full select-none flex-col gap-2"
      // Evita que el toque robe el foco del campo activo.
      onPointerDown={(e) => e.preventDefault()}
    >
      {FILAS.map((fila, i) => (
        <div key={i} className="flex justify-center gap-1.5 sm:gap-2">
          {fila.map((t) => (
            <button
              key={t}
              type="button"
              disabled={disabled}
              onClick={() => escribir(t)}
              className={tecla}
            >
              {mayus ? t.toUpperCase() : t}
            </button>
          ))}
        </div>
      ))}
      <div className="flex justify-center gap-1.5 sm:gap-2">
        {SIMBOLOS.map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onKey(t)}
            className={tecla}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="flex justify-center gap-1.5 sm:gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setMayus((m) => !m)}
          aria-pressed={mayus}
          className={`${especial} flex-[1.4] ${
            mayus ? "!bg-white !text-[#0099A2]" : ""
          }`}
        >
          Mayús
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onKey(".com")}
          className={`${especialBase} flex-1 font-score text-xl`}
        >
          .com
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={onBackspace}
          aria-label="Borrar último carácter"
          className={`${especial} flex-1`}
        >
          <BackspaceIcon className="h-7 w-7" />
        </button>
        {onEnter && (
          <button
            type="button"
            disabled={disabled}
            onClick={onEnter}
            className={`${especial} flex-[1.6] !bg-white !text-[#0099A2]`}
          >
            {enterLabel}
          </button>
        )}
      </div>
    </div>
  );
}
