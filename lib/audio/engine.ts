/**
 * Motor de audio del Gritómetro (singleton de módulo, sin React).
 *
 * Abre el micrófono UNA vez y lo reutiliza entre partidas. Grafo:
 *
 *   source ─► highpass 150 Hz ─► lowpass 4 kHz ─► analyser (filtrado)
 *      └────────────────────────────────────────► analyser (crudo, saturación)
 *
 * Nada se conecta a `ctx.destination`: el tótem nunca reproduce el micrófono
 * por los parlantes.
 *
 * Cada 25 ms (setInterval, no rAF: rAF se frena con la pestaña oculta) se lee
 * un bloque, se acumula en la ventana de 250 ms, se alimenta el piso de ruido
 * (solo si no se está capturando) y el detector de saturación. El snapshot se
 * emite a ~30 Hz con un objeto NUEVO por emisión (requisito de
 * useSyncExternalStore).
 *
 * Importar este módulo no toca `window` ni `navigator`: es seguro en SSR/export.
 */

import {
  CLIP_THRESHOLD,
  ClipDetector,
  DIGITAL_SILENCE_DBFS,
  NoiseFloorTracker,
  VOICE_HIGHPASS_HZ,
  VOICE_LOWPASS_HZ,
  WINDOW_MS,
  WindowedLevel,
  clampSensitivity,
  clipRatio,
  dbfsToScale,
  meanSquare,
  msToDbfs,
} from "./dsp";
import {
  loadMicId,
  loadSensitivityDb,
  saveMicId,
  saveSensitivityDb,
} from "./settings";
import type {
  AudioEngine,
  EngineErrorCode,
  EngineSnapshot,
  StartOptions,
  TrackSettingsInfo,
} from "./types";

/* ------------------------------------------------------------------ */
/* Constantes                                                          */
/* ------------------------------------------------------------------ */

/** Periodo de lectura de los analysers. */
const TICK_MS = 25;
/** Periodo mínimo entre emisiones de snapshot (≈30 Hz). */
const EMIT_MS = 33;
/** Espera entre reintentos automáticos. */
const RETRY_MS = 3000;
/** Tiempo máximo para activar micrófono + AudioContext. */
const DEFAULT_TIMEOUT_MS = 8000;
const FFT_SIZE = 2048;
/**
 * Q de Butterworth (1/√2) expresado en dB: en Web Audio, para "lowpass" y
 * "highpass", BiquadFilterNode.Q se interpreta en dB (α = sin ω0 / (2·10^(Q/20))).
 * 20·log10(1/√2) ≈ −3.01 dB da la respuesta plana, con −3 dB en el corte.
 */
const FILTER_Q_DB = 20 * Math.log10(Math.SQRT1_2);
/**
 * Suavizado del analyser filtrado. Solo afecta a getByte/FloatFrequencyData
 * (el espectro visual), NO a getFloatTimeDomainData, que es lo que se mide.
 */
const VISUAL_SMOOTHING = 0.4;
/** Tras armar el grafo, el analyser trae ceros o audio parcial: el piso espera esto. */
const FLOOR_WARMUP_MS = 500;
/** Si el AudioContext está en pausa o la pista muteada más de esto, se avisa como error. */
const PAUSE_REPORT_MS = 1500;
/** Mientras el AudioContext esté en pausa, se reintenta resume() como mucho cada esto. */
const RESUME_RETRY_MS = 1000;
/** Tope para esperar a que resume() responda al arrancar (sin gesto puede no responder nunca). */
const RESUME_WAIT_MS = 800;
/** dBFS que devuelve msToDbfs para silencio absoluto. */
const SILENCIO_DBFS = -120;

const noop = (): void => undefined;

/* ------------------------------------------------------------------ */
/* Snapshot                                                            */
/* ------------------------------------------------------------------ */

/** Snapshot inicial: válido en SSR/export y antes de arrancar. */
export const SNAPSHOT_INICIAL: EngineSnapshot = Object.freeze({
  status: "idle",
  errorCode: null,
  errorMessage: null,
  level: 0,
  instant: 0,
  levelDbfs: SILENCIO_DBFS,
  noiseFloor: 0,
  noiseFloorDbfs: SILENCIO_DBFS,
  floorHistoryMs: 0,
  clipping: false,
  capturing: false,
  sensitivityDb: 0,
  deviceId: null,
  deviceLabel: null,
  trackSettings: null,
} satisfies EngineSnapshot);

let snapshot: EngineSnapshot = SNAPSHOT_INICIAL;
const listeners = new Set<(s: EngineSnapshot) => void>();

function notify(): void {
  const current = snapshot;
  for (const listener of Array.from(listeners)) {
    try {
      listener(current);
    } catch (err) {
      console.error("[audioEngine] Error en un suscriptor:", err);
    }
  }
}

/** Crea un snapshot nuevo con los cambios y avisa a los suscriptores. */
function update(patch: Partial<EngineSnapshot>): void {
  snapshot = { ...snapshot, ...patch };
  notify();
}

/* ------------------------------------------------------------------ */
/* Estado interno                                                      */
/* ------------------------------------------------------------------ */

interface Session {
  stream: MediaStream;
  track: MediaStreamTrack;
  ctx: AudioContext;
  source: MediaStreamAudioSourceNode;
  highpass: BiquadFilterNode;
  lowpass: BiquadFilterNode;
  analyser: AnalyserNode;
  rawAnalyser: AnalyserNode;
  /** Buffers reutilizados: no se asigna memoria en cada tick. */
  bufFiltered: Float32Array<ArrayBuffer>;
  bufRaw: Float32Array<ArrayBuffer>;
  onEnded: () => void;
  onStateChange: () => void;
  intervalId: ReturnType<typeof setInterval>;
}

/** Recursos de un arranque en curso, para limpiarlos si se abandona. */
interface Attempt {
  cancelled: boolean;
  stream: MediaStream | null;
  ctx: AudioContext | null;
}

let session: Session | null = null;
let currentAttempt: Attempt | null = null;
let startPromise: Promise<void> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let deviceChangeHandler: (() => void) | null = null;
let pointerResumeHandler: (() => void) | null = null;

let settingsLoaded = false;
let preferredDeviceId: string | null = null;
let capturing = false;
/** Hasta este instante no se alimenta el piso (cola del grito, arranque o reanudación). */
let floorResumeAt = 0;
/** Llegó un devicechange durante una partida: se revisa al terminarla. */
let deviceCheckPending = false;

/** Desde cuándo el AudioContext no corre o la pista está muteada (null = midiendo). */
let pausedSince: number | null = null;
/** true si la pausa ya se reportó como error en el snapshot. */
let pauseReported = false;
let lastResumeTry = 0;
let resumePending = false;

const level = new WindowedLevel();
const floor = new NoiseFloorTracker();
const clip = new ClipDetector();

let lastWindowDbfs = SILENCIO_DBFS;
let lastBlockDbfs = SILENCIO_DBFS;
let nextEmitAt = 0;

/** Carga sensibilidad y micrófono preferido de localStorage (una vez, solo en cliente). */
function ensureSettings(): void {
  if (settingsLoaded || typeof window === "undefined") return;
  settingsLoaded = true;
  preferredDeviceId = loadMicId();
  const sens = loadSensitivityDb();
  if (sens !== snapshot.sensitivityDb) {
    snapshot = { ...snapshot, sensitivityDb: sens };
  }
}

/* ------------------------------------------------------------------ */
/* Errores                                                             */
/* ------------------------------------------------------------------ */

class TimeoutError extends Error {
  constructor() {
    super("Tiempo de espera agotado");
    this.name = "GritometroTimeout";
  }
}

class CancelledError extends Error {
  constructor() {
    super("Arranque cancelado");
    this.name = "GritometroCancelled";
  }
}

function errorName(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "name" in err) {
    const name = (err as { name: unknown }).name;
    return typeof name === "string" ? name : null;
  }
  return null;
}

function classify(err: unknown): EngineErrorCode {
  if (err instanceof TimeoutError) return "timeout";
  switch (errorName(err)) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "not-found";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "unknown";
  }
}

function messageFor(code: EngineErrorCode, err?: unknown): string {
  switch (code) {
    case "unsupported":
      return "Este navegador no permite usar el micrófono. Abre el juego en Chrome actualizado (con https o localhost).";
    case "denied":
      return "El permiso del micrófono está bloqueado. Actívalo en los ajustes del sitio en Chrome (candado de la barra de direcciones) y toca Reintentar.";
    case "not-found":
      return "No se detecta ningún micrófono. Revisa que el micrófono USB esté bien conectado; el juego lo buscará de nuevo solo.";
    case "busy":
      return "El micrófono está ocupado por otra aplicación (¿una llamada?). Ciérrala y toca Reintentar.";
    case "timeout":
      return "El micrófono no respondió a tiempo. Toca la pantalla o Reintentar; si sigue igual, desconecta y vuelve a conectar el micrófono USB.";
    case "disconnected":
      return "Se desconectó el micrófono. Vuelve a conectarlo; el juego lo detectará solo.";
    case "unknown":
    default: {
      const detail =
        err instanceof Error && err.message ? ` (${err.message})` : "";
      return `No se pudo activar el micrófono${detail}. Toca Reintentar.`;
    }
  }
}

/** Mensajes para una sesión abierta que dejó de recibir audio (sin cerrar el micrófono). */
const MSG_CONTEXT_PAUSED =
  "El audio está en pausa (el sistema lo suspendió). Toca la pantalla para reactivarlo.";
const MSG_TRACK_MUTED =
  "Otra aplicación tomó el micrófono (¿una llamada, el asistente de voz o la detección de sonido de Fully Kiosk?). Ciérrala; el juego seguirá solo.";

/** Reintento automático: nunca para permiso denegado ni navegador sin soporte. */
function isRetriable(code: EngineErrorCode | null): boolean {
  return code !== null && code !== "denied" && code !== "unsupported";
}

/* ------------------------------------------------------------------ */
/* Utilidades de recursos                                              */
/* ------------------------------------------------------------------ */

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as Window &
    typeof globalThis & { webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // La pista ya estaba detenida.
    }
  }
}

function closeContext(ctx: AudioContext): void {
  if (ctx.state !== "closed") void ctx.close().catch(noop);
}

/** Libera lo que haya abierto un arranque abandonado (timeout o stop). */
function abandon(attempt: Attempt): void {
  attempt.cancelled = true;
  if (attempt.stream) stopStream(attempt.stream);
  attempt.stream = null;
  if (attempt.ctx) closeContext(attempt.ctx);
  attempt.ctx = null;
}

/** Al primer toque en la pantalla, intenta reanudar el AudioContext. */
function armPointerResume(ctx: AudioContext): void {
  if (typeof window === "undefined") return;
  disarmPointerResume();
  const handler = (): void => {
    pointerResumeHandler = null;
    // Con el gesto se llama resume() siempre, aunque haya otro pendiente.
    if (ctx.state !== "closed") void ctx.resume().catch(noop);
  };
  pointerResumeHandler = handler;
  window.addEventListener("pointerdown", handler, {
    once: true,
    capture: true,
  });
}

function disarmPointerResume(): void {
  if (!pointerResumeHandler || typeof window === "undefined") return;
  window.removeEventListener("pointerdown", pointerResumeHandler, {
    capture: true,
  });
  pointerResumeHandler = null;
}

/** resume() sin apilar promesas pendientes (sin gesto pueden no resolverse nunca). */
function tryResume(ctx: AudioContext): void {
  if (resumePending || ctx.state === "closed") return;
  resumePending = true;
  ctx
    .resume()
    .catch(noop)
    .finally(() => {
      resumePending = false;
    });
}

function clearRetry(): void {
  if (retryTimer !== null) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

/** Un único temporizador de reintento a la vez (sin pilas de timers). */
function scheduleRetry(): void {
  clearRetry();
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (snapshot.status === "error" && isRetriable(snapshot.errorCode)) {
      void start();
    }
  }, RETRY_MS);
}

function fail(code: EngineErrorCode, err?: unknown): void {
  update({
    status: "error",
    errorCode: code,
    errorMessage: messageFor(code, err),
    level: 0,
    instant: 0,
    clipping: false,
    deviceId: null,
    deviceLabel: null,
    trackSettings: null,
  });
  if (isRetriable(code)) scheduleRetry();
}

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */

const BASE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: 1,
};

/** getUserMedia con el micrófono preferido; si ya no existe, usa el predeterminado. */
async function openStream(deviceId: string | null): Promise<MediaStream> {
  const media = navigator.mediaDevices;
  if (deviceId) {
    try {
      return await media.getUserMedia({
        audio: { ...BASE_CONSTRAINTS, deviceId: { exact: deviceId } },
      });
    } catch (err) {
      const name = errorName(err);
      if (name !== "OverconstrainedError" && name !== "NotFoundError") {
        throw err;
      }
      // El micrófono guardado no está: se sigue con el predeterminado.
    }
  }
  return media.getUserMedia({ audio: { ...BASE_CONSTRAINTS } });
}

/**
 * Abre micrófono y AudioContext, registrándolos en `attempt` para poder
 * limpiarlos. El timeout aplica SOLO a getUserMedia: si el AudioContext nace
 * suspendido (sin gesto previo), la sesión se arma igual y el bucle lo
 * reporta y lo reanuda al primer toque, en vez de cerrar y reabrir el
 * micrófono cada pocos segundos.
 */
async function acquire(
  attempt: Attempt,
  deviceId: string | null,
  Ctor: typeof AudioContext,
  timeoutMs: number,
): Promise<void> {
  const opened = openStream(deviceId).then((stream) => {
    if (attempt.cancelled) {
      // El timeout (o stop) ganó: no dejar el micrófono abierto huérfano.
      stopStream(stream);
      throw new CancelledError();
    }
    attempt.stream = stream;
  });
  await withTimeout(opened, timeoutMs, () => abandon(attempt));
  if (attempt.cancelled) throw new CancelledError();

  const ctx = new Ctor();
  attempt.ctx = ctx;
  if (ctx.state !== "running") {
    // Sin gesto previo Chrome lo crea suspendido: un toque lo reanuda.
    armPointerResume(ctx);
    await Promise.race([
      ctx.resume().catch(noop),
      new Promise<void>((resolve) => setTimeout(resolve, RESUME_WAIT_MS)),
    ]);
  }
  if (attempt.cancelled) throw new CancelledError();
}

/** Estado del permiso del micrófono, si el navegador lo expone (null = no se sabe). */
async function micPermissionState(): Promise<PermissionState | null> {
  try {
    const perms = typeof navigator !== "undefined" ? navigator.permissions : undefined;
    if (!perms || typeof perms.query !== "function") return null;
    const result = await Promise.race([
      perms.query({ name: "microphone" as PermissionName }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
    ]);
    return result ? result.state : null;
  } catch {
    return null;
  }
}

function withTimeout(
  task: Promise<void>,
  ms: number,
  onTimeout: () => void,
): Promise<void> {
  // Sin límite (p. ej. esperando que alguien acepte el permiso).
  if (!Number.isFinite(ms)) return task;
  return new Promise<void>((resolve, reject) => {
    const id = setTimeout(() => {
      onTimeout();
      reject(new TimeoutError());
    }, ms);
    task.then(
      () => {
        clearTimeout(id);
        resolve();
      },
      (err: unknown) => {
        clearTimeout(id);
        reject(err);
      },
    );
  });
}

function readTrackSettings(track: MediaStreamTrack): TrackSettingsInfo {
  const s = track.getSettings();
  return {
    echoCancellation: s.echoCancellation,
    noiseSuppression: s.noiseSuppression,
    autoGainControl: s.autoGainControl,
    sampleRate: s.sampleRate,
    channelCount: s.channelCount,
  };
}

function buildSession(stream: MediaStream, ctx: AudioContext): void {
  const track = stream.getAudioTracks()[0];
  if (!track) throw new Error("El micrófono no entregó audio");

  const source = ctx.createMediaStreamSource(stream);

  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = VOICE_HIGHPASS_HZ;
  highpass.Q.value = FILTER_Q_DB;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.value = VOICE_LOWPASS_HZ;
  lowpass.Q.value = FILTER_Q_DB;

  const analyser = ctx.createAnalyser();
  analyser.fftSize = FFT_SIZE;
  analyser.smoothingTimeConstant = VISUAL_SMOOTHING;

  const rawAnalyser = ctx.createAnalyser();
  rawAnalyser.fftSize = FFT_SIZE;
  rawAnalyser.smoothingTimeConstant = 0;

  source.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(analyser);
  source.connect(rawAnalyser);
  // Sin conexión a ctx.destination: nada sale por los parlantes.

  level.reset();
  floor.reset();
  clip.reset();
  lastWindowDbfs = SILENCIO_DBFS;
  lastBlockDbfs = SILENCIO_DBFS;
  nextEmitAt = 0;
  pausedSince = null;
  pauseReported = false;
  // Los primeros bloques del analyser son ceros o audio parcial: no al piso.
  floorResumeAt = Math.max(floorResumeAt, performance.now() + FLOOR_WARMUP_MS);

  const onEnded = (): void => handleTrackEnded(track);
  const onStateChange = (): void => handleContextState(ctx);
  track.addEventListener("ended", onEnded);
  ctx.addEventListener("statechange", onStateChange);

  session = {
    stream,
    track,
    ctx,
    source,
    highpass,
    lowpass,
    analyser,
    rawAnalyser,
    bufFiltered: new Float32Array(analyser.fftSize),
    bufRaw: new Float32Array(rawAnalyser.fftSize),
    onEnded,
    onStateChange,
    intervalId: setInterval(tick, TICK_MS),
  };

  if (ctx.state === "running") disarmPointerResume();

  const settings = track.getSettings();
  update({
    status: "active",
    errorCode: null,
    errorMessage: null,
    level: 0,
    instant: 0,
    levelDbfs: SILENCIO_DBFS,
    noiseFloor: dbfsToScale(floor.floorDbfs(), snapshot.sensitivityDb),
    noiseFloorDbfs: floor.floorDbfs(),
    floorHistoryMs: 0,
    clipping: false,
    deviceId: settings.deviceId ?? null,
    deviceLabel: track.label || null,
    trackSettings: readTrackSettings(track),
  });

  // Si la pista murió mientras se montaba el grafo, tratarlo ya.
  if (track.readyState === "ended") handleTrackEnded(track);
}

async function runStart(opts: StartOptions): Promise<void> {
  clearRetry();
  ensureSettings();
  if (opts.deviceId !== undefined) preferredDeviceId = opts.deviceId;

  const Ctor = getAudioContextCtor();
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function" ||
    !Ctor
  ) {
    fail("unsupported");
    return;
  }

  watchDeviceChanges();

  const attempt: Attempt = { cancelled: false, stream: null, ctx: null };
  currentAttempt = attempt;
  update({ status: "requesting", errorCode: null, errorMessage: null });

  // Si el navegador está mostrando el diálogo de permiso, no se corta por
  // tiempo ni se reintenta: un solo getUserMedia espera a que alguien acepte.
  const permission = await micPermissionState();
  if (currentAttempt !== attempt) return;
  const timeoutMs =
    permission === "prompt"
      ? Number.POSITIVE_INFINITY
      : (opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);

  try {
    await acquire(attempt, preferredDeviceId, Ctor, timeoutMs);
  } catch (err) {
    abandon(attempt);
    // stop() u otro arranque reemplazaron este intento: no tocar el estado.
    if (currentAttempt !== attempt) return;
    currentAttempt = null;
    disarmPointerResume();
    if (err instanceof CancelledError) return;
    fail(classify(err), err);
    return;
  }

  const { stream, ctx } = attempt;
  if (currentAttempt !== attempt || attempt.cancelled || !stream || !ctx) {
    abandon(attempt);
    return;
  }
  currentAttempt = null;
  // Los recursos pasan a la sesión: el intento ya no los posee.
  attempt.stream = null;
  attempt.ctx = null;

  try {
    buildSession(stream, ctx);
  } catch (err) {
    teardownSession();
    stopStream(stream);
    closeContext(ctx);
    fail(classify(err), err);
  }
}

/* ------------------------------------------------------------------ */
/* Bucle de medición                                                   */
/* ------------------------------------------------------------------ */

function tick(): void {
  const s = session;
  if (!s) return;
  const t = performance.now();

  if (s.ctx.state === "closed") {
    // Alguien (el sistema) cerró el contexto: no hay forma de reanudarlo.
    teardownSession();
    fail("disconnected");
    return;
  }

  // Con el AudioContext suspendido el analyser repite el último bloque
  // congelado, y con la pista muteada entrega ceros: no se mide nada.
  const ctxPaused = s.ctx.state !== "running";
  if (ctxPaused || s.track.muted) {
    handlePaused(s, t, ctxPaused);
    return;
  }
  if (pausedSince !== null) handleUnpaused(t);

  s.analyser.getFloatTimeDomainData(s.bufFiltered);
  s.rawAnalyser.getFloatTimeDomainData(s.bufRaw);

  const blockMs = meanSquare(s.bufFiltered);
  level.push(blockMs, t);
  clip.push(clipRatio(s.bufRaw, CLIP_THRESHOLD), t);

  const windowDbfs = level.dbfs();
  // Durante la cuenta regresiva y la captura el piso queda congelado.
  // Tras la captura, el arranque o una pausa se espera un poco para que la
  // cola del grito o los ceros del analyser no entren al piso. El silencio
  // digital (pista sin audio) tampoco cuenta como ruido del ambiente.
  if (
    !capturing &&
    t >= floorResumeAt &&
    windowDbfs > DIGITAL_SILENCE_DBFS
  ) {
    floor.push(windowDbfs, t);
  }

  lastWindowDbfs = windowDbfs;
  lastBlockDbfs = msToDbfs(blockMs);

  if (t >= nextEmitAt) {
    nextEmitAt = Math.max(nextEmitAt + EMIT_MS, t);
    emitLevels(t);
  }
}

/** Sesión abierta que no recibe audio: nivel 0, nada al piso, aviso si dura. */
function handlePaused(s: Session, t: number, ctxPaused: boolean): void {
  if (pausedSince === null) {
    pausedSince = t;
    level.reset();
    lastWindowDbfs = SILENCIO_DBFS;
    lastBlockDbfs = SILENCIO_DBFS;
  }
  if (ctxPaused) {
    if (t - lastResumeTry >= RESUME_RETRY_MS) {
      lastResumeTry = t;
      tryResume(s.ctx);
    }
    // Si un toque anterior no logró reanudar, el próximo toque lo intenta otra vez.
    if (!pointerResumeHandler) armPointerResume(s.ctx);
  }
  if (!pauseReported && t - pausedSince >= PAUSE_REPORT_MS) {
    // Error recuperable SIN cerrar el micrófono: vuelve a "active" solo.
    pauseReported = true;
    update({
      status: "error",
      errorCode: ctxPaused ? "timeout" : "busy",
      errorMessage: ctxPaused ? MSG_CONTEXT_PAUSED : MSG_TRACK_MUTED,
      level: 0,
      instant: 0,
      clipping: false,
    });
    return;
  }
  if (t >= nextEmitAt) {
    nextEmitAt = Math.max(nextEmitAt + EMIT_MS, t);
    emitLevels(t);
  }
}

/** Volvió el audio tras una pausa. */
function handleUnpaused(t: number): void {
  pausedSince = null;
  level.reset();
  floorResumeAt = Math.max(floorResumeAt, t + FLOOR_WARMUP_MS);
  if (pauseReported) {
    pauseReported = false;
    update({ status: "active", errorCode: null, errorMessage: null });
  }
}

/** Snapshot nuevo con los niveles actuales (aplica la sensibilidad). */
function emitLevels(t: number): void {
  const sens = snapshot.sensitivityDb;
  const floorDbfs = floor.floorDbfs();
  snapshot = {
    ...snapshot,
    level: dbfsToScale(lastWindowDbfs, sens),
    instant: dbfsToScale(lastBlockDbfs, sens),
    levelDbfs: lastWindowDbfs,
    noiseFloor: dbfsToScale(floorDbfs, sens),
    noiseFloorDbfs: floorDbfs,
    floorHistoryMs: floor.historyMs(),
    clipping: clip.clipping(t),
  };
  notify();
}

/* ------------------------------------------------------------------ */
/* Robustez: desconexión, suspensión, cambio de dispositivos           */
/* ------------------------------------------------------------------ */

function teardownSession(): void {
  const s = session;
  if (!s) return;
  session = null;

  clearInterval(s.intervalId);
  s.track.removeEventListener("ended", s.onEnded);
  s.ctx.removeEventListener("statechange", s.onStateChange);
  try {
    s.source.disconnect();
    s.highpass.disconnect();
    s.lowpass.disconnect();
  } catch {
    // Nodos ya desconectados.
  }
  stopStream(s.stream);
  closeContext(s.ctx);
  disarmPointerResume();

  level.reset();
  floor.reset();
  clip.reset();
  lastWindowDbfs = SILENCIO_DBFS;
  lastBlockDbfs = SILENCIO_DBFS;
  pausedSince = null;
  pauseReported = false;
}

function handleTrackEnded(track: MediaStreamTrack): void {
  if (!session || session.track !== track) return;
  // Sin preferido explícito, se recuerda (solo en memoria) el micrófono que se
  // cayó: si el reintento cae al interno, al reconectar el USB se vuelve a él.
  const lostId = snapshot.deviceId;
  if (preferredDeviceId === null && isConcreteDeviceId(lostId)) {
    preferredDeviceId = lostId;
  }
  teardownSession();
  fail("disconnected");
}

function handleContextState(ctx: AudioContext): void {
  if (!session || session.ctx !== ctx) return;
  // "interrupted" existe en Safari aunque no esté en los tipos del DOM.
  const state = ctx.state as string;
  if (state === "running") {
    disarmPointerResume();
  } else if (state === "suspended" || state === "interrupted") {
    // Android suspende el contexto: se reintenta ya y también al próximo toque
    // (el bucle sigue reintentando y vuelve a armar el toque si falla).
    tryResume(ctx);
    armPointerResume(ctx);
  }
}

/** ¿El preferido es un id real (no los alias "default"/"communications")? */
function isConcreteDeviceId(id: string | null): id is string {
  return !!id && id !== "default" && id !== "communications";
}

async function onDeviceChange(): Promise<void> {
  if (startPromise) return;

  if (snapshot.status === "error") {
    if (isRetriable(snapshot.errorCode)) {
      clearRetry();
      void start();
    }
    return;
  }

  // Partida en curso: el cambio se revisa al terminar (setCapturing(false)).
  if (capturing) {
    deviceCheckPending = true;
    return;
  }

  // Apareció el micrófono preferido y se está usando otro: cambiar a él.
  if (
    snapshot.status === "active" &&
    !capturing &&
    isConcreteDeviceId(preferredDeviceId) &&
    snapshot.deviceId !== preferredDeviceId
  ) {
    const wanted = preferredDeviceId;
    const inputs = await listInputs();
    if (
      inputs.some((d) => d.deviceId === wanted) &&
      snapshot.status === "active" &&
      !capturing &&
      !startPromise &&
      preferredDeviceId === wanted &&
      snapshot.deviceId !== wanted
    ) {
      void restart();
    }
  }
}

function watchDeviceChanges(): void {
  if (deviceChangeHandler || typeof navigator === "undefined") return;
  const media = navigator.mediaDevices;
  if (!media || typeof media.addEventListener !== "function") return;
  const handler = (): void => {
    void onDeviceChange();
  };
  deviceChangeHandler = handler;
  media.addEventListener("devicechange", handler);
}

function unwatchDeviceChanges(): void {
  if (!deviceChangeHandler) return;
  navigator.mediaDevices?.removeEventListener(
    "devicechange",
    deviceChangeHandler,
  );
  deviceChangeHandler = null;
}

/* ------------------------------------------------------------------ */
/* API pública                                                         */
/* ------------------------------------------------------------------ */

function start(opts: StartOptions = {}): Promise<void> {
  if (startPromise) return startPromise;
  if (session) {
    // Sesión abierta (activa o en pausa): no se abre otra encima. Si el
    // AudioContext está suspendido, se intenta reanudar (p. ej. tras un toque).
    if (session.ctx.state !== "running") void session.ctx.resume().catch(noop);
    return Promise.resolve();
  }

  const promise: Promise<void> = runStart(opts)
    .catch((err: unknown) => {
      // runStart no debería lanzar; por si acaso, nunca propagar.
      console.error("[audioEngine] Error inesperado al arrancar:", err);
    })
    .finally(() => {
      if (startPromise === promise) startPromise = null;
    });
  startPromise = promise;
  return promise;
}

function stop(): void {
  clearRetry();
  if (currentAttempt) {
    abandon(currentAttempt);
    currentAttempt = null;
  }
  startPromise = null;
  teardownSession();
  unwatchDeviceChanges();
  disarmPointerResume();
  capturing = false;
  deviceCheckPending = false;
  update({ ...SNAPSHOT_INICIAL, sensitivityDb: snapshot.sensitivityDb });
}

function restart(): Promise<void> {
  stop();
  return start();
}

function subscribe(listener: (s: EngineSnapshot) => void): () => void {
  listeners.add(listener);
  if (!settingsLoaded) {
    const before = snapshot;
    ensureSettings();
    // La sensibilidad guardada cambió el snapshot: avisar fuera del render.
    if (snapshot !== before) queueMicrotask(notify);
  }
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): EngineSnapshot {
  return snapshot;
}

function getAnalyser(): AnalyserNode | null {
  return session?.analyser ?? null;
}

function setCapturing(on: boolean): void {
  if (capturing === on) return;
  capturing = on;
  if (!on && typeof performance !== "undefined") {
    floorResumeAt = Math.max(floorResumeAt, performance.now() + WINDOW_MS);
  }
  update({ capturing: on });
  if (!on && deviceCheckPending) {
    deviceCheckPending = false;
    void onDeviceChange();
  }
}

function resetNoiseFloor(): void {
  floor.reset();
  const floorDbfs = floor.floorDbfs();
  update({
    noiseFloor: dbfsToScale(floorDbfs, snapshot.sensitivityDb),
    noiseFloorDbfs: floorDbfs,
    floorHistoryMs: 0,
  });
}

function setSensitivityDb(db: number): void {
  ensureSettings();
  const value = Number.isFinite(db) ? clampSensitivity(db) : 0;
  saveSensitivityDb(value);
  snapshot = { ...snapshot, sensitivityDb: value };
  if (session) {
    emitLevels(performance.now());
  } else {
    notify();
  }
}

async function listInputs(): Promise<MediaDeviceInfo[]> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== "function"
  ) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === "audioinput");
  } catch {
    return [];
  }
}

async function selectDevice(deviceId: string | null): Promise<void> {
  ensureSettings();
  saveMicId(deviceId);
  preferredDeviceId = deviceId;
  await restart();
}

export const audioEngine: AudioEngine = {
  start,
  stop,
  restart,
  subscribe,
  getSnapshot,
  getAnalyser,
  setCapturing,
  resetNoiseFloor,
  setSensitivityDb,
  listInputs,
  selectDevice,
};
