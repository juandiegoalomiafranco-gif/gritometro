"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { audioEngine } from "@/lib/audio/engine";
import { useAudioEngineSelector } from "@/hooks/useAudioEngine";
import {
  applyCurve,
  getDifficulty,
  getLevelForScale,
  type Difficulty,
} from "@/lib/difficulties";
import { loadDifficulty, saveRun } from "@/lib/storage";
import { BRAND } from "@/lib/brand";
import { sfxCaptureEnd, sfxCountBeep, sfxGo, sfxTap } from "@/lib/sfx";
import { GameMeter } from "@/components/GameMeter";
import { SegmentedBar } from "@/components/SegmentedBar";
import { NoraverLogo } from "@/components/NoraverLogo";
import { Espora } from "@/components/Espora";
import { BlurIn } from "@/components/TextFx";
import { DifficultyIcon, PulseIcon, ShieldIcon } from "@/components/icons";

const COUNTS = ["3", "2", "1", "¡GRITA!"];
const STEP_MS = 850;
const CAPTURE_MS = 5000;
const NOISE_CAP = 40; // tope del suelo de ruido para no impedir el scoring
/** Red de seguridad: si nadie toca el claim, avanza solo (kiosk sin atascos). */
const CLAIM_SAFETY_MS = 75_000;
/** Si activar el micrófono tarda más que esto, se avisa en pantalla. */
const SLOW_LOADING_MS = 3000;
/**
 * Historial mínimo del piso de ruido para fijarlo al terminar la calibración.
 * Tras un reinicio del micrófono el historial se vacía: la calibración se
 * alarga hasta tener muestras suficientes (no cambia NOISE_CAP ni la fórmula).
 */
const MIN_FLOOR_HISTORY_MS = 1500;
/** Tope de esa espera extra: si el historial no crece, se sigue con lo que haya. */
const MAX_EXTRA_CALIBRATION_MS = 4000;
/** Cada cuánto se vuelve a mirar el historial durante la espera extra. */
const CALIBRATION_POLL_MS = 100;

type Phase = "loading" | "calibrating" | "countdown" | "capture" | "claim";

/** Temporizador de captura como barra segmentada (instrumento). */
function CaptureTimer() {
  const [progress, setProgress] = useState(1);
  useEffect(() => {
    const startAt = performance.now();
    const id = setInterval(() => {
      const t = Math.min(1, (performance.now() - startAt) / CAPTURE_MS);
      setProgress(1 - t);
      if (t >= 1) clearInterval(id);
    }, 100);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="absolute inset-x-6 top-6 z-30">
      <SegmentedBar
        progress={progress}
        segments={32}
        color="var(--color-accent)"
        heightClass="h-2"
      />
    </div>
  );
}

export default function PlayPage() {
  const router = useRouter();
  const reduce = useReducedMotion();

  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");

  // Motor de audio compartido: el micrófono se abre una vez y se reutiliza.
  // Fuera de la captura solo se re-renderiza cuando cambia el estado o el
  // mensaje de error (no 30 veces por segundo).
  const status = useAudioEngineSelector((s) => s.status);
  const errorMessage = useAudioEngineSelector((s) => s.errorMessage);
  // En la captura, cada snapshot nuevo (~30 Hz) dispara el cálculo del pico.
  const snapshot = useAudioEngineSelector((s) =>
    phase === "capture" ? s : null,
  );
  // Nivel de juego: ventana de 250 ms con filtro de voz (no el RMS crudo).
  const level = snapshot?.level ?? 0;
  const [countIndex, setCountIndex] = useState(0);
  const [slowLoading, setSlowLoading] = useState(false);
  // Sube con cada «Reintentar» para reiniciar el aviso de carga lenta.
  const [attempt, setAttempt] = useState(0);

  const noiseFloorRef = useRef(0);
  const peakRef = useRef(0);
  const dipsRef = useRef(0);
  const belowSinceRef = useRef<number | null>(null);
  const dipCountedRef = useRef(false);

  // Volumen real → efectivo (resta ruido ambiente) → escala de dificultad.
  const curveScaled = (raw: number): number => {
    if (!difficulty) return 0;
    const nf = noiseFloorRef.current;
    const eff = nf >= 100 ? 0 : Math.max(0, ((raw - nf) / (100 - nf)) * 100);
    return applyCurve(difficulty.id, eff);
  };

  // Carga la dificultad y arranca el motor (start() es idempotente).
  // Al desmontar NO se llama stop(): el micrófono queda abierto para la
  // siguiente partida. Solo se descongela el piso de ruido.
  useEffect(() => {
    const id = loadDifficulty();
    if (!id) {
      router.replace("/difficulty");
      return;
    }
    setDifficulty(getDifficulty(id));
    void audioEngine.start();
    return () => audioEngine.setCapturing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cuando el micrófono está listo, empieza la calibración. Si el motor se
  // recupera solo (vuelve a "active") estando en la pantalla de error, el
  // flujo sigue desde aquí.
  useEffect(() => {
    if (status === "active" && phase === "loading") setPhase("calibrating");
  }, [status, phase]);

  // Si el micrófono deja de estar activo (error, desconexión, reinicio) en
  // calibración, cuenta regresiva o captura, la partida se anula: NO se guarda
  // una medición hecha con el micrófono muerto. Vuelve a "loading" para
  // mostrar el error y recalibrar cuando se recupere. En el claim ya no importa.
  useEffect(() => {
    if (status === "active") return;
    if (phase === "calibrating" || phase === "countdown" || phase === "capture") {
      audioEngine.setCapturing(false);
      setPhase("loading");
    }
  }, [status, phase]);

  // Aviso de carga lenta: si activar el micrófono tarda más de 3 s.
  useEffect(() => {
    if (phase !== "loading") return;
    const t = setTimeout(() => setSlowLoading(true), SLOW_LOADING_MS);
    return () => {
      clearTimeout(t);
      setSlowLoading(false);
    };
  }, [phase, attempt]);

  // Calibración: dura difficulty.calibrationMs. El piso de ruido lo mide el
  // motor de forma continua (percentil de los últimos segundos); al terminar
  // se fija con el mismo tope NOISE_CAP de siempre → countdown. Si el
  // historial del piso es corto (micrófono recién abierto), se espera un poco
  // más para no fijar un piso de 0 con pocas muestras.
  useEffect(() => {
    if (phase !== "calibrating" || !difficulty) return;
    const startedAt = performance.now();
    let t: ReturnType<typeof setTimeout>;
    const finish = (): void => {
      const s = audioEngine.getSnapshot();
      const extra = performance.now() - startedAt - difficulty.calibrationMs;
      if (
        s.floorHistoryMs < MIN_FLOOR_HISTORY_MS &&
        extra < MAX_EXTRA_CALIBRATION_MS
      ) {
        t = setTimeout(finish, CALIBRATION_POLL_MS);
        return;
      }
      noiseFloorRef.current = Math.min(NOISE_CAP, s.noiseFloor);
      setPhase("countdown");
    };
    t = setTimeout(finish, difficulty.calibrationMs);
    return () => clearTimeout(t);
  }, [phase, difficulty]);

  // Countdown → captura. Desde la cuenta regresiva el piso queda congelado.
  useEffect(() => {
    if (phase !== "countdown") return;
    audioEngine.setCapturing(true);
    const timers: ReturnType<typeof setTimeout>[] = [];
    COUNTS.forEach((_, i) => {
      timers.push(
        setTimeout(() => {
          setCountIndex(i);
          if (i < COUNTS.length - 1) sfxCountBeep();
          else sfxGo();
        }, i * STEP_MS),
      );
    });
    timers.push(
      setTimeout(() => {
        peakRef.current = 0;
        dipsRef.current = 0;
        belowSinceRef.current = null;
        dipCountedRef.current = false;
        setPhase("capture");
      }, COUNTS.length * STEP_MS),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  // Captura: actualiza pico y detecta caídas (penalización en difícil).
  // Se ejecuta con cada snapshot del motor (~30 Hz).
  useEffect(() => {
    if (phase !== "capture" || !difficulty) return;
    const s = curveScaled(level);
    if (s > peakRef.current) peakRef.current = s;

    if (difficulty.penalizeDips) {
      const margin = 18;
      if (s >= peakRef.current - margin) {
        belowSinceRef.current = null;
        dipCountedRef.current = false;
      } else {
        const now = performance.now();
        if (belowSinceRef.current === null) {
          belowSinceRef.current = now;
        } else if (now - belowSinceRef.current >= 100 && !dipCountedRef.current) {
          dipsRef.current += 1;
          dipCountedRef.current = true;
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, phase, difficulty]);

  // Fin de captura: calcula score final, refuerza el claim y navega.
  useEffect(() => {
    if (phase !== "capture" || !difficulty) return;
    const t = setTimeout(() => {
      const rawPeak = peakRef.current;
      const penalty = difficulty.penalizeDips
        ? Math.min(dipsRef.current * 4, rawPeak * 0.5)
        : 0;
      const finalRaw = Math.max(0, rawPeak - penalty);
      const level = getLevelForScale(difficulty, finalRaw);
      const score = Math.round(finalRaw * difficulty.scoreMultiplier);
      saveRun({
        rawScore: Math.round(finalRaw),
        score,
        level: level.id,
        difficulty: difficulty.id,
      });
      // Fin de la partida: el piso de ruido vuelve a medirse (sin stop()).
      audioEngine.setCapturing(false);
      sfxCaptureEnd();
      setPhase("claim");
    }, CAPTURE_MS);
    return () => clearTimeout(t);
  }, [phase, difficulty]);

  // El claim queda en pantalla hasta que alguien lo toca; el timeout es
  // solo una red de seguridad para que el tótem nunca quede atascado.
  useEffect(() => {
    if (phase !== "claim") return;
    const t = setTimeout(() => router.push("/result"), CLAIM_SAFETY_MS);
    return () => clearTimeout(t);
  }, [phase, router]);

  const goToResult = (): void => {
    sfxTap();
    router.push("/result");
  };

  const retry = (): void => {
    sfxTap();
    setAttempt((n) => n + 1);
    setPhase("loading");
    void audioEngine.restart();
  };

  // El error solo se muestra antes de jugar (loading/calibrating).
  const showError =
    status === "error" && (phase === "loading" || phase === "calibrating");

  if (showError) {
    return (
      <main className="flex h-dvh w-full flex-col items-center justify-center gap-8 px-8 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white bg-white/10 text-white">
          <PulseIcon className="h-9 w-9" />
        </span>
        <h1 className="font-display max-w-2xl text-4xl text-white md:text-5xl">
          No pudimos activar el micrófono
        </h1>
        {errorMessage && (
          <p className="max-w-xl text-lg text-white md:text-xl">
            {errorMessage}
          </p>
        )}
        <div className="mt-2 flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={retry}
            className="font-display cursor-pointer rounded-full bg-white px-12 py-5 text-2xl text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] transition-transform duration-200 active:scale-95"
          >
            Reintentar
          </button>
          <button
            type="button"
            onClick={() => {
              sfxTap();
              router.push("/");
            }}
            className="cursor-pointer rounded-full border-2 border-white/80 bg-white/10 px-8 py-3 text-base font-semibold uppercase tracking-widest text-white transition-colors duration-200 hover:bg-white/20"
          >
            Volver al inicio
          </button>
        </div>
      </main>
    );
  }

  if (!difficulty) return <main className="h-dvh w-full" />;

  const scaled = curveScaled(level);
  const isLastCount = countIndex === COUNTS.length - 1;

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      {/* Badge de dificultad (pill sobrio, blanco sobre el teal de marca) */}
      <div className="absolute left-1/2 top-14 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-white/60 bg-white/15 px-5 py-2 text-white">
        <DifficultyIcon difficultyId={difficulty.id} className="h-5 w-5" />
        <span className="text-sm font-semibold uppercase tracking-[0.25em]">
          {difficulty.name}
        </span>
      </div>

      <AnimatePresence mode="wait">
        {phase === "loading" || phase === "calibrating" ? (
          <motion.section
            key={phase}
            className="absolute inset-0 flex flex-col items-center justify-center gap-7 px-8 text-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* Pulso clínico: activando micrófono / preparando la medición */}
            <div className="relative flex h-28 w-28 items-center justify-center">
              {/* Anillos en bucle: se omiten con prefers-reduced-motion */}
              {!reduce && (
                <>
                  <motion.span
                    aria-hidden
                    className="absolute inset-0 rounded-full border-2 border-white/50"
                    animate={{ scale: [1, 1.45], opacity: [0.6, 0] }}
                    transition={{
                      duration: 1.6,
                      repeat: Infinity,
                      ease: "easeOut",
                    }}
                  />
                  <motion.span
                    aria-hidden
                    className="absolute inset-0 rounded-full border-2 border-white/50"
                    animate={{ scale: [1, 1.45], opacity: [0.6, 0] }}
                    transition={{
                      duration: 1.6,
                      delay: 0.8,
                      repeat: Infinity,
                      ease: "easeOut",
                    }}
                  />
                </>
              )}
              <span className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-white bg-white/10 text-white">
                <PulseIcon className="h-9 w-9" />
              </span>
            </div>

            {phase === "loading" ? (
              <>
                <h2 className="font-display text-3xl text-white md:text-4xl">
                  Activando micrófono…
                </h2>
                {slowLoading && (
                  <p className="max-w-md text-base text-white/90 md:text-lg">
                    Esto está tardando más de lo normal. Si ves una ventana
                    pidiendo el micrófono, toca «Permitir».
                  </p>
                )}
              </>
            ) : (
              <>
                <h2 className="font-display text-3xl text-white md:text-4xl">
                  Prepárate
                </h2>
                <p className="max-w-md text-base text-white md:text-lg">
                  Acércate al micrófono, a un palmo de la boca.
                </p>
              </>
            )}
          </motion.section>
        ) : phase === "countdown" ? (
          <motion.section
            key="countdown"
            className="absolute inset-0 flex items-center justify-center"
            exit={{ opacity: 0, scale: 1.12 }}
            transition={{ duration: 0.3 }}
          >
            <AnimatePresence mode="wait">
              <motion.span
                key={countIndex}
                className={`${isLastCount ? "font-display" : "font-score"} text-white`}
                style={{
                  // «¡GRITA!» es una palabra: más pequeña que los dígitos para
                  // que quepa en los 1080 px del tótem con Tondu.
                  fontSize: isLastCount
                    ? "clamp(5rem, 17vw, 13rem)"
                    : "clamp(7rem, 26vw, 20rem)",
                  lineHeight: 1,
                  textShadow: "0 10px 40px rgba(0,0,0,0.25)",
                }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.7 }}
                animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
                transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
              >
                {COUNTS[countIndex]}
              </motion.span>
            </AnimatePresence>
          </motion.section>
        ) : phase === "capture" ? (
          <motion.section
            key="capture"
            className="absolute inset-0"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <CaptureTimer />
            <GameMeter
              value={scaled}
              difficulty={difficulty}
              active
              analyser={audioEngine.getAnalyser()}
            />
          </motion.section>
        ) : (
          <motion.section
            key="claim"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45 }}
            className="absolute inset-0"
          >
            <button
              type="button"
              onClick={goToResult}
              aria-label="Tocar para ver tu resultado"
              className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-9 px-10 text-center"
            >
              {/* Espora oficial de Noraver, llena: el grito llegó al final */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
              >
                <Espora fill={1} color="#FFFFFF" className="h-28 w-auto portrait:h-36" />
              </motion.div>

              <NoraverLogo size="lg" />

              {/* Claim en tarjeta clara de marca (texto ink, acento teal) */}
              <div className="card-claro flex max-w-3xl items-center gap-5 rounded-3xl px-8 py-7">
                <ShieldIcon className="h-10 w-10 shrink-0 text-[var(--color-teal)]" />
                <h2 className="font-legal text-left text-[clamp(2rem,6vmin,4.2rem)] font-normal leading-tight text-[var(--color-ink)]">
                  <BlurIn text={BRAND.claim} delay={0.3} />
                </h2>
              </div>

              {/* Indicador de continuar: CTA blanco con pulso sutil de escala */}
              <motion.span
                className="font-display mt-4 rounded-full bg-white px-10 py-5 text-2xl text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)]"
                initial={{ opacity: 0 }}
                animate={
                  reduce ? { opacity: 1 } : { opacity: 1, scale: [1, 1.04, 1] }
                }
                transition={{
                  opacity: { delay: 1.1, duration: 0.4 },
                  scale: {
                    delay: 1.1,
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                }}
              >
                Toca para ver tu resultado
              </motion.span>
            </button>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
