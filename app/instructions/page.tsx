"use client";

/* eslint-disable @next/next/no-img-element -- export estático: SVG servidos tal cual */

import { useRouter } from "next/navigation";
import { sfxTap } from "@/lib/sfx";
import { ORDEN_TARJETAS } from "@/lib/brand";

/*
 * Cómo funciona · COPIA LITERAL del mockup aprobado (docs/mockups/index.html,
 * sección #s-como + renderSteps). Estilos en app/styles/mockup-screens.css.
 */

/* Íconos lineales del mockup (trazo del color del texto) */
const Mic = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" width="110">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6" />
  </svg>
);
const Wave = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" width="110">
    <path d="M2 12h3l2.5-6 4 12 3-8 2 4h5.5" />
  </svg>
);
const Trophy = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" width="110">
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" />
  </svg>
);

const STEPS = [
  { n: "01", t: "Acércate", d: "Párate frente al micrófono.", Icon: Mic },
  { n: "02", t: "Grita", d: "Con toda tu potencia, sin soltar el grito.", Icon: Wave },
  { n: "03", t: "Supéralo", d: "Sube de nivel y llega a legendario.", Icon: Trophy },
];

export default function InstructionsPage() {
  const router = useRouter();
  return (
    <section className="screen" id="s-como">
      <img className="logo" src="/brand/noraver-garganta-blanco.svg" alt="Noraver Garganta" draggable={false} />
      <h2 className="tondu">
        CÓMO <span className="em">FUNCIONA</span>
      </h2>
      <div className="steps">
        {STEPS.map(({ n, t, d, Icon }, i) => (
          <div key={n} className={`step card ${ORDEN_TARJETAS[i]}`}>
            <div className="num">{n}</div>
            <div style={{ flex: 1 }}>
              <h4>{t}</h4>
              <p>{d}</p>
            </div>
            <div className="ico">
              <Icon />
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="cta"
        onClick={() => {
          sfxTap();
          router.push("/difficulty");
        }}
      >
        COMENZAR
      </button>
    </section>
  );
}
