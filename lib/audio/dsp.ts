/**
 * Procesamiento de señal puro del Gritómetro (F2).
 *
 * Este módulo NO toca el DOM, ni Web Audio, ni imports con "@/": se puede
 * probar en Node (`npm test`) con señales sintéticas. El motor
 * (`lib/audio/engine.ts`) le pasa bloques de muestras y tiempos en ms.
 *
 * Nota: Node ejecuta este archivo con "type stripping", así que aquí no hay
 * enums, namespaces ni parameter properties (los campos se declaran a mano).
 */

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

/** dBFS que corresponde a 0 en la escala de juego (igual que la escala vieja). */
export const DB_FLOOR = -60;
/** dBFS que corresponde a 100 en la escala de juego. */
export const DB_CEIL = 0;

/** Duración de la ventana de nivel: un aplauso corto no llena la ventana. */
export const WINDOW_MS = 250;
/** Historial que se usa para el piso de ruido. */
export const FLOOR_HISTORY_MS = 10_000;
/** Como máximo una muestra del piso de ruido cada este tiempo. */
export const FLOOR_SAMPLE_MS = 100;
/** Percentil del historial que se toma como piso de ruido (0..1). */
export const FLOOR_PERCENTILE = 0.2;

/** Valor absoluto a partir del cual una muestra se considera saturada. */
export const CLIP_THRESHOLD = 0.98;
/** Fracción mínima de muestras saturadas en un bloque para marcar clipping. */
export const CLIP_RATIO = 0.002;
/** Tiempo que el aviso de clipping se mantiene encendido. */
export const CLIP_HOLD_MS = 2000;

/** Filtro de voz: pasa altos (quita retumbe, aire acondicionado, pasos). */
export const VOICE_HIGHPASS_HZ = 150;
/** Filtro de voz: pasa bajos (quita siseos y golpes muy agudos). */
export const VOICE_LOWPASS_HZ = 4000;

/** Rango permitido para la sensibilidad que ajusta el staff. */
export const SENSITIVITY_MIN_DB = -20;
export const SENSITIVITY_MAX_DB = 20;

/**
 * Por debajo de este nivel la señal es silencio digital (ceros del analyser al
 * arrancar, pista muteada por otra app), no ruido real: un micrófono abierto
 * en un centro comercial nunca baja tanto. Esas muestras no entran al piso.
 */
export const DIGITAL_SILENCE_DBFS = -100;

/** dBFS que se devuelve para silencio absoluto (evita -Infinity). */
const SILENCE_DBFS = -120;

// ---------------------------------------------------------------------------
// Funciones puras
// ---------------------------------------------------------------------------

/** Media de los cuadrados del bloque (energía media). Bloque vacío → 0. */
export function meanSquare(buf: ArrayLike<number>): number {
  const n = buf.length;
  if (n === 0) return 0;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const x = buf[i];
    sum += x * x;
  }
  return sum / n;
}

/** Mean-square → dBFS (10·log10). Silencio o valor inválido → −120. */
export function msToDbfs(ms: number): number {
  if (!(ms > 0)) return SILENCE_DBFS;
  return 10 * Math.log10(ms);
}

/** Limita la sensibilidad al rango permitido. NaN → 0. */
export function clampSensitivity(db: number): number {
  if (!Number.isFinite(db)) {
    if (db === Infinity) return SENSITIVITY_MAX_DB;
    if (db === -Infinity) return SENSITIVITY_MIN_DB;
    return 0;
  }
  return Math.min(SENSITIVITY_MAX_DB, Math.max(SENSITIVITY_MIN_DB, db));
}

/**
 * dBFS → escala de juego 0..100. Con sensibilidad 0 es EXACTAMENTE la escala
 * vieja de `useAudioAnalyser` (−60 dBFS → 0, 0 dBFS → 100). La sensibilidad
 * suma dB antes de mapear (+10 hace que todo suene 10 dB más fuerte).
 */
export function dbfsToScale(dbfs: number, sensitivityDb = 0): number {
  if (Number.isNaN(dbfs)) return 0;
  const sens = clampSensitivity(sensitivityDb);
  const scaled = ((dbfs + sens - DB_FLOOR) / (DB_CEIL - DB_FLOOR)) * 100;
  return Math.min(100, Math.max(0, scaled));
}

/** Fracción (0..1) de muestras con |x| >= threshold. Bloque vacío → 0. */
export function clipRatio(
  buf: ArrayLike<number>,
  threshold: number = CLIP_THRESHOLD,
): number {
  const n = buf.length;
  if (n === 0) return 0;
  let count = 0;
  for (let i = 0; i < n; i += 1) {
    const x = buf[i];
    if (x >= threshold || x <= -threshold) count += 1;
  }
  return count / n;
}

/**
 * Percentil p (0..1) con interpolación lineal entre los valores ordenados
 * (mismo método que el "R-7" de Excel/NumPy). Lista vacía → NaN.
 * No modifica el arreglo recibido.
 */
export function percentile(values: readonly number[], p: number): number {
  const n = values.length;
  if (n === 0) return NaN;
  const sorted = values.slice().sort((a, b) => a - b);
  if (n === 1) return sorted[0];
  const q = Number.isNaN(p) ? 0 : Math.min(1, Math.max(0, p));
  const pos = q * (n - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(n - 1, lo + 1);
  const frac = pos - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}

// ---------------------------------------------------------------------------
// Cola circular de (valor, tiempo) que crece si hace falta.
// Evita asignar memoria en cada bloque (el motor empuja cada 25 ms).
// ---------------------------------------------------------------------------

class TimedRing {
  values: Float64Array;
  times: Float64Array;
  head: number;
  size: number;

  constructor(capacity: number) {
    const cap = Math.max(4, Math.ceil(capacity));
    this.values = new Float64Array(cap);
    this.times = new Float64Array(cap);
    this.head = 0;
    this.size = 0;
  }

  /** Índice físico del elemento lógico i (0 = el más viejo). */
  idx(i: number): number {
    return (this.head + i) % this.values.length;
  }

  push(value: number, t: number): void {
    if (this.size === this.values.length) this.grow();
    const i = this.idx(this.size);
    this.values[i] = value;
    this.times[i] = t;
    this.size += 1;
  }

  /** Quita del frente todo lo que tenga tiempo <= limit. */
  dropUntil(limit: number): void {
    while (this.size > 0 && this.times[this.head] <= limit) {
      this.head = (this.head + 1) % this.values.length;
      this.size -= 1;
    }
  }

  /** Quita del frente todo lo que tenga tiempo < limit (estricto). */
  dropBefore(limit: number): void {
    while (this.size > 0 && this.times[this.head] < limit) {
      this.head = (this.head + 1) % this.values.length;
      this.size -= 1;
    }
  }

  firstTime(): number {
    return this.times[this.head];
  }

  lastTime(): number {
    return this.times[this.idx(this.size - 1)];
  }

  clear(): void {
    this.head = 0;
    this.size = 0;
  }

  private grow(): void {
    const cap = this.values.length * 2;
    const values = new Float64Array(cap);
    const times = new Float64Array(cap);
    for (let i = 0; i < this.size; i += 1) {
      const j = this.idx(i);
      values[i] = this.values[j];
      times[i] = this.times[j];
    }
    this.values = values;
    this.times = times;
    this.head = 0;
  }
}

// ---------------------------------------------------------------------------
// Nivel en ventana deslizante
// ---------------------------------------------------------------------------

/**
 * Promedia la energía (mean-square) de los bloques de los últimos `windowMs`
 * y la devuelve en dBFS. Un golpe corto (aplauso, portazo) se diluye en la
 * ventana; un grito sostenido la llena y da su nivel real.
 */
export class WindowedLevel {
  private readonly windowMs: number;
  private readonly ring: TimedRing;

  constructor(windowMs: number = WINDOW_MS) {
    this.windowMs = windowMs > 0 ? windowMs : WINDOW_MS;
    // Capacidad inicial pensada para bloques de ~25 ms; crece si hace falta.
    this.ring = new TimedRing(this.windowMs / 10 + 4);
  }

  /** Agrega un bloque: `ms` = mean-square del bloque, `t` = tiempo en ms. */
  push(ms: number, t: number): void {
    if (!Number.isFinite(ms) || !Number.isFinite(t)) return;
    this.ring.push(ms > 0 ? ms : 0, t);
    // Se quedan los bloques con t > t_ultimo − windowMs.
    this.ring.dropUntil(t - this.windowMs);
  }

  /** Nivel de la ventana en dBFS. Sin bloques → −120. */
  dbfs(): number {
    const { size } = this.ring;
    if (size === 0) return SILENCE_DBFS;
    let sum = 0;
    for (let i = 0; i < size; i += 1) sum += this.ring.values[this.ring.idx(i)];
    return msToDbfs(sum / size);
  }

  reset(): void {
    this.ring.clear();
  }
}

// ---------------------------------------------------------------------------
// Piso de ruido continuo
// ---------------------------------------------------------------------------

/**
 * Piso de ruido del ambiente: percentil bajo (p20) de los niveles de los
 * últimos `historyMs`. Al ser un percentil bajo, los picos cortos del centro
 * comercial (aplausos, anuncios, risas) casi no lo mueven.
 * El motor solo empuja muestras cuando NO se está jugando.
 */
export class NoiseFloorTracker {
  private readonly history: number;
  private readonly sampleMs: number;
  private readonly p: number;
  private readonly ring: TimedRing;
  private lastSampleT: number | null;
  private cached: number | null;
  private scratch: number[];

  constructor(
    historyMs: number = FLOOR_HISTORY_MS,
    sampleMs: number = FLOOR_SAMPLE_MS,
    p: number = FLOOR_PERCENTILE,
  ) {
    this.history = historyMs > 0 ? historyMs : FLOOR_HISTORY_MS;
    this.sampleMs = sampleMs >= 0 ? sampleMs : FLOOR_SAMPLE_MS;
    this.p = Math.min(1, Math.max(0, Number.isNaN(p) ? FLOOR_PERCENTILE : p));
    const expected = this.sampleMs > 0 ? this.history / this.sampleMs : 256;
    this.ring = new TimedRing(expected + 4);
    this.lastSampleT = null;
    this.cached = null;
    this.scratch = [];
  }

  /** Agrega un nivel (dBFS) en el tiempo `t`; ignora si es muy pronto. */
  push(dbfs: number, t: number): void {
    if (!Number.isFinite(dbfs) || !Number.isFinite(t)) return;
    if (this.lastSampleT !== null && t - this.lastSampleT < this.sampleMs) {
      return;
    }
    this.lastSampleT = t;
    this.ring.push(dbfs, t);
    // Se quedan las muestras con t >= t_ultimo − historyMs.
    this.ring.dropBefore(t - this.history);
    this.cached = null;
  }

  /** Piso de ruido en dBFS. Sin muestras → DB_FLOOR (−60). */
  floorDbfs(): number {
    if (this.ring.size === 0) return DB_FLOOR;
    if (this.cached !== null) return this.cached;
    const { size } = this.ring;
    // Reutiliza el arreglo auxiliar para no asignar en cada consulta.
    this.scratch.length = size;
    for (let i = 0; i < size; i += 1) {
      this.scratch[i] = this.ring.values[this.ring.idx(i)];
    }
    this.cached = percentile(this.scratch, this.p);
    return this.cached;
  }

  /** Milisegundos cubiertos por el historial (0 si hay menos de 2 muestras). */
  historyMs(): number {
    if (this.ring.size < 2) return 0;
    return this.ring.lastTime() - this.ring.firstTime();
  }

  reset(): void {
    this.ring.clear();
    this.lastSampleT = null;
    this.cached = null;
  }
}

// ---------------------------------------------------------------------------
// Detector de saturación
// ---------------------------------------------------------------------------

/**
 * Marca clipping si algún bloque de los últimos `holdMs` tuvo una fracción de
 * muestras saturadas >= `ratio`. Sirve para avisar al staff que baje la
 * ganancia del micrófono USB.
 */
export class ClipDetector {
  private readonly holdMs: number;
  private readonly ratio: number;
  private lastClipT: number | null;

  constructor(holdMs: number = CLIP_HOLD_MS, ratio: number = CLIP_RATIO) {
    this.holdMs = holdMs >= 0 ? holdMs : CLIP_HOLD_MS;
    this.ratio = ratio > 0 ? ratio : CLIP_RATIO;
    this.lastClipT = null;
  }

  push(ratio: number, t: number): void {
    if (!Number.isFinite(t)) return;
    if (ratio >= this.ratio) this.lastClipT = t;
  }

  clipping(t: number): boolean {
    if (this.lastClipT === null) return false;
    return t - this.lastClipT < this.holdMs;
  }

  reset(): void {
    this.lastClipT = null;
  }
}
