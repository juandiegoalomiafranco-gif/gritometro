"use client";

import { motion } from "motion/react";

interface CampoContactoProps {
  label: string;
  placeholder: string;
  /** Valor ya formateado para mostrar. */
  value: string;
  active: boolean;
  invalid?: boolean;
  onSelect: () => void;
  /** Correo: Neo Sans en minúsculas; celular: Tondu. */
  kind: "celular" | "correo";
}

/** Largo visible del correo; si se pasa, se muestra el final (lo que se está escribiendo). */
const VISIBLE_CHARS = 30;

/**
 * Campo táctil de contacto. El campo activo va en tarjeta blanca con texto
 * teal; el inactivo, en verde claro de marca con texto blanco. Tocarlo
 * cambia el teclado en pantalla.
 */
export function CampoContacto({
  label,
  placeholder,
  value,
  active,
  invalid = false,
  onSelect,
  kind,
}: CampoContactoProps) {
  const shown =
    kind === "correo" && value.length > VISIBLE_CHARS
      ? `…${value.slice(-VISIBLE_CHARS)}`
      : value;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={`relative flex h-[clamp(4rem,6vh,7.25rem)] w-full cursor-pointer items-center gap-6 rounded-[2rem] px-8 text-left transition-[background-color,color,box-shadow] duration-200 ${
        active
          ? "bg-white text-[var(--color-teal)] shadow-[inset_0_0_0_4px_#FFFFFF,0_12px_32px_rgba(0,92,98,0.22)]"
          : "bg-[var(--color-onda)] text-white shadow-[inset_0_0_0_3px_rgba(255,255,255,0.55)]"
      } ${invalid ? "ring-4 ring-white ring-offset-4 ring-offset-[var(--color-teal)]" : ""}`}
    >
      <span className="font-display w-[clamp(6rem,10vh,11rem)] shrink-0 text-[clamp(1.1rem,1.7vh,1.9rem)] tracking-[0.1em] opacity-90">
        {label}
      </span>
      <span
        className={`min-w-0 flex-1 truncate ${
          kind === "correo"
            ? "font-sans text-[clamp(1.6rem,2.5vh,2.9rem)] normal-case"
            : "font-score text-[clamp(2rem,3.2vh,3.6rem)] tracking-[0.04em]"
        }`}
      >
        {shown || (
          // Pista, no valor: Neo Sans más pequeña y tenue (en el celular el
          // valor va en Tondu grande y se confundían).
          <span className="font-sans text-[clamp(1.3rem,2vh,2.3rem)] normal-case tracking-normal opacity-50">
            {placeholder}
          </span>
        )}
        {active && (
          <motion.span
            aria-hidden
            className="ml-1 inline-block h-[0.85em] w-1 translate-y-[0.1em] rounded-full bg-[var(--color-onda)]"
            animate={{ opacity: [1, 0, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
        )}
      </span>
    </button>
  );
}
