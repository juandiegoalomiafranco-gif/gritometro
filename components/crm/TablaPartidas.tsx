"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PartidaConContacto } from "@/lib/crm/types";
import { TecladoCrm } from "@/components/crm/TecladoCrm";
import { DIFICULTAD_LABEL, fmtHora, fmtNumero } from "@/components/crm/formato";

type Orden = "recientes" | "puntaje";

interface TablaPartidasProps {
  partidas: PartidaConContacto[];
  /** Tótem: teclado en pantalla para la búsqueda y letra más grande. */
  teclado?: boolean;
  /**
   * Moderación (solo /crm): borra una partida, p. ej. un nombre ofensivo en el
   * top público. Devuelve un mensaje de error o null.
   */
  onBorrar?: (id: string) => Promise<string | null>;
}

/** Tiempo para confirmar el borrado con el segundo toque. */
const CONFIRMAR_MS = 4000;

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** «Sí · 17:33»; la versión aceptada va aparte (title y CSV). */
function autorizacion(p: PartidaConContacto): string {
  if (!p.contacto) return "—";
  return `Sí · ${fmtHora(p.contacto.acepta_en)}`;
}

function detalleAutorizacion(p: PartidaConContacto): string | undefined {
  if (!p.contacto) return undefined;
  return `Autorización aceptada a las ${fmtHora(p.contacto.acepta_en)} · versión ${p.contacto.version_autorizacion}`;
}

/** Botón de borrar con confirmación de dos toques. */
function BotonBorrar({
  id,
  nombre,
  onBorrar,
}: {
  id: string;
  nombre: string;
  onBorrar: (id: string) => Promise<string | null>;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (reloj.current) clearTimeout(reloj.current);
    },
    [],
  );

  const tocar = async (): Promise<void> => {
    if (ocupado) return;
    if (!confirmando) {
      setConfirmando(true);
      setError(null);
      reloj.current = setTimeout(() => setConfirmando(false), CONFIRMAR_MS);
      return;
    }
    if (reloj.current) clearTimeout(reloj.current);
    setConfirmando(false);
    setOcupado(true);
    const err = await onBorrar(id);
    setOcupado(false);
    setError(err);
  };

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => void tocar()}
        disabled={ocupado}
        aria-label={`Borrar la partida de ${nombre}`}
        className={`min-h-9 whitespace-nowrap rounded-full px-3 py-1 text-sm transition-colors disabled:opacity-50 ${
          confirmando ? "bg-[#0099A2] text-white" : "border-2 border-[#0099A2]/60 text-[#0099A2]"
        }`}
      >
        {ocupado ? "Borrando…" : confirmando ? "¿Borrar? Toca otra vez" : "Borrar"}
      </button>
      {error && <span className="text-sm">{error}</span>}
    </span>
  );
}

/**
 * Tabla completa del día con búsqueda (nombre, celular o correo) y orden
 * por hora o por puntaje. En pantallas anchas (tótem, computador) es una
 * tabla; en el celular cada partida es una tarjeta para no obligar a
 * desplazarse de lado.
 */
export function TablaPartidas({ partidas, teclado = false, onBorrar }: TablaPartidasProps) {
  const celda = teclado ? "text-xl" : "text-base";
  const chico = teclado ? "text-lg" : "text-sm";
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("recientes");
  const [verTeclado, setVerTeclado] = useState(false);

  const filas = useMemo(() => {
    const q = normalizar(busqueda.trim());
    const base = q
      ? partidas.filter((p) =>
          normalizar(
            [p.nombre, p.contacto?.celular ?? "", p.contacto?.correo ?? ""].join(" "),
          ).includes(q),
        )
      : partidas;
    return [...base].sort((a, b) =>
      orden === "puntaje"
        ? b.puntaje - a.puntaje || a.jugado_en.localeCompare(b.jugado_en)
        : b.jugado_en.localeCompare(a.jugado_en),
    );
  }, [partidas, busqueda, orden]);

  const chip = (sel: boolean): string =>
    `rounded-full px-4 py-2 text-base transition-colors ${
      sel ? "bg-[#0099A2] text-white" : "bg-[#DEDDDC]/70 text-[#0099A2] active:bg-[#DEDDDC]"
    }`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex-1">
          <input
            type="search"
            value={busqueda}
            inputMode={teclado ? "none" : "search"}
            onChange={(e) => setBusqueda(e.target.value)}
            onFocus={() => teclado && setVerTeclado(true)}
            placeholder="Buscar por nombre, celular o correo"
            aria-label="Buscar partidas"
            className="w-full rounded-2xl border-2 border-[#DEDDDC] bg-white px-5 py-3 text-lg text-[#0099A2] outline-none placeholder:text-[#0099A2]/50 focus:border-[#0099A2]"
          />
        </div>
        <div className="flex gap-2" role="group" aria-label="Ordenar">
          <button type="button" className={chip(orden === "recientes")} onClick={() => setOrden("recientes")}>
            Recientes
          </button>
          <button type="button" className={chip(orden === "puntaje")} onClick={() => setOrden("puntaje")}>
            Mayor puntaje
          </button>
          {teclado && (
            <button
              type="button"
              className={chip(verTeclado)}
              onClick={() => setVerTeclado((v) => !v)}
            >
              Teclado
            </button>
          )}
        </div>
      </div>

      {teclado && verTeclado && (
        <div className="rounded-3xl bg-[#DEDDDC] p-3">
          <TecladoCrm
            onKey={(t) => setBusqueda((v) => (v + t).slice(0, 60))}
            onBackspace={() => setBusqueda((v) => v.slice(0, -1))}
            onEnter={() => setVerTeclado(false)}
            enterLabel="Listo"
            grande
          />
        </div>
      )}

      <p className="text-base text-[#0099A2]/80">
        {busqueda.trim()
          ? `${fmtNumero(filas.length)} de ${fmtNumero(partidas.length)} partidas`
          : `${fmtNumero(partidas.length)} ${partidas.length === 1 ? "partida" : "partidas"}`}
      </p>

      {filas.length === 0 ? (
        <p className="rounded-2xl bg-[#DEDDDC]/60 px-5 py-6 text-center text-lg text-[#0099A2]">
          {partidas.length === 0 ? "Aún no hay partidas este día." : "Nada coincide con la búsqueda."}
        </p>
      ) : (
        <>
          {/* Celular: tarjetas */}
          <ul className="flex flex-col gap-3 md:hidden">
            {filas.map((p) => (
              <li key={p.id} className="select-text rounded-2xl bg-[#DEDDDC]/55 p-4 text-[#0099A2]">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-display text-2xl">{p.nombre}</p>
                    <p className="text-sm text-[#0099A2]/80">
                      {fmtHora(p.jugado_en)} · {DIFICULTAD_LABEL[p.dificultad]} · {p.nivel_nombre}
                    </p>
                  </div>
                  <span className="font-score text-4xl leading-none">{p.puntaje}</span>
                </div>
                {p.contacto ? (
                  <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-base">
                    <dt className="text-[#0099A2]/75">Celular</dt>
                    <dd className="break-all">{p.contacto.celular ?? "—"}</dd>
                    <dt className="text-[#0099A2]/75">Correo</dt>
                    <dd className="break-all">{p.contacto.correo ?? "—"}</dd>
                    <dt className="text-[#0099A2]/75">Autorizó</dt>
                    <dd title={detalleAutorizacion(p)}>{autorizacion(p)}</dd>
                  </dl>
                ) : (
                  <p className="mt-2 text-sm text-[#0099A2]/70">Sin datos de contacto</p>
                )}
                {onBorrar && (
                  <div className="mt-3">
                    <BotonBorrar id={p.id} nombre={p.nombre} onBorrar={onBorrar} />
                  </div>
                )}
              </li>
            ))}
          </ul>

          {/* Tótem y computador: tabla (cabe sin desplazarse de lado) */}
          <div className="relative hidden md:block">
            <div className="max-h-[46rem] overflow-auto rounded-2xl border-2 border-[#DEDDDC]">
              <table className={`w-full select-text border-collapse text-left ${celda} text-[#0099A2]`}>
                <thead className="sticky top-0 bg-[#0099A2] text-white">
                  <tr>
                    {[
                      "Hora",
                      "Nombre",
                      "Dificultad · nivel",
                      "Puntaje",
                      "Celular",
                      "Correo",
                      "Autorizó",
                      ...(onBorrar ? [""] : []),
                    ].map((h, i) => (
                      <th
                        key={`${h}-${i}`}
                        scope="col"
                        className={`px-3 py-3 font-display ${teclado ? "text-base" : "text-sm"} ${h === "Puntaje" ? "text-right" : ""}`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.map((p, i) => (
                    <tr key={p.id} className={i % 2 === 0 ? "bg-white" : "bg-[#DEDDDC]/45"}>
                      <td className="tabular whitespace-nowrap px-3 py-2.5">{fmtHora(p.jugado_en)}</td>
                      <td className="max-w-[10rem] truncate px-3 py-2.5" title={p.nombre}>
                        {p.nombre}
                      </td>
                      <td className={`px-3 py-2.5 ${chico} leading-tight`}>
                        {DIFICULTAD_LABEL[p.dificultad]}
                        <br />
                        <span className="text-[#0099A2]/80">{p.nivel_nombre}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-score text-xl">{p.puntaje}</td>
                      <td className="tabular whitespace-nowrap px-3 py-2.5">{p.contacto?.celular ?? "—"}</td>
                      <td
                        className="max-w-[16rem] truncate px-3 py-2.5"
                        title={p.contacto?.correo ?? undefined}
                      >
                        {p.contacto?.correo ?? "—"}
                      </td>
                      <td
                        className={`whitespace-nowrap px-3 py-2.5 ${chico}`}
                        title={detalleAutorizacion(p)}
                      >
                        {autorizacion(p)}
                      </td>
                      {onBorrar && (
                        <td className="px-3 py-2.5">
                          <BotonBorrar id={p.id} nombre={p.nombre} onBorrar={onBorrar} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
