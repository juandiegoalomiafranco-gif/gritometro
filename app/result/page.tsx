"use client";

/* eslint-disable @next/next/no-img-element -- export estático: SVG servidos tal cual */

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getDifficulty, type Difficulty } from "@/lib/difficulties";
import { loadRun } from "@/lib/storage";
import { sfxResult, sfxTap } from "@/lib/sfx";

/*
 * Resultado · COPIA LITERAL del mockup aprobado (docs/mockups/index.html,
 * sección #s-resultado + playResult): logo Noraver, chip de dificultad,
 * «TU RESULTADO», nombre del nivel que cambia al cruzar cada umbral, conteo
 * del puntaje, escalera de niveles y onda final. Con los datos reales de la
 * partida. Estilos en app/styles/mockup-screens.css.
 */

const NOMBRE: Record<string, string> = { easy: "Fácil", medium: "Intermedio", hard: "Difícil" };
const DUR_MS = 2600;

/** Ajusta el tamaño para que el texto quepa en una línea (no deforma la fuente). */
function fitText(el: HTMLElement, maxW: number, maxSize: number): void {
  el.style.fontSize = `${maxSize}px`;
  const w = el.scrollWidth;
  if (w > maxW) el.style.fontSize = `${Math.floor((maxSize * maxW) / w)}px`;
}

export default function ResultPage() {
  const router = useRouter();
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [score, setScore] = useState(0);
  const rlRef = useRef<HTMLSpanElement | null>(null);
  const rsRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const ladderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const run = loadRun();
    if (!run) {
      router.replace("/");
      return;
    }
    setDifficulty(getDifficulty(run.difficulty));
    setScore(run.score);
  }, [router]);

  // Animación del mockup (playResult) con el puntaje real.
  useEffect(() => {
    if (!difficulty) return;
    const rl = rlRef.current, rs = rsRef.current, ring = ringRef.current, ladder = ladderRef.current;
    if (!rl || !rs || !ring || !ladder) return;
    const levels = difficulty.levels;
    const mult = difficulty.scoreMultiplier;
    const scale = score / mult;
    const segs = [...ladder.querySelectorAll("i")];
    const labels = [...ladder.querySelectorAll("span")];
    const timers: ReturnType<typeof setTimeout>[] = [];
    rs.classList.remove("punch");
    ring.classList.remove("go");
    let raf = 0;
    let lastLevel = -1;
    const t0 = performance.now();
    const ease = (t: number): number => 1 - Math.pow(1 - t, 3.2);
    const step = (now: number): void => {
      const t = Math.min(1, (now - t0) / DUR_MS);
      const v = ease(t) * scale;
      rs.textContent = String(Math.round(v * mult));
      let li = 0;
      levels.forEach((l, i) => {
        if (v >= l.min) li = i;
      });
      if (li !== lastLevel) {
        lastLevel = li;
        rl.textContent = levels[li].name.toUpperCase();
        fitText(rl, 888, 128);
        rl.classList.remove("flip");
        void rl.offsetWidth;
        rl.classList.add("flip");
        segs.forEach((s, i) => s.classList.toggle("f", i <= li));
        labels.forEach((s, i) => s.classList.toggle("on", i === li));
        const seg = segs[li];
        seg?.classList.add("pop");
        timers.push(setTimeout(() => seg?.classList.remove("pop"), 200));
      }
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        rs.textContent = String(score);
        void rs.offsetWidth;
        rs.classList.add("punch");
        ring.classList.add("go");
        sfxResult(li === levels.length - 1);
      }
    };
    rs.textContent = "0";
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
    };
  }, [difficulty, score]);

  if (!difficulty) return <section className="screen" id="s-resultado" />;

  const mult = difficulty.scoreMultiplier;

  return (
    <section className="screen" id="s-resultado">
      <div className="chip">
        {NOMBRE[difficulty.id]} · x{String(mult).replace(".", ",")}
      </div>
      <img className="logo" src="/brand/noraver-garganta-blanco.svg" alt="Noraver Garganta" draggable={false} />
      <div className="eyebrow">Tu resultado</div>
      <div className="lvl tondu">
        <span ref={rlRef}>{difficulty.levels[0].name.toUpperCase()}</span>
      </div>
      <div className="score" ref={rsRef}>
        0
      </div>
      <div className="pts">PUNTOS</div>
      <div className="ladder" ref={ladderRef}>
        {difficulty.levels.map((l) => (
          <div key={l.id}>
            <i />
            <small>{Math.round(l.min * mult)}+</small>
            <span>{l.name.replace(/[¡!]/g, "")}</span>
          </div>
        ))}
      </div>
      <div className="ring" ref={ringRef} />
      <button
        type="button"
        className="cta"
        onClick={() => {
          sfxTap();
          router.push("/name");
        }}
      >
        INGRESA TU NOMBRE
      </button>
    </section>
  );
}
