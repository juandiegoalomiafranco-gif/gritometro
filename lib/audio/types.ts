/**
 * Tipos compartidos del motor de audio del Gritómetro (F2).
 *
 * El motor (`lib/audio/engine.ts`) abre el micrófono UNA vez y lo reutiliza
 * entre partidas. Mide la voz con un filtro de 150 Hz a 4 kHz, en ventanas
 * de 250 ms, y mantiene un piso de ruido continuo (percentil 20 de los
 * últimos 10 s, sin contar las capturas).
 */

export type EngineStatus = "idle" | "requesting" | "active" | "error";

export type EngineErrorCode =
  | "unsupported" // el navegador no tiene getUserMedia o Web Audio
  | "denied" // permiso denegado (no se reintenta solo)
  | "not-found" // no hay micrófono conectado
  | "busy" // el micrófono está en uso por otra app (p. ej. una llamada)
  | "timeout" // el micrófono o el AudioContext no respondieron a tiempo
  | "disconnected" // el micrófono se desconectó con la app abierta
  | "unknown";

export interface TrackSettingsInfo {
  echoCancellation?: boolean;
  noiseSuppression?: boolean;
  autoGainControl?: boolean;
  sampleRate?: number;
  channelCount?: number;
}

export interface EngineSnapshot {
  status: EngineStatus;
  errorCode: EngineErrorCode | null;
  /** Mensaje en español, listo para mostrar en pantalla. */
  errorMessage: string | null;
  /** Nivel de juego 0..100: ventana de 250 ms, filtro de voz y sensibilidad aplicada. */
  level: number;
  /** Nivel del último bloque (~40 ms) 0..100, solo para efectos visuales. */
  instant: number;
  /** Nivel de la ventana en dBFS, sin sensibilidad (panel de staff). */
  levelDbfs: number;
  /** Piso de ruido 0..100 (misma escala y sensibilidad que `level`). */
  noiseFloor: number;
  /** Piso de ruido en dBFS, sin sensibilidad. */
  noiseFloorDbfs: number;
  /** Milisegundos de historial acumulados para el piso de ruido (0..10 000). */
  floorHistoryMs: number;
  /** true si hubo saturación (clipping) en los últimos 2 s. */
  clipping: boolean;
  /** true mientras se juega: el piso de ruido está congelado. */
  capturing: boolean;
  /** Sensibilidad en dB que suma el staff (−20..+20). */
  sensitivityDb: number;
  deviceId: string | null;
  deviceLabel: string | null;
  /** Lo que el navegador aplicó de verdad (AGC, supresión de ruido, etc.). */
  trackSettings: TrackSettingsInfo | null;
}

export interface StartOptions {
  /** Micrófono preferido; null = el predeterminado del sistema. */
  deviceId?: string | null;
  /** Tiempo máximo para activar el micrófono (por defecto 8000 ms). */
  timeoutMs?: number;
}

export interface AudioEngine {
  /** Idempotente: si ya está activo o pidiendo permiso, no hace nada. Nunca lanza: los errores quedan en el snapshot. */
  start(opts?: StartOptions): Promise<void>;
  /** Cierra el stream y el AudioContext (solo para el staff o al salir). */
  stop(): void;
  /** stop() + start() con el mismo micrófono preferido. */
  restart(): Promise<void>;
  /** Se llama ~30 veces por segundo mientras está activo y en cada cambio de estado. */
  subscribe(listener: (snapshot: EngineSnapshot) => void): () => void;
  /** Último snapshot. Es la misma referencia hasta la siguiente emisión (sirve para useSyncExternalStore). */
  getSnapshot(): EngineSnapshot;
  /** AnalyserNode después del filtro de voz, para visualizaciones (onda). */
  getAnalyser(): AnalyserNode | null;
  /** true durante la cuenta regresiva y la captura: congela el piso de ruido. */
  setCapturing(on: boolean): void;
  /** Borra el historial del piso de ruido (botón «Recalibrar» del staff). */
  resetNoiseFloor(): void;
  /** Guarda la sensibilidad (−20..+20 dB) en localStorage. */
  setSensitivityDb(db: number): void;
  /** Entradas de audio disponibles (con etiqueta si ya hay permiso). */
  listInputs(): Promise<MediaDeviceInfo[]>;
  /** Guarda el micrófono preferido en localStorage y reinicia con él. */
  selectDevice(deviceId: string | null): Promise<void>;
}
