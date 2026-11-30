/**
 * Pruebas del DSP del Gritómetro. Se corren con `npm test`
 * (node --test, Node 24 ejecuta .ts por type stripping).
 *
 * Todas las señales se generan aquí con un PRNG con semilla: el resultado
 * es idéntico en cada corrida.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CLIP_HOLD_MS,
  CLIP_RATIO,
  ClipDetector,
  DB_FLOOR,
  DIGITAL_SILENCE_DBFS,
  NoiseFloorTracker,
  SENSITIVITY_MAX_DB,
  SENSITIVITY_MIN_DB,
  WINDOW_MS,
  WindowedLevel,
  clampSensitivity,
  clipRatio,
  dbfsToScale,
  meanSquare,
  msToDbfs,
  percentile,
} from "./dsp.ts";

// ---------------------------------------------------------------------------
// Utilidades de prueba
// ---------------------------------------------------------------------------

/** PRNG determinista (mulberry32). Devuelve números en [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normal estándar (Box-Muller) a partir de un PRNG uniforme. */
function gaussian(rand: () => number): () => number {
  return () => {
    const u1 = Math.max(rand(), 1e-12);
    const u2 = rand();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };
}

/** dBFS (RMS) → amplitud RMS lineal. */
function dbToRms(db: number): number {
  return Math.pow(10, db / 20);
}

function approx(actual: number, expected: number, tol: number, msg?: string): void {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ?? "valor"}: esperado ${expected} ± ${tol}, obtenido ${actual}`,
  );
}

// ---------------------------------------------------------------------------
// 1. Escala de juego
// ---------------------------------------------------------------------------

describe("dbfsToScale", () => {
  it("con sensibilidad 0 es la escala vieja (−60 → 0, 0 → 100, −30 → 50)", () => {
    assert.equal(dbfsToScale(-60), 0);
    assert.equal(dbfsToScale(0), 100);
    assert.equal(dbfsToScale(-30), 50);
    assert.equal(dbfsToScale(-45, 0), 25);
  });

  it("recorta fuera de rango", () => {
    assert.equal(dbfsToScale(-80), 0);
    assert.equal(dbfsToScale(-120), 0);
    assert.equal(dbfsToScale(6), 100);
    assert.equal(dbfsToScale(Number.NaN), 0);
  });

  it("sensibilidad +10 desplaza 10 dB", () => {
    assert.equal(dbfsToScale(-40, 10), dbfsToScale(-30, 0));
    assert.equal(dbfsToScale(-40, 10), 50);
    assert.equal(dbfsToScale(-20, -10), dbfsToScale(-30, 0));
    // La diferencia de escala por 10 dB es 100/6 puntos.
    approx(dbfsToScale(-35, 10) - dbfsToScale(-35, 0), 100 / 6, 1e-9, "desplazamiento");
  });

  it("la sensibilidad se limita a ±20 dB", () => {
    assert.equal(clampSensitivity(50), SENSITIVITY_MAX_DB);
    assert.equal(clampSensitivity(-50), SENSITIVITY_MIN_DB);
    assert.equal(clampSensitivity(Number.NaN), 0);
    assert.equal(clampSensitivity(7.5), 7.5);
    assert.equal(dbfsToScale(-60, 99), dbfsToScale(-60, 20));
  });
});

// ---------------------------------------------------------------------------
// 2. Energía y dBFS
// ---------------------------------------------------------------------------

describe("meanSquare / msToDbfs", () => {
  it("senoidal de amplitud 1 ≈ −3.01 dBFS", () => {
    const sr = 48_000;
    const buf = new Float32Array(sr); // 1 s, 1 kHz: número entero de ciclos
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.sin((2 * Math.PI * 1000 * i) / sr);
    }
    approx(meanSquare(buf), 0.5, 1e-6, "mean-square");
    approx(msToDbfs(meanSquare(buf)), -3.0103, 0.01, "dBFS");
  });

  it("silencio = −120 dBFS", () => {
    assert.equal(msToDbfs(meanSquare(new Float32Array(2048))), -120);
    assert.equal(msToDbfs(0), -120);
    assert.equal(msToDbfs(-1), -120);
    assert.equal(meanSquare([]), 0);
  });

  it("onda cuadrada de amplitud 1 = 0 dBFS", () => {
    const buf = Float32Array.from({ length: 1000 }, (_, i) => (i % 2 ? 1 : -1));
    assert.equal(msToDbfs(meanSquare(buf)), 0);
  });
});

// ---------------------------------------------------------------------------
// 3. Percentil
// ---------------------------------------------------------------------------

describe("percentile", () => {
  it("interpola linealmente", () => {
    assert.equal(percentile([1, 2, 3, 4], 0.5), 2.5);
    approx(percentile([10, 20, 30, 40, 50], 0.2), 18, 1e-9, "p20");
    approx(percentile([0, 10], 0.25), 2.5, 1e-9, "p25");
  });

  it("no depende del orden ni modifica la entrada", () => {
    const values = [40, 10, 30, 20];
    assert.equal(percentile(values, 0.5), 25);
    assert.deepEqual(values, [40, 10, 30, 20]);
  });

  it("casos borde", () => {
    assert.ok(Number.isNaN(percentile([], 0.5)));
    assert.equal(percentile([7], 0), 7);
    assert.equal(percentile([7], 1), 7);
    assert.equal(percentile([3, 1, 2], 0), 1);
    assert.equal(percentile([3, 1, 2], 1), 3);
    // p fuera de 0..1 se recorta
    assert.equal(percentile([3, 1, 2], -1), 1);
    assert.equal(percentile([3, 1, 2], 2), 3);
  });
});

// ---------------------------------------------------------------------------
// WindowedLevel básico
// ---------------------------------------------------------------------------

describe("WindowedLevel", () => {
  it("vacío = −120 y promedia energía, no dB", () => {
    const w = new WindowedLevel(100);
    assert.equal(w.dbfs(), -120);
    w.push(0.1, 0);
    w.push(0, 25);
    // promedio de energía (0.1 + 0) / 2 = 0.05 → −13.01 dBFS
    approx(w.dbfs(), 10 * Math.log10(0.05), 1e-9, "promedio");
  });

  it("descarta los bloques más viejos que la ventana", () => {
    const w = new WindowedLevel(100);
    w.push(1, 0);
    for (let t = 25; t <= 100; t += 25) w.push(0.01, t);
    // En t = 100 la ventana es (0, 100]: el bloque de t = 0 ya no cuenta.
    approx(w.dbfs(), -20, 1e-9, "ventana");
    w.reset();
    assert.equal(w.dbfs(), -120);
  });
});

// ---------------------------------------------------------------------------
// 4. Escenario de centro comercial
// ---------------------------------------------------------------------------

interface MallResult {
  clapPeak: number;
  shoutPeak: number;
  shoutMinSustained: number;
  shoutMaxSustained: number;
  floors: { t: number; floor: number; history: number }[];
}

const SR = 48_000;
const BLOCK_MS = 25;
const BLOCK = (SR * BLOCK_MS) / 1000; // 1200 muestras
const TOTAL_MS = 20_000;
const CLAP_START = 6_000;
const CLAP_MS = 30;
const SHOUT_START = 13_000;
const SHOUT_MS = 2_000;
const SHOUT_DB = -10;

/**
 * Simula 20 s de micrófono en un centro comercial:
 * - ruido ambiente gaussiano alrededor de −38 dBFS (oscila ±3 dB lento y
 *   ±1 dB de jitter por bloque: siempre dentro de ±4 dB),
 * - un aplauso de 30 ms con pico de −3 dBFS (ruido con envolvente
 *   exponencial, τ = 6 ms, como un aplauso real),
 * - un grito sostenido de 2 s a −10 dBFS RMS (senoidal de 320 Hz).
 * El piso de ruido solo recibe muestras fuera del grito, como en el motor.
 */
function runMall(withClap: boolean): MallResult {
  const ambientRand = mulberry32(12345);
  const ambientNoise = gaussian(mulberry32(987));
  const clapRand = mulberry32(4242);

  const level250 = new WindowedLevel();
  const floor = new NoiseFloorTracker();
  const buf = new Float32Array(BLOCK);

  const clapPeakAmp = Math.pow(10, -3 / 20);
  const shoutAmp = Math.SQRT2 * dbToRms(SHOUT_DB);
  const tau = 6;

  let clapPeak = -Infinity;
  let shoutPeak = -Infinity;
  let shoutMinSustained = Infinity;
  let shoutMaxSustained = -Infinity;
  const floors: MallResult["floors"] = [];

  for (let t0 = 0; t0 < TOTAL_MS; t0 += BLOCK_MS) {
    const level = -38 + 3 * Math.sin((2 * Math.PI * t0) / 2700) + (ambientRand() * 2 - 1);
    const sigma = dbToRms(level);

    for (let i = 0; i < BLOCK; i += 1) {
      const tMs = t0 + (i * 1000) / SR;
      let x = sigma * ambientNoise();
      if (withClap && tMs >= CLAP_START && tMs < CLAP_START + CLAP_MS) {
        const sign = clapRand() < 0.5 ? -1 : 1;
        x += sign * clapPeakAmp * Math.exp(-(tMs - CLAP_START) / tau);
      }
      if (tMs >= SHOUT_START && tMs < SHOUT_START + SHOUT_MS) {
        x += shoutAmp * Math.sin((2 * Math.PI * 320 * tMs) / 1000);
      }
      buf[i] = x;
    }

    // El bloque termina en t = t0 + 25 ms.
    const t = t0 + BLOCK_MS;
    level250.push(meanSquare(buf), t);
    const w = level250.dbfs();

    if (t > CLAP_START && t <= CLAP_START + WINDOW_MS + BLOCK_MS) {
      clapPeak = Math.max(clapPeak, w);
    }
    const inShout = t > SHOUT_START && t <= SHOUT_START + SHOUT_MS;
    if (inShout) {
      shoutPeak = Math.max(shoutPeak, w);
      if (t >= SHOUT_START + WINDOW_MS) {
        shoutMinSustained = Math.min(shoutMinSustained, w);
        shoutMaxSustained = Math.max(shoutMaxSustained, w);
      }
    } else {
      // Fuera del grito («capturing» = false). Justo después del grito la
      // ventana todavía contiene su cola: el percentil debe aguantarlo.
      floor.push(w, t);
    }
    floors.push({ t, floor: floor.floorDbfs(), history: floor.historyMs() });
  }

  return { clapPeak, shoutPeak, shoutMinSustained, shoutMaxSustained, floors };
}

describe("escenario centro comercial", () => {
  const withClap = runMall(true);
  const noClap = runMall(false);

  it("el aplauso queda al menos 8 dB por debajo del grito", () => {
    assert.ok(
      withClap.shoutPeak - withClap.clapPeak >= 8,
      `aplauso ${withClap.clapPeak.toFixed(2)} dBFS vs grito ${withClap.shoutPeak.toFixed(2)} dBFS`,
    );
  });

  it("el grito sostenido mide ≈ −10 dBFS tras 250 ms", () => {
    approx(withClap.shoutPeak, SHOUT_DB, 1.5, "pico del grito");
    approx(withClap.shoutMinSustained, SHOUT_DB, 1.5, "mínimo sostenido");
    approx(withClap.shoutMaxSustained, SHOUT_DB, 1.5, "máximo sostenido");
  });

  it("el piso de ruido queda entre −44 y −36 dBFS", () => {
    for (const f of withClap.floors) {
      if (f.history < 1000) continue; // primer segundo: poco historial
      assert.ok(
        f.floor >= -44 && f.floor <= -36,
        `piso ${f.floor.toFixed(2)} dBFS en t=${f.t} ms`,
      );
    }
    // Al final hay historial completo (10 s, muestreado cada 100 ms).
    const last = withClap.floors[withClap.floors.length - 1];
    assert.ok(last.history >= 9_800 && last.history <= 10_000, `historial ${last.history}`);
  });

  it("el aplauso no sube el piso más de 3 dB", () => {
    let maxRise = -Infinity;
    for (let i = 0; i < withClap.floors.length; i += 1) {
      const a = withClap.floors[i];
      const b = noClap.floors[i];
      if (a.t < CLAP_START) continue;
      maxRise = Math.max(maxRise, a.floor - b.floor);
    }
    assert.ok(maxRise <= 3, `el piso subió ${maxRise.toFixed(2)} dB por el aplauso`);

    // Y respecto al piso justo antes del aplauso.
    const before = withClap.floors.find((f) => f.t === CLAP_START)!.floor;
    const afterMax = Math.max(
      ...withClap.floors
        .filter((f) => f.t > CLAP_START && f.t < SHOUT_START)
        .map((f) => f.floor),
    );
    assert.ok(
      afterMax - before <= 3,
      `antes ${before.toFixed(2)} dBFS, máximo después ${afterMax.toFixed(2)} dBFS`,
    );
  });
});

// ---------------------------------------------------------------------------
// 5. NoiseFloorTracker: historial y muestreo
// ---------------------------------------------------------------------------

describe("NoiseFloorTracker", () => {
  it("vacío devuelve DB_FLOOR y historial 0", () => {
    const f = new NoiseFloorTracker();
    assert.equal(f.floorDbfs(), DB_FLOOR);
    assert.equal(f.historyMs(), 0);
  });

  it("respeta sampleMs (ignora muestras demasiado seguidas)", () => {
    const f = new NoiseFloorTracker(1000, 100, 0.2);
    f.push(-40, 0);
    assert.equal(f.historyMs(), 0); // una sola muestra
    f.push(-5, 50); // ignorada: llegó 50 ms después
    f.push(-5, 99); // ignorada
    assert.equal(f.floorDbfs(), -40);
    assert.equal(f.historyMs(), 0);
    f.push(-40, 100);
    assert.equal(f.historyMs(), 100);
    assert.equal(f.floorDbfs(), -40);
  });

  it("descarta muestras más viejas que historyMs", () => {
    const f = new NoiseFloorTracker(1000, 100, 0.2);
    for (let t = 0; t < 1000; t += 100) f.push(-20, t); // 0..900
    assert.equal(f.floorDbfs(), -20);
    assert.equal(f.historyMs(), 900);
    for (let t = 1000; t <= 2000; t += 100) f.push(-50, t); // 1000..2000
    // Se queda [1000, 2000]: solo −50.
    assert.equal(f.floorDbfs(), -50);
    assert.equal(f.historyMs(), 1000);
  });

  it("usa el percentil 20 del historial", () => {
    const f = new NoiseFloorTracker(10_000, 100, 0.2);
    const values = [-50, -48, -46, -44, -42, -40, -38, -36, -34, -10];
    values.forEach((v, i) => f.push(v, i * 100));
    approx(f.floorDbfs(), percentile(values, 0.2), 1e-9, "p20");
    approx(f.floorDbfs(), -46.4, 1e-9, "p20 numérico"); // pos 1.8 → −48 + 0.8·2
  });

  it("reset borra el historial", () => {
    const f = new NoiseFloorTracker();
    f.push(-30, 0);
    f.push(-30, 200);
    f.reset();
    assert.equal(f.floorDbfs(), DB_FLOOR);
    assert.equal(f.historyMs(), 0);
    f.push(-25, 210); // tras reset no hay límite de muestreo pendiente
    assert.equal(f.floorDbfs(), -25);
  });
});

// ---------------------------------------------------------------------------
// 6. Saturación
// ---------------------------------------------------------------------------

describe("clipRatio / ClipDetector", () => {
  it("clipRatio cuenta muestras con |x| >= umbral", () => {
    const buf = new Float32Array(1000);
    buf[10] = 0.99;
    buf[20] = -1;
    assert.equal(clipRatio(buf), 0.002);
    assert.equal(clipRatio(buf, 1), 0.001);
    assert.equal(clipRatio([]), 0);
  });

  it("se activa con ratio alto y se apaga tras holdMs", () => {
    // Senoidal de amplitud 1.5 recortada a ±1 (micrófono saturado).
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i += 1) {
      buf[i] = Math.max(-1, Math.min(1, 1.5 * Math.sin((2 * Math.PI * 440 * i) / 48_000)));
    }
    const ratio = clipRatio(buf);
    assert.ok(ratio > 0.3, `ratio ${ratio}`);

    const c = new ClipDetector();
    assert.equal(c.clipping(0), false);
    c.push(ratio, 1000);
    assert.equal(c.clipping(1000), true);
    assert.equal(c.clipping(1000 + CLIP_HOLD_MS - 1), true);
    assert.equal(c.clipping(1000 + CLIP_HOLD_MS), false);
  });

  it("un ratio bajo no activa, y un nuevo clip renueva el tiempo", () => {
    const c = new ClipDetector(2000, CLIP_RATIO);
    c.push(CLIP_RATIO / 2, 0);
    assert.equal(c.clipping(0), false);
    c.push(0.5, 100);
    c.push(0, 1500); // bloque limpio: no apaga el aviso
    assert.equal(c.clipping(2000), true);
    c.push(0.5, 2000);
    assert.equal(c.clipping(3500), true);
    assert.equal(c.clipping(4000), false);
    c.reset();
    assert.equal(c.clipping(2001), false);
  });
});

// ---------------------------------------------------------------------------
// 7. Lectura como la hace el motor: bloques de 2048 muestras solapados
// ---------------------------------------------------------------------------

const ENGINE_FFT = 2048;
const ENGINE_TICK_MS = 25;
/** Calentamiento del piso tras armar el grafo (igual que el motor). */
const ENGINE_WARMUP_MS = 500;

interface SignalSpec {
  totalMs: number;
  /** Ruido ambiente en dBFS RMS. */
  ambientDb: number;
  /** Tramos de silencio digital exacto (ceros) [inicio, fin) en ms. */
  zeros?: [number, number][];
  clapAt?: number;
  shout?: [number, number];
}

/** Señal continua a 48 kHz (ambiente gaussiano + aplauso + grito + ceros). */
function makeSignal(spec: SignalSpec): Float32Array {
  const n = Math.round((spec.totalMs * SR) / 1000);
  const buf = new Float32Array(n);
  const noise = gaussian(mulberry32(777));
  const clapRand = mulberry32(31337);
  const sigma = dbToRms(spec.ambientDb);
  const clapAmp = Math.pow(10, -3 / 20);
  const shoutAmp = Math.SQRT2 * dbToRms(SHOUT_DB);
  for (let i = 0; i < n; i += 1) {
    const tMs = (i * 1000) / SR;
    if (spec.zeros?.some(([a, b]) => tMs >= a && tMs < b)) continue;
    let x = sigma * noise();
    if (spec.clapAt !== undefined && tMs >= spec.clapAt && tMs < spec.clapAt + CLAP_MS) {
      const sign = clapRand() < 0.5 ? -1 : 1;
      x += sign * clapAmp * Math.exp(-(tMs - spec.clapAt) / 6);
    }
    if (spec.shout && tMs >= spec.shout[0] && tMs < spec.shout[1]) {
      x += shoutAmp * Math.sin((2 * Math.PI * 320 * tMs) / 1000);
    }
    buf[i] = x;
  }
  return buf;
}

/**
 * Recorre la señal como el motor: en cada tick lee las últimas 2048
 * muestras (solapadas entre ticks) y alimenta la ventana; el piso aplica las
 * mismas reglas del motor (calentamiento y descarte de silencio digital)
 * salvo que `naiveFloor` las desactive.
 */
function runEngine(
  signal: Float32Array,
  opts: { jitterMs?: number; naiveFloor?: boolean; capture?: [number, number] } = {},
): { t: number; w: number; floor: number; history: number }[] {
  const rand = mulberry32(2024);
  const level = new WindowedLevel();
  const floor = new NoiseFloorTracker();
  const out: { t: number; w: number; floor: number; history: number }[] = [];
  const totalMs = (signal.length * 1000) / SR;
  let t = ENGINE_TICK_MS;
  while (t <= totalMs) {
    const end = Math.round((t * SR) / 1000);
    const block = signal.subarray(Math.max(0, end - ENGINE_FFT), end);
    // Antes de tener 2048 muestras el analyser rellena con ceros.
    const padded = new Float32Array(ENGINE_FFT);
    padded.set(block, ENGINE_FFT - block.length);
    level.push(meanSquare(padded), t);
    const w = level.dbfs();
    const capturing = opts.capture !== undefined && t >= opts.capture[0] && t < opts.capture[1];
    if (!capturing) {
      if (opts.naiveFloor) floor.push(w, t);
      else if (t >= ENGINE_WARMUP_MS && w > DIGITAL_SILENCE_DBFS) floor.push(w, t);
    }
    out.push({ t, w, floor: floor.floorDbfs(), history: floor.historyMs() });
    t += ENGINE_TICK_MS + (opts.jitterMs ? rand() * opts.jitterMs : 0);
  }
  return out;
}

describe("lectura del motor (2048 muestras cada 25 ms)", () => {
  const signal = makeSignal({
    totalMs: 8000,
    ambientDb: -38,
    clapAt: 2000,
    shout: [5000, 7000],
  });

  for (const jitterMs of [0, 75]) {
    it(`grito ≈ −10 dBFS y aplauso ≥ 7 dB por debajo (jitter ${jitterMs} ms)`, () => {
      const r = runEngine(signal, { jitterMs, capture: [5000, 7000] });
      const clap = Math.max(...r.filter((x) => x.t > 2000 && x.t < 2400).map((x) => x.w));
      const sustained = r.filter((x) => x.t >= 5000 + WINDOW_MS + 50 && x.t < 7000);
      for (const x of sustained) approx(x.w, SHOUT_DB, 1.5, `grito en t=${x.t.toFixed(0)}`);
      const shout = Math.max(...sustained.map((x) => x.w));
      assert.ok(
        shout - clap >= 7,
        `aplauso ${clap.toFixed(2)} dBFS vs grito ${shout.toFixed(2)} dBFS`,
      );
    });
  }

  it("con 300 ms de ceros al abrir, el piso no cae a silencio", () => {
    const opened = makeSignal({ totalMs: 4000, ambientDb: -38, zeros: [[0, 300]] });
    const r = runEngine(opened);
    // /play espera ≥ 1500 ms de historial antes de fijar el piso.
    const ready = r.find((x) => x.history >= 1500)!;
    assert.ok(ready, "nunca se juntó historial");
    approx(ready.floor, -38, 4, "piso con historial suficiente");
    // Sin las reglas del motor el mismo arranque daba un piso de silencio.
    const naive = runEngine(opened, { naiveFloor: true }).find((x) => x.t >= 1000)!;
    assert.ok(naive.floor < -50, `piso ingenuo ${naive.floor.toFixed(2)}`);
  });

  it("3 s de pista muteada (ceros) no hunden el piso", () => {
    const muted = makeSignal({ totalMs: 12_000, ambientDb: -38, zeros: [[4000, 7000]] });
    const r = runEngine(muted);
    for (const x of r) {
      if (x.history < 1000) continue;
      approx(x.floor, -38, 4, `piso en t=${x.t.toFixed(0)}`);
    }
  });
});
