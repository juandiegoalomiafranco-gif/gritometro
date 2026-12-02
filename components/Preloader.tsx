"use client";

/* eslint-disable @next/next/no-img-element -- export estático */

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

interface PreloaderProps {
  /** Llamado cuando el contador llega a 100 (antes del exit). */
  onComplete: () => void;
  /** Duracion total del conteo (ms). */
  durationMs?: number;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Preloader corporativo: contador 0 -> 100% con barra segmentada, en blanco
 * sobre el fondo oscuro oficial (teal con ondas).
 * El padre lo monta dentro de <AnimatePresence/> para el exit cinematografico
 * (desplazamiento vertical). Respeta prefers-reduced-motion.
 */
export function Preloader({ onComplete, durationMs = 1700 }: PreloaderProps) {
  const reduce = useReducedMotion();
  const [count, setCount] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (reduce) {
      setCount(100);
      const t = setTimeout(onComplete, 150);
      return () => clearTimeout(t);
    }
    let raf = 0;
    const startAt = performance.now();
    const tick = (now: number): void => {
      const t = Math.min(1, (now - startAt) / durationMs);
      setCount(Math.round(easeOutCubic(t) * 100));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else if (!doneRef.current) {
        doneRef.current = true;
        setTimeout(onComplete, 350);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [durationMs, onComplete, reduce]);

  // Mismo sistema del lienzo 1080×1920 de los mockups: logo Noraver de 600 px
  // centrado (sin el tQ al lado: el tQ ya está arriba a la izquierda), texto
  // Tondu 34 con tracking .2em, cifra Tondu y barra en verde claro.
  return (
    <motion.div
      className="absolute inset-0 z-[60]"
      style={{ background: "transparent" }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
    >
      <img
        src="/brand/noraver-garganta-blanco.svg"
        alt="Noraver Garganta"
        draggable={false}
        style={{ position: "absolute", left: "50%", top: 640, width: 600, transform: "translateX(-50%)" }}
      />
      <div style={{ position: "absolute", left: 160, right: 160, top: 1048, display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <span className="tondu" style={{ fontSize: 32, letterSpacing: ".2em", lineHeight: 1, whiteSpace: "nowrap" }}>
          Calibrando experiencia
        </span>
        <span className="tondu" style={{ fontSize: 96, lineHeight: 0.8, fontVariantNumeric: "tabular-nums" }}>
          {count}
          <span style={{ fontSize: 40 }}>%</span>
        </span>
      </div>
      <div style={{ position: "absolute", left: 160, right: 160, top: 1128, height: 28, borderRadius: 999, background: "var(--acento)", border: "3px solid rgba(255,255,255,.55)", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${count}%`, background: "#fff", borderRadius: 999 }} />
      </div>
    </motion.div>
  );
}
