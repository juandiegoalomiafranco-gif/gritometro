"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getDifficulty, type DiffLevel } from "@/lib/difficulties";
import {
  addScore,
  loadRun,
  setLastId,
  type RunResult,
} from "@/lib/storage";
import { sfxSave } from "@/lib/sfx";
import { OnScreenKeyboard } from "@/components/OnScreenKeyboard";
import { SlideMask } from "@/components/TextFx";
import { DifficultyIcon } from "@/components/icons";

const MAX_LEN = 12;

export default function NamePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [run, setRun] = useState<RunResult | null>(null);

  useEffect(() => {
    const data = loadRun();
    if (!data) {
      router.replace("/");
      return;
    }
    setRun(data);
  }, [router]);

  if (!run) return <main className="h-dvh w-full" />;

  const difficulty = getDifficulty(run.difficulty);
  const level: DiffLevel =
    difficulty.levels.find((l) => l.id === run.level) ?? difficulty.levels[0];
  const canSave = name.trim().length > 0;

  const handleSave = (): void => {
    if (!canSave) return;
    sfxSave();
    const entry = addScore(name, run.score, run.level, run.difficulty);
    setLastId(entry.id);
    router.push("/leaderboard");
  };

  return (
    <main className="relative flex h-dvh w-full flex-col items-center justify-center gap-7 overflow-hidden px-6">
      <motion.div
        className="flex flex-col items-center gap-3"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Eyebrow sobre el teal: blanco casi sólido para leerse a 1 m */}
        <span className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.3em] text-white/90">
          <DifficultyIcon
            difficultyId={difficulty.id}
            className="h-5 w-5 text-white"
          />
          Nivel <span className="text-white">{level.name}</span> ·{" "}
          <span className="font-score text-lg text-white">{run.score}</span>
        </span>
        <h1 className="font-display text-[clamp(2.2rem,5.5vw,4rem)] portrait:text-[clamp(2.6rem,7vmin,5.5rem)]">
          <SlideMask text="REGISTRA TU MARCA" delay={0.15} />
        </h1>
      </motion.div>

      {/* Display del nombre: tarjeta clara de marca (gris, texto ink) */}
      <div className="card-claro flex min-h-[5.5rem] w-full max-w-2xl items-center justify-center rounded-2xl px-6 shadow-[0_10px_30px_-12px_rgba(0,0,0,0.3)]">
        <span className="font-display text-4xl tracking-[0.06em] text-[var(--color-ink)] md:text-5xl">
          {name || (
            <span className="normal-case text-[var(--color-ink)]/60">
              Tu nombre
            </span>
          )}
        </span>
        {name.length > 0 && (
          <motion.span
            aria-hidden
            className="ml-2 inline-block h-10 w-1 rounded-full bg-[var(--color-teal)]"
            animate={{ opacity: [1, 0, 1] }}
            transition={{ duration: 1, repeat: Infinity }}
          />
        )}
      </div>
      <span className="font-score -mt-4 text-sm uppercase tracking-[0.3em] text-white/90">
        {name.length}/{MAX_LEN}
      </span>

      <OnScreenKeyboard
        onKey={(c) => setName((prev) => (prev.length < MAX_LEN ? prev + c : prev))}
        onSpace={() =>
          setName((prev) =>
            prev.length < MAX_LEN && prev.length > 0 ? prev + " " : prev,
          )
        }
        onBackspace={() => setName((prev) => prev.slice(0, -1))}
      />

      <button
        type="button"
        onClick={handleSave}
        disabled={!canSave}
        className="min-h-16 cursor-pointer rounded-full bg-white px-14 py-5 font-display text-2xl tracking-[0.06em] text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] transition-[scale,opacity] duration-200 hover:scale-[1.03] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none md:text-3xl"
      >
        Guardar
      </button>
    </main>
  );
}
