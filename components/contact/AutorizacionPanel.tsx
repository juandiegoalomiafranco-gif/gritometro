"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { AUTORIZACION_COMPLETA } from "@/lib/crm/autorizacion";
import { sfxTap } from "@/lib/sfx";

interface AutorizacionPanelProps {
  open: boolean;
  onClose: () => void;
  /** Marca la casilla de autorización y cierra el panel. */
  onAccept: () => void;
}

/**
 * Panel con el texto completo de la autorización de tratamiento de datos
 * (Ley 1581 de 2012). El velo es teal translúcido (sin negro) y el texto va
 * en Myriad Pro, con scroll propio porque el body del tótem no hace scroll.
 */
export function AutorizacionPanel({
  open,
  onClose,
  onAccept,
}: AutorizacionPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // Indica que hay más texto abajo hasta que se llega al final.
  const [alFinal, setAlFinal] = useState(false);
  const revisarScroll = (el: HTMLDivElement | null): void => {
    if (!el) return;
    setAlFinal(el.scrollTop + el.clientHeight >= el.scrollHeight - 8);
  };

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="autorizacion"
          className="absolute inset-0 z-50 flex items-center justify-center bg-[rgba(0,92,98,0.72)] px-[96px] py-[200px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="autorizacion-titulo"
            className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-[2rem] bg-white text-[var(--color-teal)] shadow-[0_24px_64px_rgba(0,92,98,0.35)]"
            initial={{ y: 32, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 32, scale: 0.98 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="autorizacion-titulo"
              className="font-display px-10 pb-4 pt-9 text-[3.25rem]"
            >
              Autorización de datos personales
            </h2>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div
                ref={revisarScroll}
                onScroll={(e) => revisarScroll(e.currentTarget)}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-10 pb-6"
              >
                <p className="font-legal whitespace-pre-line text-[2.1rem] leading-snug">
                  {AUTORIZACION_COMPLETA}
                </p>
              </div>
              {!alFinal && (
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 bottom-0 flex h-28 items-end justify-center pb-2"
                  style={{
                    background:
                      "linear-gradient(to top, #FFFFFF 35%, rgba(255,255,255,0.85) 60%, rgba(255,255,255,0))",
                  }}
                >
                  <span className="font-legal text-[1.6rem] text-[var(--color-teal)]">
                    Desliza para leer todo ↓
                  </span>
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-4 border-t-2 border-[var(--color-claro)] px-10 py-6">
              <button
                ref={closeRef}
                type="button"
                onClick={() => {
                  sfxTap();
                  onClose();
                }}
                className="font-display min-h-16 cursor-pointer rounded-full border-[3px] border-[var(--color-teal)] px-10 py-4 text-[2.25rem] tracking-[0.06em] transition-transform duration-200 active:scale-95"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => {
                  sfxTap();
                  onAccept();
                }}
                className="font-display min-h-16 cursor-pointer rounded-full bg-[var(--color-teal)] px-10 py-4 text-[2.25rem] tracking-[0.06em] text-white shadow-[0_8px_0_rgba(0,92,98,0.25)] transition-transform duration-200 active:scale-95"
              >
                Acepto
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
