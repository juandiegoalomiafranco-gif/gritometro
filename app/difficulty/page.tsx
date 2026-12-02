"use client";

/* eslint-disable @next/next/no-img-element -- export estático: SVG servidos tal cual */

import { useRouter } from "next/navigation";
import { DIFFICULTIES, DIFFICULTY_ORDER } from "@/lib/difficulties";
import { saveDifficulty } from "@/lib/storage";
import { sfxTap } from "@/lib/sfx";
import { ORDEN_TARJETAS, SUPERFICIE } from "@/lib/brand";

/*
 * Elige tu desafío · COPIA LITERAL del mockup aprobado (docs/mockups/index.html,
 * sección #s-desafio + renderDesafio): mismos 5 segundos en las tres, chip del
 * multiplicador, misma espora oficial y barras 1·2·3.
 * Estilos en app/styles/mockup-screens.css.
 */

const NOMBRE: Record<string, string> = { easy: "Fácil", medium: "Intermedio", hard: "Difícil" };

export default function DifficultyPage() {
  const router = useRouter();

  return (
    <section className="screen" id="s-desafio">
      <div className="eyebrow">Nivel de exigencia</div>
      <h2 className="tondu">
        ELIGE TU <span className="em">DESAFÍO</span>
      </h2>
      <div className="cards">
        {DIFFICULTY_ORDER.map((id, i) => {
          const d = DIFFICULTIES[id];
          const tone = ORDEN_TARJETAS[i];
          // Espora teal sobre superficie blanca/gris; blanca sobre verde claro o teal.
          const src =
            tone === "claro" && SUPERFICIE !== "verde"
              ? "/brand/espora-teal.svg"
              : "/brand/espora.svg";
          return (
            <div
              key={id}
              role="button"
              tabIndex={0}
              className={`dcard card ${tone}`}
              onClick={() => {
                sfxTap();
                saveDifficulty(id);
                router.push("/play");
              }}
            >
              <div className="esp">
                <img src={src} alt="" draggable={false} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h4>{NOMBRE[id]}</h4>
                <div style={{ display: "flex", gap: 12 }}>
                  <span className="mech">5 segundos</span>
                  <span className="mech">x{String(d.scoreMultiplier).replace(".", ",")}</span>
                </div>
              </div>
              <div className="bars">
                {[0, 1, 2].map((k) => (
                  <i key={k} className={k <= i ? "f" : ""} style={{ height: 32 + k * 28 }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="cta ghost"
        onClick={() => {
          sfxTap();
          router.push("/instructions");
        }}
      >
        ← VOLVER
      </button>
    </section>
  );
}
