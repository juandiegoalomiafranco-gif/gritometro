"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { SlideMask } from "@/components/TextFx";
import { NoraverLogo } from "@/components/NoraverLogo";
import { sfxTap } from "@/lib/sfx";
import { MicIcon, ShieldIcon, WaveIcon } from "@/components/icons";
import type { SVGProps } from "react";

interface Step {
  index: string;
  title: string;
  text: string;
  Icon: (props: SVGProps<SVGSVGElement>) => React.ReactElement;
}

const STEPS: Step[] = [
  {
    index: "01",
    title: "Acércate",
    text: "Ubícate frente al micrófono de medición.",
    Icon: MicIcon,
  },
  {
    index: "02",
    title: "Grita",
    text: "Con toda tu potencia, sostenido por unos segundos.",
    Icon: WaveIcon,
  },
  {
    index: "03",
    title: "Supéralo",
    text: "Noraver protege tu garganta. ¿Llegarás a legendario?",
    Icon: ShieldIcon,
  },
];

export default function InstructionsPage() {
  const router = useRouter();
  // Con movimiento reducido las piezas aparecen ya en su sitio (sin desplazamiento).
  const reduce = useReducedMotion();

  return (
    <main className="relative flex h-dvh w-full flex-col items-center justify-center gap-12 overflow-hidden px-8">
      <div className="flex flex-col items-center gap-6">
        {/* Logo Noraver Garganta centrado sobre el título (el BrandFrame ya
            pone el sm arriba a la izquierda y el tQ en el pie). */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <NoraverLogo size="md" />
        </motion.div>
        {/* Título de dos colores: primera parte blanca, segunda en el negro
            del wordmark Noraver. */}
        <h1 className="font-display text-center text-[clamp(2.2rem,6vw,4.5rem)] portrait:text-[clamp(2.6rem,8vmin,6rem)]">
          <span className="text-white">
            <SlideMask text="CÓMO" delay={0.1} />
          </span>{" "}
          <span className="text-[var(--color-ink)]">
            <SlideMask text="FUNCIONA" delay={0.22} />
          </span>
        </h1>
      </div>

      {/* Índice editorial numerado: en vertical, filas apiladas a lo ancho.
          Las tarjetas alternan claro / oscuro / claro. */}
      <div className="grid w-full max-w-5xl gap-5 md:grid-cols-3 portrait:max-w-3xl portrait:grid-cols-1">
        {STEPS.map((step, i) => {
          const claro = i % 2 === 0;
          return (
            <motion.div
              key={step.index}
              className={`flex flex-col gap-5 rounded-3xl px-7 py-8 text-left portrait:flex-row portrait:items-center portrait:gap-8 portrait:py-7 ${
                claro ? "card-claro" : "card-oscuro"
              }`}
              initial={reduce ? false : { opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.5,
                delay: 0.3 + i * 0.13,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <div className="flex items-start justify-between portrait:shrink-0 portrait:flex-col portrait:items-center portrait:gap-3">
                <span
                  className={`font-score text-5xl leading-none md:text-6xl ${
                    claro ? "text-[var(--color-teal)]" : "text-white"
                  }`}
                >
                  {step.index}
                </span>
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full border-2 ${
                    claro
                      ? "border-[var(--color-teal)] text-[var(--color-teal)]"
                      : "border-white text-white"
                  }`}
                >
                  <step.Icon className="h-6 w-6" />
                </span>
              </div>
              <div className="flex flex-col gap-2">
                <h2
                  className={`font-display text-2xl md:text-3xl ${
                    claro ? "text-[var(--color-ink)]" : "text-white"
                  }`}
                >
                  {step.title}
                </h2>
                <p
                  className={`text-base font-medium leading-relaxed md:text-lg ${
                    claro ? "text-[var(--color-ink)]/85" : "text-white"
                  }`}
                >
                  {step.text}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.button
        type="button"
        onClick={() => {
          sfxTap();
          router.push("/difficulty");
        }}
        className="cursor-pointer rounded-full bg-white px-12 py-5 font-display text-xl tracking-[0.06em] text-[var(--color-teal)] shadow-[0_10px_30px_-10px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.03] active:scale-95 md:text-2xl"
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.75 }}
      >
        Comenzar
      </motion.button>
    </main>
  );
}
