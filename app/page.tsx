"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { markIntroSeen, shouldShowIntro } from "@/lib/storage";
import { sfxTap, unlockSfx } from "@/lib/sfx";
import { FloatingParticles } from "@/components/FloatingParticles";
import { NoraverLogo } from "@/components/NoraverLogo";
import { Preloader } from "@/components/Preloader";
import { RevealText } from "@/components/RevealText";
import { Eyebrow } from "@/components/Eyebrow";
import { ShieldIcon } from "@/components/icons";
import { StaffGate } from "@/components/StaffGate";
import { audioEngine } from "@/lib/audio/engine";
import { useAudioEngineSelector } from "@/hooks/useAudioEngine";
import type { EngineErrorCode } from "@/lib/audio/types";

/**
 * Errores del micrófono que no se arreglan con un toque del visitante: se
 * avisa ya en el inicio para que el staff lo vea de lejos. ("timeout" queda
 * fuera: suele resolverse al tocar la pantalla.)
 */
const AVISO_MIC: Partial<Record<EngineErrorCode, string>> = {
  unsupported: "Micrófono no disponible en este navegador. Avisa al personal.",
  denied: "Permiso del micrófono bloqueado. Avisa al personal.",
  "not-found": "No se detecta el micrófono. Avisa al personal.",
  disconnected: "El micrófono está desconectado. Avisa al personal.",
  busy: "El micrófono está ocupado por otra aplicación. Avisa al personal.",
};

export default function IdlePage() {
  const router = useRouter();
  // null = decidiendo (pre-mount), true = mostrar preloader, false = hero.
  const [showPreloader, setShowPreloader] = useState<boolean | null>(null);
  // Solo el código de error: el inicio no se re-renderiza a 30 Hz.
  const micError = useAudioEngineSelector((s) =>
    s.status === "error" ? s.errorCode : null,
  );
  const avisoMic = micError ? AVISO_MIC[micError] : undefined;

  useEffect(() => {
    setShowPreloader(shouldShowIntro());
  }, []);

  const finishPreload = (): void => {
    markIntroSeen();
    setShowPreloader(false);
  };

  const begin = (): void => {
    unlockSfx();
    sfxTap();
    // El gesto del visitante desbloquea el AudioContext: el micrófono queda
    // abierto desde ya y el motor empieza a medir el ruido del ambiente.
    void audioEngine.start();
    router.push("/instructions");
  };

  if (showPreloader === null) {
    return <main className="h-dvh w-full" />;
  }

  return (
    <main
      onClick={begin}
      className="relative flex h-dvh w-full cursor-pointer flex-col items-center justify-center overflow-hidden px-6 text-center"
    >
      <AnimatePresence>
        {showPreloader && (
          <Preloader key="preloader" onComplete={finishPreload} />
        )}
      </AnimatePresence>

      {/* Zona secreta (esquina superior derecha) para abrir el panel de staff */}
      <StaffGate />

      {/* Aviso discreto para el staff si el micrófono está caído */}
      {avisoMic && !showPreloader && (
        <p
          role="status"
          className="absolute left-1/2 top-6 z-20 max-w-[80%] -translate-x-1/2 rounded-full border-2 border-white/80 bg-[var(--color-ink)]/40 px-5 py-2 text-sm font-semibold text-white"
        >
          {avisoMic}
        </p>
      )}

      <FloatingParticles count={18} />

      {/* Halo ambiental blanco muy sutil sobre el teal con ondas */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        animate={{ opacity: [0.35, 0.6, 0.35] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        style={{
          background:
            "radial-gradient(circle at 50% 42%, rgba(255,255,255,0.08) 0%, transparent 60%)",
        }}
      />

      {!showPreloader && (
        <div className="relative z-10 flex h-full w-full flex-col items-center justify-center gap-7 portrait:justify-between portrait:py-[10dvh]">
          {/* Bloque superior: identidad */}
          <div className="flex flex-col items-center gap-6 portrait:gap-8">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              <NoraverLogo size="lg" withSeal className="portrait:scale-110" />
            </motion.div>

            <Eyebrow label="Gritómetro" delay={0.25} />
          </div>

          {/* Bloque central: titulo gigante (en vertical crece con el alto) */}
          <h1 className="font-display text-[clamp(3rem,9vw,8rem)] portrait:text-[clamp(3.5rem,15vmin,12rem)]">
            <span className="block text-white">
              <RevealText text="GRITA" delay={0.35} />
            </span>
            {/* Segunda parte en negro del wordmark Noraver */}
            <span className="block text-[var(--color-ink)]">
              <RevealText text="SI PUEDES" delay={0.55} />
            </span>
          </h1>

          {/* Bloque inferior: copy + CTA a altura de mano */}
          <div className="flex flex-col items-center gap-6">
            <motion.p
              className="max-w-md text-lg font-medium text-white md:text-xl portrait:text-2xl"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9, duration: 0.5 }}
            >
              Mide la potencia de tu voz con precisión.
              <br />
              ¿Llegarás al nivel{" "}
              <span className="font-semibold text-[var(--color-ink)]">
                legendario
              </span>
              ?
            </motion.p>

            <motion.button
              type="button"
              className="mt-2 cursor-pointer rounded-full bg-white px-12 py-5 font-display text-xl tracking-[0.06em] text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] md:text-2xl portrait:px-16 portrait:py-6 portrait:text-3xl"
              initial={{ opacity: 0, y: 14 }}
              animate={{
                opacity: 1,
                y: 0,
                // Pulso del CTA con sombra neutra (sin glow de color)
                boxShadow: [
                  "0 10px 30px -10px rgba(0,0,0,0.35)",
                  "0 16px 44px -8px rgba(0,0,0,0.45)",
                  "0 10px 30px -10px rgba(0,0,0,0.35)",
                ],
              }}
              transition={{
                opacity: { delay: 1.05, duration: 0.5 },
                y: { delay: 1.05, duration: 0.5 },
                boxShadow: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
              }}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Tocar para comenzar
            </motion.button>

            {/* Claim de marca */}
            <motion.div
              className="flex items-center gap-2 text-white"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.3, duration: 0.6 }}
            >
              <ShieldIcon className="h-5 w-5 text-white" />
              <span className="font-legal text-sm tracking-[0.14em] portrait:text-base">
                {BRAND.claim}
              </span>
            </motion.div>
          </div>
        </div>
      )}
    </main>
  );
}
