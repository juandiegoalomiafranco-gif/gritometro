"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getDifficulty, type DiffLevel } from "@/lib/difficulties";
import {
  addScore,
  clearPosicion,
  loadRun,
  savePartidaPendiente,
  setLastId,
  type RunResult,
} from "@/lib/storage";
import { dispositivo, nuevoIdPartida } from "@/lib/crm/api";
import { encolarPartida, retenerPartida } from "@/lib/crm/outbox";
import type { PartidaPendiente } from "@/lib/storage";
import { sfxSave } from "@/lib/sfx";

const MAX_LEN = 12;

export default function NamePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [run, setRun] = useState<RunResult | null>(null);
  // Evita guardar dos veces con un doble toque.
  const savingRef = useRef(false);

  useEffect(() => {
    const data = loadRun();
    if (!data) {
      router.replace("/");
      return;
    }
    setRun(data);
  }, [router]);

  if (!run) return <section className="screen" id="s-nombre" />;

  const difficulty = getDifficulty(run.difficulty);
  const level: DiffLevel =
    difficulty.levels.find((l) => l.id === run.level) ?? difficulty.levels[0];
  const canSave = name.trim().length > 0;

  const handleSave = (): void => {
    if (!canSave || savingRef.current) return;
    savingRef.current = true;
    sfxSave();
    // El mismo id sirve para el ranking local y para el CRM (Supabase).
    const id = nuevoIdPartida();
    // addScore no lanza (si el ranking local falla, la partida sigue al CRM).
    const entry = addScore(name, run.score, run.level, run.difficulty, id);
    const partida: PartidaPendiente = {
      id: entry.id,
      jugado_en: new Date(entry.timestamp).toISOString(),
      dispositivo: dispositivo(),
      nombre: entry.name,
      dificultad: run.difficulty,
      nivel: level.id,
      nivel_nombre: level.name.slice(0, 24),
      puntaje: run.score,
      ...(run.pico !== undefined ? { pico: run.pico } : {}),
      ...(run.duracionMs !== undefined ? { duracion_ms: run.duracionMs } : {}),
    };
    try {
      // Primero a la cola durable (localStorage): si el navegador se cierra
      // en /contact, la partida igual llega al CRM. Queda retenida mientras
      // el jugador decide si deja su contacto (la retención vence sola).
      encolarPartida(partida);
      retenerPartida(partida.id);
      clearPosicion();
      setLastId(entry.id);
      savePartidaPendiente(partida);
    } catch {
      // sessionStorage bloqueado: /contact no tendrá la partida, pero ya
      // quedó en la cola del CRM.
    }
    router.push("/contact");
  };

  const teclear = (c: string): void =>
    setName((prev) => (prev.length < MAX_LEN ? prev + c : prev));

  // Nombre · COPIA LITERAL del mockup aprobado (docs/mockups/index.html,
  // sección #s-nombre + renderKb). Estilos en app/styles/mockup-screens.css.
  return (
    <section className="screen" id="s-nombre">
      <div className="eyebrow">
        {level.name} · {run.score} puntos
      </div>
      <h2 className="tondu">
        <div>ESCRIBE TU</div>
        <div className="l2">
          <span className="em">NOMBRE</span>
        </div>
      </h2>
      <div className="input">
        {name ? <span>{name}</span> : <span className="ph">TU NOMBRE</span>}
      </div>
      <div className="count">
        {name.length} / {MAX_LEN}
      </div>
      <div className="kb">
        {FILAS.map((fila) => (
          <div className="row" key={fila}>
            {[...fila].map((c) => (
              <div className="k" key={c} role="button" tabIndex={0} onClick={() => teclear(c)}>
                {c}
              </div>
            ))}
          </div>
        ))}
        <div className="row">
          <div
            className="k wide"
            role="button"
            tabIndex={0}
            onClick={() =>
              setName((prev) =>
                prev.length < MAX_LEN && prev.length > 0 && !prev.endsWith(" ") ? prev + " " : prev,
              )
            }
          >
            ESPACIO
          </div>
          <div className="k del" role="button" tabIndex={0} onClick={() => setName((prev) => prev.slice(0, -1))}>
            BORRAR
          </div>
        </div>
      </div>
      <button
        type="button"
        className="cta"
        onClick={handleSave}
        disabled={!canSave}
        style={{ opacity: canSave ? 1 : 0.55 }}
      >
        GUARDAR
      </button>
    </section>
  );
}

/** Teclado del mockup (mismo orden de teclas). */
const FILAS = ["1234567890", "QWERTYUIOP", "ASDFGHJKLÑ", "ZXCVBNM"];
