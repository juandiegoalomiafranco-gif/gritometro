"use client";

import type { Dificultad, Resumen } from "@/lib/crm/types";
import { DIFICULTADES, DIFICULTAD_LABEL, fmtNumero } from "@/components/crm/formato";

/* Colores de marca (sin negro): teal, verde claro, gris Noraver y blanco. */
const TEAL = "#0099A2";
const ONDA = "#1FA4A8";
const CLARO = "#DEDDDC";

/**
 * Barras de partidas por hora (hora de Bogotá), en SVG propio.
 * Muestra al menos la franja 8:00–20:00 y se amplía si hubo partidas
 * antes o después. La hora con más partidas va en teal; las demás en
 * verde claro.
 */
export function BarrasPorHora({ porHora }: { porHora: Resumen["por_hora"] }) {
  const mapa = new Map<number, number>();
  for (const { hora, partidas } of porHora) mapa.set(hora, partidas);
  const horas = porHora.map((h) => h.hora);
  const desde = Math.max(0, Math.min(8, ...horas));
  const hasta = Math.min(23, Math.max(20, ...horas));
  const filas: { hora: number; n: number }[] = [];
  for (let h = desde; h <= hasta; h++) filas.push({ hora: h, n: mapa.get(h) ?? 0 });
  const max = Math.max(1, ...filas.map((f) => f.n));
  const total = filas.reduce((s, f) => s + f.n, 0);

  const ANCHO_BARRA = 48;
  const ALTO = 240;
  const BASE = ALTO - 34; // espacio para la hora
  const TECHO = 30; // espacio para el valor
  const ancho = filas.length * ANCHO_BARRA;

  const pico = filas.reduce((a, b) => (b.n > a.n ? b : a), filas[0]);
  const resumenAria =
    total === 0
      ? "Sin partidas por hora."
      : `Partidas por hora. La hora con más partidas fue las ${pico.hora}:00 con ${pico.n}.`;

  return (
    <>
    {/* Celular: una fila por hora en HTML (el SVG escalado quedaría ilegible). */}
    <ul className="flex flex-col gap-1.5 sm:hidden" aria-label={resumenAria}>
      {filas.map((f) => (
        <li key={f.hora} className="grid grid-cols-[3.25rem_1fr_2.5rem] items-center gap-2 text-[#0099A2]">
          <span className={`text-base ${f.n > 0 ? "" : "opacity-60"}`}>{f.hora}h</span>
          <span className="h-4 overflow-hidden rounded-full bg-[#DEDDDC]">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${f.n === 0 ? 0 : Math.max(4, (f.n / max) * 100)}%`,
                background: f.n > 0 && f.n === max ? TEAL : ONDA,
              }}
            />
          </span>
          <span className="text-right font-score text-lg">{f.n > 0 ? f.n : ""}</span>
        </li>
      ))}
    </ul>
    <svg
      viewBox={`0 0 ${ancho} ${ALTO}`}
      role="img"
      aria-label={resumenAria}
      className="hidden h-auto max-h-72 w-full sm:block"
    >
      {/* Línea base */}
      <line x1={0} x2={ancho} y1={BASE} y2={BASE} stroke={CLARO} strokeWidth={2} />
      {filas.map((f, i) => {
        const alto = f.n === 0 ? 0 : Math.max(6, ((BASE - TECHO) * f.n) / max);
        const x = i * ANCHO_BARRA + 8;
        const w = ANCHO_BARRA - 16;
        const esPico = f.n > 0 && f.n === max;
        return (
          <g key={f.hora}>
            {alto > 0 && (
              <rect
                x={x}
                y={BASE - alto}
                width={w}
                height={alto}
                rx={8}
                fill={esPico ? TEAL : ONDA}
              />
            )}
            {f.n > 0 && (
              <text
                x={x + w / 2}
                y={BASE - alto - 8}
                textAnchor="middle"
                fontSize={18}
                fill={TEAL}
                className="font-score"
              >
                {f.n}
              </text>
            )}
            <text
              x={x + w / 2}
              y={ALTO - 8}
              textAnchor="middle"
              fontSize={16}
              fill={TEAL}
              opacity={f.n > 0 ? 1 : 0.6}
            >
              {f.hora}h
            </text>
          </g>
        );
      })}
    </svg>
    </>
  );
}

/** Barra horizontal con su etiqueta y cifra, para las distribuciones. */
function BarraH({
  etiqueta,
  valor,
  max,
  detalle,
  fuerte = false,
}: {
  etiqueta: string;
  valor: number;
  max: number;
  detalle?: string;
  fuerte?: boolean;
}) {
  const pct = max > 0 ? Math.max(valor > 0 ? 4 : 0, (valor / max) * 100) : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="truncate text-lg text-[#0099A2]">{etiqueta}</span>
        <span className="font-score text-2xl text-[#0099A2]">{fmtNumero(valor)}</span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-[#DEDDDC]">
        <div
          className="h-full rounded-full"
          style={{ width: `${pct}%`, background: fuerte ? TEAL : ONDA }}
        />
      </div>
      {detalle && <span className="text-sm text-[#0099A2]/80">{detalle}</span>}
    </div>
  );
}

export function PorDificultad({
  porDificultad,
}: {
  porDificultad: Resumen["por_dificultad"];
}) {
  const max = Math.max(
    0,
    ...DIFICULTADES.map((d) => porDificultad[d]?.partidas ?? 0),
  );
  return (
    <div className="flex flex-col gap-4">
      {DIFICULTADES.map((d: Dificultad) => {
        const x = porDificultad[d];
        const n = x?.partidas ?? 0;
        return (
          <BarraH
            key={d}
            etiqueta={DIFICULTAD_LABEL[d]}
            valor={n}
            max={max}
            fuerte={n > 0 && n === max}
            detalle={
              x
                ? `Promedio ${fmtNumero(x.promedio)} · Máximo ${fmtNumero(x.maximo)}`
                : "Sin partidas"
            }
          />
        );
      })}
    </div>
  );
}

/** «¡MEGAGRITO!» → «¡Megagrito!», «Voz Normal» se mantiene (Title Case). */
export function nivelLegible(nombre: string): string {
  return nombre
    .toLocaleLowerCase("es-CO")
    .replace(/(^|\s)([^\p{L}]*)(\p{L})/gu, (_, sep: string, pre: string, letra: string) =>
      `${sep}${pre}${letra.toLocaleUpperCase("es-CO")}`,
    );
}

/**
 * Partidas por nivel. Con `porNivelDificultad` cada fila es un nivel DE una
 * dificultad («Grito · Intermedio»): «Voz» de Fácil y de Difícil no se
 * mezclan. Sin ese dato, se agrupa por nombre normalizado.
 */
export function PorNivel({
  porNivel,
  porNivelDificultad,
}: {
  porNivel: Resumen["por_nivel"];
  porNivelDificultad?: Resumen["por_nivel_dificultad"];
}) {
  let filas: { clave: string; etiqueta: string; n: number }[];
  if (porNivelDificultad && porNivelDificultad.length > 0) {
    filas = porNivelDificultad.map((x) => ({
      clave: `${x.dificultad}-${x.nivel}`,
      etiqueta: `${nivelLegible(x.nivel_nombre)} · ${DIFICULTAD_LABEL[x.dificultad]}`,
      n: x.partidas,
    }));
  } else {
    const agrupado = new Map<string, number>();
    for (const [nombre, n] of Object.entries(porNivel)) {
      const k = nivelLegible(nombre);
      agrupado.set(k, (agrupado.get(k) ?? 0) + n);
    }
    filas = [...agrupado].map(([k, n]) => ({ clave: k, etiqueta: k, n }));
  }
  filas.sort((a, b) => b.n - a.n || a.etiqueta.localeCompare(b.etiqueta, "es"));
  if (filas.length === 0) {
    return <p className="text-lg text-[#0099A2]/80">Sin partidas.</p>;
  }
  const max = filas[0].n;
  return (
    <div className="flex flex-col gap-4">
      {filas.map((f, i) => (
        <BarraH key={f.clave} etiqueta={f.etiqueta} valor={f.n} max={max} fuerte={i === 0} />
      ))}
    </div>
  );
}
