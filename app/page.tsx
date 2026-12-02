"use client";

import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { markIntroSeen, shouldShowIntro } from "@/lib/storage";
import { sfxTap, unlockSfx } from "@/lib/sfx";
import { Preloader } from "@/components/Preloader";
import { StaffGate } from "@/components/StaffGate";
import { MockupVariant } from "@/components/screens/MockupVariant";
import { crearInicioRecord } from "@/components/screens/variantes/inicio-record";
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
  const variante = useMemo(() => crearInicioRecord(), []);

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
    return <section className="screen" id="s-inicio" />;
  }

  // Copia literal del mockup aprobado: Inicio · «Récord a vencer»
  // (components/screens/variantes/inicio-record.js), sin la píldora del récord.
  return (
    <section
      className="screen"
      id="s-inicio"
      onClick={showPreloader ? undefined : begin}
      style={{ cursor: "pointer" }}
    >
      <AnimatePresence>
        {showPreloader && (
          <Preloader key="preloader" onComplete={finishPreload} />
        )}
      </AnimatePresence>

      {/* Zona secreta (esquina superior derecha) para abrir el panel de staff */}
      <StaffGate />

      {!showPreloader && <MockupVariant pantalla="inicio" variante={variante} />}

      {/* Aviso para el staff si el micrófono está caído (no es parte del diseño) */}
      {avisoMic && !showPreloader && (
        <p
          role="status"
          className="neo"
          style={{
            position: "absolute",
            left: 96,
            right: 96,
            top: 176,
            zIndex: 20,
            margin: 0,
            textAlign: "center",
            fontSize: 30,
            lineHeight: 1.3,
            padding: "16px 32px",
            borderRadius: 32,
            background: "var(--acento)",
            border: "3px solid rgba(255,255,255,.55)",
          }}
        >
          {avisoMic}
        </p>
      )}
    </section>
  );
}
