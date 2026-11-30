"use client";

import { useSyncExternalStore } from "react";
import { audioEngine, SNAPSHOT_INICIAL } from "@/lib/audio/engine";
import type { EngineSnapshot } from "@/lib/audio/types";

/** En SSR/export y durante la hidratación siempre se usa el snapshot inicial. */
function getServerSnapshot(): EngineSnapshot {
  return SNAPSHOT_INICIAL;
}

/**
 * Estado en vivo del motor de audio (≈30 actualizaciones por segundo mientras
 * el micrófono está activo). No arranca el micrófono: para eso llama a
 * `audioEngine.start()` desde un gesto del usuario o un efecto.
 */
export function useAudioEngine(): EngineSnapshot {
  return useSyncExternalStore(
    audioEngine.subscribe,
    audioEngine.getSnapshot,
    getServerSnapshot,
  );
}

/**
 * Lee solo una parte del snapshot: el componente se vuelve a renderizar
 * únicamente cuando cambia lo que devuelve `selector`. El selector debe
 * devolver primitivos o una referencia que ya exista (p. ej. el snapshot
 * mismo o null), nunca un objeto nuevo en cada llamada.
 */
export function useAudioEngineSelector<T>(
  selector: (snapshot: EngineSnapshot) => T,
): T {
  return useSyncExternalStore(
    audioEngine.subscribe,
    () => selector(audioEngine.getSnapshot()),
    () => selector(SNAPSHOT_INICIAL),
  );
}

export { audioEngine };
