/**
 * Ajustes persistentes del motor de audio (staff): sensibilidad y micrófono
 * preferido. Viven en localStorage del tótem.
 *
 * Todas las funciones son seguras en SSR/export (sin `window` devuelven el
 * valor por defecto) y nunca lanzan: si localStorage falla (modo privado,
 * almacenamiento bloqueado) se usa el valor por defecto.
 */

import { clampSensitivity } from "./dsp";

const SENSITIVITY_KEY = "gritometro:sensitivityDb";
const MIC_KEY = "gritometro:micId";

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Sensibilidad guardada en dB (−20..+20). Por defecto 0. */
export function loadSensitivityDb(): number {
  const storage = getStorage();
  if (!storage) return 0;
  try {
    const raw = storage.getItem(SENSITIVITY_KEY);
    if (raw === null) return 0;
    const n = Number(raw);
    return Number.isFinite(n) ? clampSensitivity(n) : 0;
  } catch {
    return 0;
  }
}

/** Guarda la sensibilidad (ya acotada a −20..+20 dB). */
export function saveSensitivityDb(db: number): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const value = Number.isFinite(db) ? clampSensitivity(db) : 0;
    storage.setItem(SENSITIVITY_KEY, String(value));
  } catch {
    // Sin almacenamiento: el ajuste solo dura esta sesión.
  }
}

/** deviceId del micrófono preferido, o null para el predeterminado. */
export function loadMicId(): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(MIC_KEY);
    return raw ? raw : null;
  } catch {
    return null;
  }
}

/** Guarda el micrófono preferido; null lo borra (vuelve al predeterminado). */
export function saveMicId(deviceId: string | null): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    if (deviceId) storage.setItem(MIC_KEY, deviceId);
    else storage.removeItem(MIC_KEY);
  } catch {
    // Sin almacenamiento: el ajuste solo dura esta sesión.
  }
}
