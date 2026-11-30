"use client";

import { motion } from "motion/react";

interface EyebrowProps {
  /** Etiqueta de la sección (p. ej. "Protocolo de medición"). */
  label?: string;
  className?: string;
  delay?: number;
}

/**
 * Eyebrow corporativo y mínimo: regla fina — NORAVER GARGANTA — regla fina.
 * Sustituye los índices editoriales numerados ("01 — ...") por una línea
 * de marca sobria, idéntica en todas las pantallas.
 * Sobre el teal: texto y reglas en blanco /90; «Garganta» en el negro del
 * wordmark (--color-ink, 4.9:1 sobre teal). El aqua del logo (#009BA8) no
 * contrasta sobre este fondo.
 */
export function Eyebrow({ label, className = "", delay = 0 }: EyebrowProps) {
  return (
    <motion.div
      className={`flex items-center justify-center gap-4 ${className}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay }}
    >
      <span aria-hidden className="h-px w-10 bg-white/90" />
      <span className="whitespace-nowrap text-xs font-semibold uppercase tracking-[0.4em] text-white/90">
        Noraver <span className="text-ink">Garganta</span>
        {label ? <span className="text-white/90"> · {label}</span> : null}
      </span>
      <span aria-hidden className="h-px w-10 bg-white/90" />
    </motion.div>
  );
}
