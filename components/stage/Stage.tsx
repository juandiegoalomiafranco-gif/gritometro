"use client";

/* eslint-disable @next/next/no-img-element -- export estático: SVG servido tal cual desde /public */

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** Tamaño del lienzo del tótem (igual que los mockups). */
export const STAGE_W = 1080;
export const STAGE_H = 1920;

export interface StageApi {
  /** Escala aplicada al lienzo (px de pantalla por px de lienzo). */
  scale: number;
  /** Elemento del lienzo 1080×1920 (null antes de montar). */
  stageRef: React.RefObject<HTMLDivElement | null>;
  /** Convierte coordenadas de pantalla (clientX/Y) a px del lienzo. */
  toStage: (clientX: number, clientY: number) => { x: number; y: number };
}

const StageContext = createContext<StageApi | null>(null);

/** Escala y utilidades del lienzo. Solo dentro de <Stage>. */
export function useStage(): StageApi {
  const ctx = useContext(StageContext);
  if (!ctx) throw new Error("useStage debe usarse dentro de <Stage>");
  return ctx;
}

function medirEscala(): number {
  return Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
}

/**
 * Lienzo fijo de 1080×1920 px (como los mockups) escalado con
 * transform: scale() para caber en el viewport y centrado; el resto del
 * viewport queda en teal. Pinta siempre el sello tQ blanco arriba a la
 * izquierda (left 64, top 60, alto 92) y debajo las pantallas.
 * Estilos en app/styles/mockup-base.css (.stage-viewport, .stage, .tq).
 */
export function Stage({ children }: { children: React.ReactNode }) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState<number | null>(null);

  useLayoutEffect(() => {
    const actualizar = (): void => setScale(medirEscala());
    actualizar();
    window.addEventListener("resize", actualizar);
    window.visualViewport?.addEventListener("resize", actualizar);
    return () => {
      window.removeEventListener("resize", actualizar);
      window.visualViewport?.removeEventListener("resize", actualizar);
    };
  }, []);

  const s = scale ?? 1;

  const toStage = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const r = stageRef.current?.getBoundingClientRect();
      if (!r) return { x: clientX, y: clientY };
      return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
    },
    [s],
  );

  const api = useMemo<StageApi>(
    () => ({ scale: s, stageRef, toStage }),
    [s, toStage],
  );

  return (
    <StageContext.Provider value={api}>
      <div className="stage-viewport">
        <div
          ref={stageRef}
          className="stage"
          style={{
            transform: `translate(-50%, -50%) scale(${s})`,
            // Hasta medir el viewport no se muestra (evita un salto de escala).
            visibility: scale === null ? "hidden" : "visible",
          }}
        >
          <img
            className="tq"
            src="/brand/tq-blanco.svg"
            alt="Tecnoquímicas"
            draggable={false}
          />
          {children}
        </div>
      </div>
    </StageContext.Provider>
  );
}
