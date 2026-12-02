"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getDifficulty, type DifficultyId } from "@/lib/difficulties";
import {
  clearRun,
  getLastId,
  getPosicion,
  loadPartidaPendiente,
  requestFreshIntro,
  topToday,
  type ScoreEntry,
} from "@/lib/storage";
import { registroEnCurso, topDelDia } from "@/lib/crm/api";
import type { TopRow } from "@/lib/crm/types";
import { sfxTap } from "@/lib/sfx";
import { MockupVariant } from "@/components/screens/MockupVariant";
import {
  crearTablaLimpia,
  type FilaTabla,
} from "@/components/screens/variantes/ranking-tabla";

type Tab = "all" | DifficultyId;
/** previa = local mientras llega la nube; local = sin conexión. */
type Fuente = "nube" | "previa" | "local";

interface Ranking {
  filas: TopRow[];
  fuente: Fuente;
}

const TABS: { id: Tab; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "easy", label: "Fácil" },
  { id: "medium", label: "Intermedio" },
  { id: "hard", label: "Difícil" },
];

/** Filas que se piden al CRM (para ubicar al jugador si quedó del 6 al 10). */
const LIMITE = 10;
/** Si el CRM no responde en este tiempo, se queda el ranking local. */
const ESPERA_MAX_MS = 6000;

const DIFF_RANK: Record<DifficultyId, 1 | 2 | 3> = { easy: 1, medium: 2, hard: 3 };

function nivelNombre(e: ScoreEntry): string {
  const diff = getDifficulty(e.difficulty);
  return (diff.levels.find((l) => l.id === e.level) ?? diff.levels[0]).name;
}

function aTopRow(e: ScoreEntry): TopRow {
  return {
    id: e.id,
    nombre: e.name,
    puntaje: e.score,
    nivel: e.level,
    nivel_nombre: nivelNombre(e),
    dificultad: e.difficulty,
    jugado_en: new Date(e.timestamp).toISOString(),
  };
}

function rankingLocal(tab: Tab): TopRow[] {
  return topToday(tab === "all" ? undefined : tab, LIMITE).map(aTopRow);
}

/**
 * Si la partida recién guardada aún no aparece en la nube (quedó en la cola
 * de envío), se mezcla la copia local para que el jugador se vea igual.
 */
function mezclarUltima(filas: TopRow[], tab: Tab, lastId: string | null): TopRow[] {
  if (!lastId || filas.some((f) => f.id === lastId)) return filas;
  const local = topToday(tab === "all" ? undefined : tab, 500).find(
    (e) => e.id === lastId,
  );
  if (!local) return filas;
  return [...filas, aTopRow(local)]
    .sort((a, b) => b.puntaje - a.puntaje)
    .slice(0, LIMITE);
}

/** Puesto del jugador en el ranking local completo (con empates). */
function puestoLocal(tab: Tab, lastId: string): { f: TopRow; pos: number } | null {
  const todas = topToday(tab === "all" ? undefined : tab, 500);
  const i = todas.findIndex((e) => e.id === lastId);
  if (i < 0) return null;
  const pos = todas.findIndex((e) => e.score === todas[i].score) + 1;
  return { f: aTopRow(todas[i]), pos };
}

/**
 * Top de la nube, en segundo plano. Espera primero el envío de la partida
 * recién jugada (si sigue en curso) para que ya aparezca. null si no hay
 * conexión o el CRM no responde a tiempo.
 */
async function cargarNube(tab: Tab, lastId: string | null): Promise<TopRow[] | null> {
  const consulta = (async () => {
    const pendiente = registroEnCurso(lastId);
    if (pendiente) await pendiente;
    return topDelDia(tab === "all" ? undefined : tab, LIMITE, lastId);
  })();
  try {
    const nube = await Promise.race([
      consulta,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ESPERA_MAX_MS)),
    ]);
    return nube === null ? null : mezclarUltima(nube, tab, lastId);
  } catch {
    return null;
  }
}

/** «JUAN DIEGO» → «Juan Diego» (como en el mockup, en Neo Sans). */
function tituloNombre(n: string): string {
  return n
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_m, sp: string, c: string) => sp + c.toUpperCase());
}

/** «¡MEGAGRITO!» → «¡Megagrito!», «Grito Fuerte» → «Grito fuerte». */
function nivelLegible(n: string): string {
  const t = n.toLowerCase();
  const i = t.search(/\p{L}/u);
  return i < 0 ? t : t.slice(0, i) + t[i].toUpperCase() + t.slice(i + 1);
}

const NOMBRE_DIF: Record<DifficultyId, string> = { easy: "Fácil", medium: "Intermedio", hard: "Difícil" };
/** Filas de la tabla del mockup. */
const FILAS_TABLA = 8;

export default function LeaderboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [cache, setCache] = useState<Partial<Record<Tab, Ranking>>>({});
  const [lastId, setLastIdState] = useState<string | null>(null);
  const [posicionDia, setPosicionDia] = useState<number | null>(null);
  const [mia, setMia] = useState<TopRow | null>(null);

  // Datos de la sesión del jugador (sin contacto).
  useEffect(() => {
    const id = getLastId();
    setLastIdState(id);
    setPosicionDia(getPosicion(id));
    const p = loadPartidaPendiente();
    if (p && p.id === id) {
      setMia({
        id: p.id,
        nombre: p.nombre,
        puntaje: p.puntaje,
        nivel: p.nivel,
        nivel_nombre: p.nivel_nombre,
        dificultad: p.dificultad,
        jugado_en: p.jugado_en,
      });
    }
  }, []);

  // Carga la pestaña una sola vez: el ranking local sale al instante (en un
  // solo tótem es el mismo de la nube) y la nube lo reemplaza en segundo
  // plano. La tabla solo se vuelve a animar si cambia algo de lo que se ve.
  const pedidas = useRef(new Set<Tab>());
  useEffect(() => {
    if (pedidas.current.has(tab)) return;
    pedidas.current.add(tab);
    const id = getLastId();
    const sinRed = typeof navigator !== "undefined" && navigator.onLine === false;
    setCache((c) => ({ ...c, [tab]: { filas: rankingLocal(tab), fuente: sinRed ? "local" : "previa" } }));
    if (sinRed) return;
    void cargarNube(tab, id).then((nube) => {
      if (!nube) return;
      setPosicionDia(getPosicion(id));
      setCache((c) => ({ ...c, [tab]: { filas: nube, fuente: "nube" } }));
    });
  }, [tab]);

  const handleReplay = (): void => {
    sfxTap();
    clearRun();
    // El siguiente ciclo arranca con la intro de marca completa.
    requestFreshIntro();
    router.push("/");
  };

  const ranking = cache[tab];
  const filas = ranking?.filas ?? [];
  // Puesto con empates (1, 1, 3…), igual que el puesto que calcula el CRM.
  const puesto = (i: number): number =>
    filas.findIndex((f) => f.puntaje === filas[i].puntaje) + 1;
  const miIndex = lastId ? filas.findIndex((f) => f.id === lastId) : -1;

  // Filas de la tabla: top 8; si el jugador quedó más abajo, ocupa la última fila con su puesto real.
  const base = filas.slice(0, FILAS_TABLA).map((f, i) => ({ f, pos: puesto(i) }));
  let propia: { f: TopRow; pos: number } | null = null;
  if (miIndex >= FILAS_TABLA) propia = { f: filas[miIndex], pos: puesto(miIndex) };
  else if (miIndex === -1 && tab === "all" && ranking?.fuente === "nube" && mia && posicionDia)
    propia = { f: mia, pos: posicionDia };
  else if (miIndex === -1 && lastId && ranking && ranking.fuente !== "nube")
    propia = puestoLocal(tab, lastId);
  if (propia) base.splice(FILAS_TABLA - 1, base.length, propia);

  const n = filas.length;
  const sub =
    (n === 0
      ? "Aún no hay jugadores hoy"
      : n >= LIMITE
        ? "Los mejores de hoy"
        : `${n} ${n === 1 ? "jugador" : "jugadores"} hoy`) +
    (ranking?.fuente === "local" ? " · sin conexión" : "");

  const tabIndex = TABS.findIndex((t) => t.id === tab);
  const data: FilaTabla[] = base.map(({ f, pos }) => ({
    n: tituloNombre(f.nombre),
    s: f.puntaje,
    lv: nivelLegible(f.nivel_nombre),
    d: NOMBRE_DIF[f.dificultad],
    k: DIFF_RANK[f.dificultad],
    me: f.id === lastId,
    pos,
  }));
  // La clave sale de lo que se ve (no de los ids): si la nube trae lo mismo
  // que el ranking local, la tabla no se vuelve a montar ni a animar.
  const datosKey = `${tab}|${sub}|${JSON.stringify(data)}`;

  // Primer pintado (antes de leer el ranking local): sin tabla, para no
  // animarla dos veces.
  if (!ranking) return <section className="screen" id="s-ranking" />;

  return (
    <RankingTabla
      key={datosKey}
      cargando={false}
      data={data}
      tab={tabIndex}
      sub={sub}
      onTab={(i) => {
        sfxTap();
        setTab(TABS[i].id);
      }}
      onReplay={handleReplay}
    />
  );
}

/**
 * Ranking · COPIA LITERAL del mockup aprobado «Tabla limpia»
 * (components/screens/variantes/ranking-tabla.js) con los datos reales.
 */
function RankingTabla({
  cargando,
  data,
  tab,
  sub,
  onTab,
  onReplay,
}: {
  cargando: boolean;
  data: FilaTabla[];
  tab: number;
  sub: string;
  onTab: (i: number) => void;
  onReplay: () => void;
}) {
  const variante = useMemo(
    () => crearTablaLimpia({ DATA: data, TAB: tab, SUB: cargando ? "Cargando…" : sub }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const onTabRef = useRef(onTab);
  onTabRef.current = onTab;
  const onReplayRef = useRef(onReplay);
  onReplayRef.current = onReplay;
  return (
    <section className="screen" id="s-ranking">
      <MockupVariant
        pantalla="ranking"
        variante={variante}
        onMount={(root) => {
          root.querySelectorAll<HTMLElement>("[data-tab]").forEach((b) => {
            b.style.cursor = "pointer";
            b.addEventListener("click", () => onTabRef.current(Number(b.dataset.tab)));
          });
          root.querySelector(".cta")?.addEventListener("click", () => onReplayRef.current());
        }}
      />
    </section>
  );
}
