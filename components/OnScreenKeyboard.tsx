"use client";

import { sfxKey } from "@/lib/sfx";
import { BackspaceIcon } from "@/components/icons";

/**
 * nombre: letras mayúsculas, números y espacio (pantalla /name).
 * correo: minúsculas, números, @ . _ - y atajos de dominio (pantalla /contact).
 * celular: teclado numérico grande (pantalla /contact).
 */
export type KeyboardVariant = "nombre" | "correo" | "celular";

const LAYOUTS: Record<KeyboardVariant, string[][]> = {
  nombre: [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L", "Ñ"],
    ["Z", "X", "C", "V", "B", "N", "M"],
  ],
  correo: [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", "_"],
    ["z", "x", "c", "v", "b", "n", "m", ".", "-"],
  ],
  celular: [
    ["1", "2", "3"],
    ["4", "5", "6"],
    ["7", "8", "9"],
  ],
};

/** Atajos que escriben varios caracteres de una vez (solo en «correo»). */
const EMAIL_SHORTCUTS = ["@", "@gmail.com", "@hotmail.com", ".com", ".co"];

interface OnScreenKeyboardProps {
  /** Recibe una tecla o un atajo completo (p. ej. "@gmail.com"). */
  onKey: (text: string) => void;
  onBackspace: () => void;
  /** Solo se muestra en la variante «nombre». */
  onSpace?: () => void;
  variant?: KeyboardVariant;
  disabled?: boolean;
  className?: string;
}

/**
 * Teclado táctil en pantalla para el tótem con la paleta Noraver Garganta:
 * teclas normales en tarjeta blanca con texto teal (Tondu en nombre y
 * celular; Neo Sans en minúsculas para el correo) y teclas especiales
 * (espacio, borrar, atajos) en verde claro de marca con borde blanco.
 * La altura de las teclas sale del alto de la pantalla (vh) para que todo
 * quepa en el 1080×1920 del tótem y en pantallas más bajas.
 * El feedback de pulsación solo anima scale/opacity (Tailwind 4 usa la
 * propiedad CSS `scale`, no `transform`, en las utilidades scale-*).
 */
export function OnScreenKeyboard({
  onKey,
  onBackspace,
  onSpace,
  variant = "nombre",
  disabled = false,
  className = "",
}: OnScreenKeyboardProps) {
  const rows = LAYOUTS[variant];
  const isNumeric = variant === "celular";
  const isEmail = variant === "correo";

  // nombre: 5,2 vh (≈100 px en el tótem); correo tiene una fila más (4,6 vh);
  // celular: teclas más altas pero en un bloque angosto (5,2 vh).
  const keyHeight =
    variant === "correo"
      ? "h-[clamp(3rem,4.6vh,5.5rem)]"
      : "h-[clamp(3.25rem,5.2vh,6.25rem)]";
  const keyFont = isEmail
    ? "font-sans text-[clamp(1.5rem,2.4vh,2.75rem)] normal-case"
    : "font-display text-[clamp(1.6rem,2.6vh,3rem)]";

  const keyClass = `flex ${keyHeight} min-w-0 flex-1 cursor-pointer items-center justify-center rounded-2xl bg-white text-[var(--color-teal)] shadow-[0_6px_0_rgba(0,92,98,0.22)] transition-[scale,opacity] duration-150 hover:opacity-90 active:scale-95 active:opacity-75 disabled:opacity-40 ${keyFont}`;
  const specialKeyClass = `flex ${keyHeight} cursor-pointer items-center justify-center rounded-2xl bg-[var(--color-onda)] text-white shadow-[inset_0_0_0_3px_rgba(255,255,255,0.55),0_6px_0_rgba(0,92,98,0.22)] transition-[scale,opacity] duration-150 hover:opacity-90 active:scale-95 active:opacity-75 disabled:opacity-40`;

  const press = (text: string): void => {
    sfxKey();
    onKey(text);
  };

  const backspace = (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        sfxKey();
        onBackspace();
      }}
      aria-label="Borrar último carácter"
      className={`${specialKeyClass} flex-1`}
    >
      <BackspaceIcon className="h-[clamp(1.75rem,2.6vh,3rem)] w-[clamp(1.75rem,2.6vh,3rem)]" />
    </button>
  );

  return (
    <div
      className={`flex w-full select-none flex-col gap-[clamp(0.5rem,0.8vh,0.9rem)] ${
        isNumeric ? "max-w-xl" : "max-w-4xl"
      } ${className}`}
    >
      {rows.map((row, i) => (
        <div key={i} className="flex justify-center gap-[clamp(0.4rem,0.7vh,0.8rem)]">
          {row.map((char) => (
            <button
              key={char}
              type="button"
              disabled={disabled}
              onClick={() => press(char)}
              className={keyClass}
              style={
                // Filas cortas: las teclas conservan el ancho de una fila de 10.
                !isNumeric && row.length < 10
                  ? { flex: `0 1 calc((100% - 9 * 0.7vh) / 10)` }
                  : undefined
              }
            >
              {char}
            </button>
          ))}
        </div>
      ))}

      {variant === "nombre" && (
        <div className="flex justify-center gap-[clamp(0.4rem,0.7vh,0.8rem)]">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              sfxKey();
              onSpace?.();
            }}
            className={`${specialKeyClass} font-display flex-[4] text-[clamp(1.25rem,2vh,2.25rem)] tracking-[0.16em]`}
          >
            Espacio
          </button>
          {backspace}
        </div>
      )}

      {isEmail && (
        <div className="flex justify-center gap-[clamp(0.4rem,0.7vh,0.8rem)]">
          {EMAIL_SHORTCUTS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => press(s)}
              className={`${specialKeyClass} font-sans min-w-0 px-2 text-[clamp(1rem,1.6vh,1.9rem)] normal-case ${
                s.length > 10 ? "flex-[3]" : s.length > 4 ? "flex-[2.4]" : "flex-1"
              }`}
            >
              {s}
            </button>
          ))}
          {backspace}
        </div>
      )}

      {isNumeric && (
        <div className="flex justify-center gap-[clamp(0.4rem,0.7vh,0.8rem)]">
          <button
            type="button"
            disabled={disabled}
            onClick={() => press("0")}
            className={`${keyClass} flex-[2]`}
          >
            0
          </button>
          {backspace}
        </div>
      )}
    </div>
  );
}
