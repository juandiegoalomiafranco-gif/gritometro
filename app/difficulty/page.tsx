"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  type Difficulty,
  type DifficultyId,
} from "@/lib/difficulties";
import { saveDifficulty } from "@/lib/storage";
import { sfxTap } from "@/lib/sfx";
import { SlideMask } from "@/components/TextFx";
import { Eyebrow } from "@/components/Eyebrow";
import { Espora } from "@/components/Espora";
import { ArrowLeftIcon, LaurelIcon } from "@/components/icons";

/** Llenado de la espora según la dificultad: fácil 1/3, intermedio 2/3, difícil llena. */
const ESPORA_FILL: Record<DifficultyId, number> = {
  easy: 1 / 3,
  medium: 2 / 3,
  hard: 1,
};

export default function DifficultyPage() {
  const router = useRouter();
  const reduce = useReducedMotion();

  const choose = (d: Difficulty): void => {
    sfxTap();
    saveDifficulty(d.id);
    router.push("/play");
  };

  return (
    <main className="relative flex h-dvh w-full flex-col items-center justify-center gap-8 overflow-hidden px-6 py-12">
      <div className="flex flex-col items-center gap-3">
        <Eyebrow label="Nivel de exigencia" />
        {/* Título de marca: «ELIGE TU» en blanco + «DESAFÍO» en negro del wordmark */}
        <h1 className="font-display relative text-center text-[clamp(2.2rem,6vw,4.5rem)] portrait:text-[clamp(2.6rem,8vmin,6rem)]">
          <span className="text-white">
            <SlideMask text="ELIGE TU" delay={0.1} />
          </span>{" "}
          <span className="text-[var(--color-ink)]">
            <SlideMask text="DESAFÍO" delay={0.24} />
          </span>
        </h1>
      </div>

      <div className="relative grid w-full max-w-5xl flex-1 gap-4 md:grid-cols-3 portrait:max-w-3xl portrait:flex-none portrait:grid-cols-1">
        {DIFFICULTY_ORDER.map((id, i) => {
          const d = DIFFICULTIES[id];
          const isHard = id === "hard";
          // Fácil e intermedio: tarjeta clara (gris + tinta). Difícil: tarjeta oscura (teal + borde blanco).
          const cardClass = isHard ? "card-oscuro" : "card-claro";
          const esporaColor = isHard ? "#FFFFFF" : "var(--color-teal)";
          const textMuted = isHard ? "text-white" : "text-[var(--color-ink)]/80";
          const chipBorder = isHard
            ? "border-white text-white"
            : "border-[var(--color-ink)] text-[var(--color-ink)]";
          return (
            <motion.button
              key={d.id}
              type="button"
              onClick={() => choose(d)}
              className={`${cardClass} group relative flex flex-1 cursor-pointer flex-col items-center justify-center gap-4 overflow-hidden rounded-3xl px-6 py-9 text-center shadow-[0_10px_30px_-12px_rgba(0,0,0,0.35)]`}
              initial={{ opacity: 0, y: reduce ? 0 : 36 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.25 + i * 0.12 }}
              whileHover={reduce ? undefined : { scale: 1.02 }}
              whileTap={reduce ? undefined : { scale: 0.98 }}
            >
              {isHard && (
                <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-teal)]">
                  <LaurelIcon className="h-3.5 w-3.5" />
                  Para leyendas
                </span>
              )}

              {/* Espora del logo como medidor de dificultad */}
              <Espora
                fill={ESPORA_FILL[d.id]}
                color={esporaColor}
                ghostOpacity={isHard ? 0.3 : 0.2}
                className="h-16 w-auto portrait:h-20"
              />

              <span
                className={`font-display text-3xl md:text-4xl ${isHard ? "text-white" : "text-[var(--color-ink)]"}`}
              >
                {d.name}
              </span>
              <span
                className={`text-xs font-semibold uppercase tracking-[0.3em] ${textMuted}`}
              >
                {d.subtitle}
              </span>
              <span
                className={`max-w-[16rem] text-base leading-relaxed ${textMuted}`}
              >
                {d.description}
              </span>
              <span
                className={`mt-1 rounded-full border-2 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${chipBorder}`}
              >
                Multiplicador ×{d.scoreMultiplier}
              </span>
            </motion.button>
          );
        })}
      </div>

      <motion.button
        type="button"
        onClick={() => {
          sfxTap();
          router.push("/instructions");
        }}
        className="relative flex cursor-pointer items-center gap-2 rounded-full border-2 border-white/80 bg-white/10 px-7 py-2.5 text-sm font-semibold uppercase tracking-[0.25em] text-white transition-colors duration-200 hover:border-white hover:bg-white/20"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Volver
      </motion.button>
    </main>
  );
}
