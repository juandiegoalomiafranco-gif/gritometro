"use client";

import { sfxKey } from "@/lib/sfx";
import { BackspaceIcon } from "@/components/icons";

const ROWS: string[][] = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ñ"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];

interface OnScreenKeyboardProps {
  onKey: (char: string) => void;
  onBackspace: () => void;
  onSpace: () => void;
  disabled?: boolean;
}

/**
 * Teclado tactil en pantalla para totem con la paleta Noraver Garganta:
 * letras y numeros en tarjeta clara (gris #DEDDDC, texto ink, Tondu) y
 * teclas especiales (espacio, borrar) en tarjeta oscura (teal con borde
 * blanco). Altura minima de 64px por tecla para uso tactil a 1 m.
 * El feedback de pulsacion solo anima scale/opacity (Tailwind 4 usa la
 * propiedad CSS `scale`, no `transform`, en las utilidades scale-*).
 */
export function OnScreenKeyboard({
  onKey,
  onBackspace,
  onSpace,
  disabled = false,
}: OnScreenKeyboardProps) {
  const keyClass =
    "card-claro flex h-16 min-w-[2.6rem] flex-1 cursor-pointer items-center justify-center rounded-2xl font-display text-2xl text-[var(--color-ink)] shadow-[0_4px_12px_-6px_rgba(0,0,0,0.3)] transition-[scale,opacity] duration-150 hover:opacity-90 active:scale-95 active:opacity-75 disabled:opacity-40 md:h-[4.5rem] md:text-3xl";
  const specialKeyClass =
    "card-oscuro flex h-16 cursor-pointer items-center justify-center rounded-2xl text-white transition-[scale,opacity] duration-150 hover:opacity-90 active:opacity-75 disabled:opacity-40 md:h-[4.5rem]";

  return (
    <div className="flex w-full max-w-3xl select-none flex-col gap-2">
      {ROWS.map((row, i) => (
        <div key={i} className="flex justify-center gap-2">
          {row.map((char) => (
            <button
              key={char}
              type="button"
              disabled={disabled}
              onClick={() => {
                sfxKey();
                onKey(char);
              }}
              className={keyClass}
            >
              {char}
            </button>
          ))}
        </div>
      ))}
      <div className="flex justify-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            sfxKey();
            onSpace();
          }}
          className={`${specialKeyClass} flex-[4] font-display text-xl tracking-[0.2em] active:scale-[0.98] md:text-2xl`}
        >
          Espacio
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            sfxKey();
            onBackspace();
          }}
          aria-label="Borrar último carácter"
          className={`${specialKeyClass} flex-1 active:scale-95`}
        >
          <BackspaceIcon className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
