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
import { topDelDia } from "@/lib/crm/api";
import type { TopRow } from "@/lib/crm/types";
import { sfxTap } from "@/lib/sfx";
import { MockupVariant } from "@/components/screens/MockupVariant";
import {
  crearTablaLimpia,
  type FilaTabla,
} from "@/components/screens/variantes/ranking-tabla";

type Tab = "all" | DifficultyId;
type Fuente = "nube" | "local";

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
/** Si el CRM no responde en este tiempo, se usa el ranking local. */
const ESPERA_MAX_MS = 2500;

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

async function cargarRanking(tab: Tab, lastId: string | null): Promise<Ranking> {
  // Sin red no se espera a la nube: el ranking local sale de inmediato.
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { filas: rankingLocal(tab), fuente: "local" };
  }
  let nube: TopRow[] | null = null;
  try {
    nube = await Promise.race([
      topDelDia(tab === "all" ? undefined : tab, LIMITE, lastId),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ESPERA_MAX_MS)),
    ]);
  } catch {
    nube = null;
  }
  if (nube === null) return { filas: rankingLocal(tab), fuente: "local" };
  return { filas: mezclarUltima(nube, tab, lastId), fuente: "nube" };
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

  // Carga el ranking de la pestaña (nube con respaldo local), con caché.
  useEffect(() => {
    if (cache[tab]) return;
    let cancelado = false;
    void cargarRanking(tab, getLastId()).then((r) => {
      if (!cancelado) setCache((c) => ({ ...c, [tab]: r }));
    });
    return () => {
      cancelado = true;
    };
  }, [tab, cache]);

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
  const datosKey = `${tab}|${ranking ? ranking.fuente : "cargando"}|${base.map((b) => b.f.id).join(",")}`;

  return (
    <RankingTabla
      key={datosKey}
      cargando={!ranking}
      data={base.map(({ f, pos }) => ({
        n: tituloNombre(f.nombre),
        s: f.puntaje,
        lv: nivelLegible(f.nivel_nombre),
        d: NOMBRE_DIF[f.dificultad],
        k: DIFF_RANK[f.dificultad],
        me: f.id === lastId,
        pos,
      }))}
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
