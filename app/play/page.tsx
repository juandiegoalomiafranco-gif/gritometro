"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { sfxCaptureEnd, sfxCountBeep, sfxGo, sfxTap } from "@/lib/sfx";
import { MockupVariant } from "@/components/screens/MockupVariant";
import {
  crearArcoPotencia,
  type EstadoArco,
} from "@/components/screens/variantes/juego-arco";

/*
 * Juego · COPIA LITERAL del mockup aprobado «Arco de potencia»
 * (components/screens/variantes/juego-arco.js). La simulación del mockup se
 * reemplaza por los datos reales del micrófono: esta página llama a los mismos
 * hooks (reset, count, go, level, end, frame) con el nivel, el pico, los
 * puntos y el tiempo de la partida.
 */

const COUNTS = ["3", "2", "1", "¡GRITA!"];
const STEP_MS = 850;
const CAPTURE_MS = 5000;
const NOISE_CAP = 40; // tope del suelo de ruido para no impedir el scoring
/** Tiempo que se ve «¡TIEMPO!» antes de pasar al resultado. */
const END_HOLD_MS = 1800;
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

type Phase = "loading" | "calibrating" | "countdown" | "capture" | "end";

export default function PlayPage() {
  const router = useRouter();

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
  // Estado que lee el bucle de animación del arco (sin re-render).
  const scaledRef = useRef(0);
  const finalRef = useRef<number | null>(null);
  const captureStartRef = useRef(0);
  const phaseRef = useRef<Phase>("loading");
  phaseRef.current = phase;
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
        scaledRef.current = 0;
        finalRef.current = null;
        captureStartRef.current = performance.now();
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
    scaledRef.current = s;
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
      finalRef.current = finalRaw;
      const level = getLevelForScale(difficulty, finalRaw);
      const score = Math.round(finalRaw * difficulty.scoreMultiplier);
      saveRun({
        rawScore: Math.round(finalRaw),
        score,
        level: level.id,
        difficulty: difficulty.id,
        // Para el CRM: pico antes de la penalización y duración de la captura.
        pico: Math.min(100, Math.max(0, Math.round(rawPeak))),
        duracionMs: CAPTURE_MS,
      });
      // Fin de la partida: el piso de ruido vuelve a medirse (sin stop()).
      audioEngine.setCapturing(false);
      sfxCaptureEnd();
      setPhase("end");
    }, CAPTURE_MS);
    return () => clearTimeout(t);
  }, [phase, difficulty]);

  // Fin: «¡TIEMPO!» del mockup y pasa solo al resultado.
  useEffect(() => {
    if (phase !== "end") return;
    const t = setTimeout(() => router.push("/result"), END_HOLD_MS);
    return () => clearTimeout(t);
  }, [phase, router]);

  const retry = (): void => {
    sfxTap();
    setAttempt((n) => n + 1);
    setPhase("loading");
    void audioEngine.restart();
  };

  // El error solo se muestra antes de jugar (loading/calibrating).
  const showError =
    status === "error" && (phase === "loading" || phase === "calibrating");

  // Variante del mockup configurada con la dificultad real.
  const arco = useMemo(() => {
    if (!difficulty) return null;
    const nombre = { easy: "Fácil", medium: "Intermedio", hard: "Difícil" }[difficulty.id];
    return crearArcoPotencia({
      LV: difficulty.levels.map((l) => [l.name.toUpperCase(), l.min] as [string, number]),
      MULT: difficulty.scoreMultiplier,
      T_GAME: CAPTURE_MS / 1000,
      CHIP: `${nombre} · x${String(difficulty.scoreMultiplier).replace(".", ",")}`,
    });
  }, [difficulty]);

  // Cuenta regresiva → hooks del mockup (3, 2, 1 y «¡GRITA!»).
  useEffect(() => {
    if (!arco || phase !== "countdown") return;
    const h = arco.hooks();
    if (!h) return;
    if (countIndex < COUNTS.length - 1) h.count(3 - countIndex);
    else h.go(estadoBase(0));
  }, [arco, phase, countIndex]);

  // Bucle de animación: alimenta el arco con los datos reales en cada cuadro.
  useEffect(() => {
    if (!arco || showError) return;
    let raf = 0;
    let prev = performance.now();
    let lvl = 0;
    let ended = false;
    let started = false;
    const levelIndex = (peak: number): number => {
      let i = 0;
      difficulty?.levels.forEach((l, k) => {
        if (peak >= l.min) i = k;
      });
      return i;
    };
    const loop = (now: number): void => {
      const h = arco.hooks();
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;
      if (h && difficulty) {
        const ph = phaseRef.current;
        const st: EstadoArco = estadoBase(0);
        if (ph === "capture") {
          const g = Math.min(CAPTURE_MS / 1000, (now - captureStartRef.current) / 1000);
          const peak = peakRef.current;
          st.phase = "game";
          st.g = g;
          st.vol = scaledRef.current;
          st.peak = peak;
          st.pts = Math.round(peak * difficulty.scoreMultiplier);
          st.lvl = levelIndex(peak);
          st.left = CAPTURE_MS / 1000 - g;
          if (!started) {
            started = true;
            lvl = st.lvl;
          }
          if (st.lvl > lvl) {
            lvl = st.lvl;
            h.level(st.lvl, st);
          }
        } else if (ph === "end") {
          const peak = finalRef.current ?? peakRef.current;
          st.phase = "end";
          st.g = CAPTURE_MS / 1000;
          st.peak = peak;
          st.pts = Math.round(peak * difficulty.scoreMultiplier);
          st.lvl = levelIndex(peak);
          st.left = 0;
          if (!ended) {
            ended = true;
            h.end(st);
          }
        }
        h.frame(st, dt);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [arco, showError, difficulty]);

  if (showError) {
    return (
      <section className="screen" id="s-juego">
        <div className="eyebrow" style={{ position: "absolute", left: 0, right: 0, top: 232, textAlign: "center" }}>
          Micrófono
        </div>
        <h2 className="tondu" style={{ position: "absolute", left: 96, right: 96, top: 296, margin: 0, textAlign: "center", fontSize: 104 }}>
          No pudimos <span className="em">activarlo</span>
        </h2>
        {errorMessage && (
          <p className="neo" style={{ position: "absolute", left: 96, right: 96, top: 640, margin: 0, textAlign: "center", fontSize: 40, lineHeight: 1.35 }}>
            {errorMessage}
          </p>
        )}
        <button type="button" className="cta ghost" style={{ top: 1440 }} onClick={() => { sfxTap(); router.push("/"); }}>
          VOLVER AL INICIO
        </button>
        <button type="button" className="cta" style={{ top: 1600 }} onClick={retry}>
          REINTENTAR
        </button>
      </section>
    );
  }

  if (!difficulty || !arco) return <section className="screen" id="s-juego" />;

  const preparando = phase === "loading" || phase === "calibrating";

  return (
    <section className="screen" id="s-juego">
      <MockupVariant pantalla="juego" variante={arco.variante} />
      {/* Antes de la cuenta: el arco queda atenuado (como en el mockup) y se avisa qué pasa. */}
      {preparando && (
        <div style={{ position: "absolute", left: 96, right: 96, top: 744, textAlign: "center", pointerEvents: "none" }}>
          <div className="tondu" style={{ fontSize: 104 }}>
            {phase === "loading" ? "ACTIVANDO" : "PREPÁRATE"}
          </div>
          <p className="neo" style={{ margin: "32px 0 0", fontSize: 40, lineHeight: 1.35 }}>
            {phase === "loading"
              ? slowLoading
                ? "Está tardando más de lo normal. Si ves una ventana pidiendo el micrófono, toca «Permitir»."
                : "Encendiendo el micrófono…"
              : "Acércate al micrófono, a un palmo de la boca."}
          </p>
        </div>
      )}
    </section>
  );
}

/** Estado neutro del arco (antes de gritar). */
function estadoBase(g: number): EstadoArco {
  return { phase: "count", g, vol: 0, peak: 0, pts: 0, lvl: 0, left: CAPTURE_MS / 1000 };
}
