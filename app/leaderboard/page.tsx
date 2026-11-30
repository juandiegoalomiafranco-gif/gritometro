"use client";

import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { getDifficulty, type DifficultyId } from "@/lib/difficulties";
import {
  clearRun,
  getLastId,
  requestFreshIntro,
  topToday,
  type ScoreEntry,
} from "@/lib/storage";
import { sfxTap } from "@/lib/sfx";
import { SlideMask } from "@/components/TextFx";
import { Eyebrow } from "@/components/Eyebrow";
import { DifficultyIcon } from "@/components/icons";

type Tab = "all" | DifficultyId;

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "easy", label: "Fácil" },
  { id: "medium", label: "Intermedio" },
  { id: "hard", label: "Difícil" },
];

export default function LeaderboardPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<ScoreEntry[]>([]);
  const [lastId, setLastId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("all");

  useEffect(() => {
    setEntries(topToday(undefined, 200));
    setLastId(getLastId());
  }, []);

  const visible = useMemo(() => {
    const filtered =
      tab === "all" ? entries : entries.filter((e) => e.difficulty === tab);
    return [...filtered].sort((a, b) => b.score - a.score).slice(0, 10);
  }, [entries, tab]);

  const handleReplay = (): void => {
    sfxTap();
    clearRun();
    // El siguiente ciclo arranca con la intro de marca completa.
    requestFreshIntro();
    router.push("/");
  };

  return (
    <main className="relative flex h-dvh w-full flex-col items-center overflow-hidden px-6 py-14">
      <Eyebrow label="Ranking" className="mb-2" />
      <h1 className="font-display text-center text-[clamp(2.2rem,6vw,4.5rem)] portrait:text-[clamp(2.6rem,8vmin,6rem)]">
        <span className="text-white">
          <SlideMask text="TOP" delay={0.1} />
        </span>{" "}
        <span className="text-[var(--color-ink)]">
          <SlideMask text="DEL DÍA" delay={0.22} />
        </span>
      </h1>

      {/* Tabs por dificultad: activa en blanco con texto teal, inactivas con borde blanco */}
      <motion.div
        className="mt-5 flex flex-wrap items-center justify-center gap-1.5"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
      >
        {TABS.map((t) => {
          const isActive = t.id === tab;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                sfxTap();
                setTab(t.id);
              }}
              aria-pressed={isActive}
              className={`cursor-pointer rounded-full border-2 px-5 py-2 text-sm font-semibold uppercase tracking-[0.16em] transition-colors duration-200 ${
                isActive
                  ? "border-white bg-white text-[var(--color-teal)]"
                  : "border-white/80 bg-white/10 text-white"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </motion.div>

      {/* Filas: tarjeta clara (gris) y la marca del jugador en tarjeta oscura */}
      <div className="mt-7 flex w-full max-w-2xl flex-1 flex-col gap-2 overflow-hidden">
        {visible.length === 0 && (
          <p className="mt-16 text-center text-base text-white/90">
            Aún no hay registros aquí. Sé la primera marca del día.
          </p>
        )}

        {visible.map((entry, i) => {
          const diff = getDifficulty(entry.difficulty);
          const level =
            diff.levels.find((l) => l.id === entry.level) ?? diff.levels[0];
          const isNew = entry.id === lastId;
          // El primer puesto (si no es la marca recién hecha) lleva aro blanco
          // hacia dentro: el contenedor tiene overflow-hidden y recortaría un aro exterior.
          const isTop = i === 0 && !isNew;
          // Acento (posición, ícono, puntaje): teal sobre la tarjeta clara, blanco
          // sobre la oscura. El texto pequeño (nivel) va en ink: teal sobre gris es ~2.5:1.
          const accent = isNew ? "text-white" : "text-[var(--color-teal)]";
          return (
            <motion.div
              key={entry.id}
              className={`flex shrink-0 items-center gap-4 rounded-2xl px-4 py-2.5 ${
                isNew ? "card-oscuro" : "card-claro"
              } ${isTop ? "ring-4 ring-inset ring-white" : ""}`}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.3 + i * 0.05 }}
            >
              <span className={`font-score w-10 shrink-0 text-2xl ${accent}`}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <DifficultyIcon
                difficultyId={entry.difficulty}
                className={`h-5 w-5 shrink-0 ${accent}`}
                aria-label={diff.name}
              />
              <div className="flex min-w-0 flex-1 flex-col">
                <span
                  className={`truncate font-display text-xl md:text-2xl ${
                    isNew ? "text-white" : "text-[var(--color-ink)]"
                  }`}
                >
                  {entry.name}
                  {isNew && (
                    <span className="ml-2 inline-block rounded-full bg-white px-2.5 py-0.5 align-middle font-sans text-sm font-semibold uppercase tracking-[0.18em] text-[var(--color-teal)]">
                      Tu marca
                    </span>
                  )}
                </span>
                <span
                  className={`text-xs font-semibold uppercase tracking-[0.2em] ${
                    isNew ? "text-white" : "text-[var(--color-ink)]"
                  }`}
                >
                  {level.name}
                </span>
              </div>
              <span className={`font-score text-3xl ${accent}`}>
                {entry.score}
              </span>
            </motion.div>
          );
        })}
      </div>

      <motion.button
        type="button"
        onClick={handleReplay}
        className="mt-6 cursor-pointer rounded-full bg-white px-12 py-4 font-display text-xl tracking-[0.06em] text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95 md:text-2xl"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.45 }}
      >
        Jugar de nuevo
      </motion.button>
    </main>
  );
}
