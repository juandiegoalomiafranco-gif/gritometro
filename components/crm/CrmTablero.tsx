"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PartidaConContacto, Resumen } from "@/lib/crm/types";
import { borrarPartida, listarPartidas, partidasACsv, resumenDia } from "@/lib/crm/api";
import { pendientes, sincronizarCola } from "@/lib/crm/outbox";
import { BarrasPorHora, PorDificultad, PorNivel } from "@/components/crm/Graficos";
import { TablaPartidas } from "@/components/crm/TablaPartidas";
import {
  DIFICULTAD_LABEL,
  esErrorDeRed,
  esNoAutorizado,
  fmtDiaCorto,
  fmtDiaLargo,
  fmtHora,
  fmtHoraLocal,
  fmtNumero,
  fmtPorcentaje,
  hoyBogota,
  motivoSesionInvalida,
} from "@/components/crm/formato";

/** Auto-refresco del tablero. */
const REFRESCO_MS = 30_000;
/** Lectura de la cola local (solo localStorage, barata). */
const COLA_MS = 5_000;

/** De dónde salen los datos (inyectable para pruebas o demos). */
export interface FuenteCrm {
  resumen: (dia: string) => Promise<Resumen>;
  partidas: (dia: string) => Promise<PartidaConContacto[]>;
  /** Moderación: borra una partida (y su contacto). */
  borrar?: (id: string) => Promise<void>;
}

const FUENTE_SUPABASE: FuenteCrm = {
  resumen: resumenDia,
  partidas: listarPartidas,
  borrar: borrarPartida,
};

interface CrmTableroProps {
  email: string;
  onCerrarSesion: () => void;
  /** La base rechazó la sesión (sin acceso o sesión vencida). */
  onSesionInvalida: (mensaje: string) => void;
  /**
   * Modo tótem: teclado en pantalla para la búsqueda, tipografía un escalón
   * más grande (se lee a 1 m) y sin descarga de CSV ni borrado.
   */
  teclado?: boolean;
  /** Por defecto, Supabase (lib/crm/api). */
  fuente?: FuenteCrm;
}

/* --- Piezas visuales ------------------------------------------------- */

function Tarjeta({
  titulo,
  children,
  className = "",
}: {
  titulo?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-3xl bg-white p-5 text-[#0099A2] shadow-[0_18px_40px_-26px_rgba(0,92,98,0.55)] sm:p-6 ${className}`}
    >
      {titulo && <h3 className="font-display text-xl sm:text-2xl">{titulo}</h3>}
      {children}
    </section>
  );
}

function Kpi({
  etiqueta,
  valor,
  detalle,
  grande = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  grande?: boolean;
}) {
  const chico = grande ? "text-lg" : "text-sm";
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-3xl bg-white p-5 text-[#0099A2] shadow-[0_18px_40px_-26px_rgba(0,92,98,0.55)]">
      <span className={`${chico} uppercase tracking-[0.06em] text-[#0099A2]/80`}>{etiqueta}</span>
      <span className="font-score text-5xl leading-none sm:text-6xl">{valor}</span>
      {detalle && <span className={`${chico} text-[#0099A2]/80`}>{detalle}</span>}
    </div>
  );
}

const botonClaro =
  "rounded-full border-2 border-white/85 px-5 py-3 font-display text-base text-white transition-opacity active:opacity-75 disabled:opacity-50 sm:text-lg";
const botonBlanco =
  "rounded-full bg-white px-5 py-3 font-display text-base text-[#0099A2] shadow-[0_10px_24px_-14px_rgba(0,92,98,0.7)] transition-opacity active:opacity-80 disabled:opacity-50 sm:text-lg";

/* --- Tablero --------------------------------------------------------- */

/**
 * Tablero del día del CRM: KPIs, partidas por hora, distribución por
 * dificultad y nivel, tabla completa con búsqueda, CSV, cola local de este
 * dispositivo y auto-refresco cada 30 s.
 */
export function CrmTablero({
  email,
  onCerrarSesion,
  onSesionInvalida,
  teclado = false,
  fuente = FUENTE_SUPABASE,
}: CrmTableroProps) {
  const [dia, setDia] = useState<string>(() => hoyBogota());
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [partidas, setPartidas] = useState<PartidaConContacto[] | null>(null);
  const [dias, setDias] = useState<{ dia: string; partidas: number }[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actualizado, setActualizado] = useState<Date | null>(null);
  const [cola, setCola] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [avisoCola, setAvisoCola] = useState<string | null>(null);

  // Descarta respuestas viejas si se cambia de día a mitad de una carga.
  const pedido = useRef(0);
  // El callback del padre va en una ref para no reiniciar el auto-refresco.
  const sesionInvalidaRef = useRef(onSesionInvalida);
  useEffect(() => {
    sesionInvalidaRef.current = onSesionInvalida;
  }, [onSesionInvalida]);

  const cargar = useCallback(
    async (d: string): Promise<void> => {
      const id = ++pedido.current;
      setCargando(true);
      try {
        const [r, p] = await Promise.all([fuente.resumen(d), fuente.partidas(d)]);
        if (id !== pedido.current) return;
        setResumen(r);
        setPartidas(p);
        if (r.dias.length > 0) setDias(r.dias);
        setError(null);
        setActualizado(new Date());
      } catch (e) {
        if (id !== pedido.current) return;
        if (esNoAutorizado(e)) {
          sesionInvalidaRef.current(motivoSesionInvalida(e));
          return;
        }
        setError(
          esErrorDeRed(e)
            ? "Sin conexión. Se muestran los últimos datos cargados; se reintenta solo."
            : `No se pudieron cargar los datos: ${e instanceof Error ? e.message : "error desconocido"}.`,
        );
      } finally {
        if (id === pedido.current) setCargando(false);
      }
    },
    [fuente],
  );

  // Carga al cambiar de día y auto-refresco cada 30 s (si la pestaña se ve).
  useEffect(() => {
    void cargar(dia);
    const t = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void cargar(dia);
    }, REFRESCO_MS);
    return () => clearInterval(t);
  }, [dia, cargar]);

  // Partidas pendientes en la cola de ESTE dispositivo.
  useEffect(() => {
    const leer = (): void => setCola(pendientes());
    leer();
    const t = setInterval(leer, COLA_MS);
    return () => clearInterval(t);
  }, []);

  const sincronizar = async (): Promise<void> => {
    setSincronizando(true);
    setAvisoCola(null);
    try {
      const r = await sincronizarCola();
      setCola(r.pendientes);
      setAvisoCola(
        r.pendientes === 0
          ? r.enviadas > 0
            ? `Listo: se enviaron ${r.enviadas} ${r.enviadas === 1 ? "partida" : "partidas"}.`
            : "No había partidas pendientes."
          : `Se enviaron ${r.enviadas}; quedan ${r.pendientes} pendientes (revisa la conexión).`,
      );
      if (r.enviadas > 0) void cargar(dia);
    } catch {
      setAvisoCola("No se pudo sincronizar. Revisa la conexión e intenta de nuevo.");
      setCola(pendientes());
    } finally {
      setSincronizando(false);
    }
  };

  const descargarCsv = (): void => {
    if (!partidas) return;
    const csv = partidasACsv(partidas);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gritometro-${dia}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Días para el selector: hoy siempre primero, luego los que tienen datos.
  const hoy = hoyBogota();
  const opcionesDia = [
    {
      dia: hoy,
      partidas:
        dias.find((d) => d.dia === hoy)?.partidas ??
        (dia === hoy ? (resumen?.partidas ?? 0) : 0),
    },
    ...dias.filter((d) => d.dia !== hoy),
  ];
  if (!opcionesDia.some((o) => o.dia === dia)) opcionesDia.push({ dia, partidas: resumen?.partidas ?? 0 });

  const r = resumen;
  // Tipografía: en el tótem, un escalón más grande.
  const chico = teclado ? "text-lg" : "text-sm";
  const normal = teclado ? "text-xl" : "text-base";

  const borrar = fuente.borrar;
  const onBorrar =
    !teclado && borrar
      ? async (id: string): Promise<string | null> => {
          try {
            await borrar(id);
            void cargar(dia);
            return null;
          } catch (e) {
            if (esNoAutorizado(e)) {
              sesionInvalidaRef.current(motivoSesionInvalida(e));
              return null;
            }
            return e instanceof Error ? e.message : "No se pudo borrar.";
          }
        }
      : undefined;

  return (
    <div className="flex w-full flex-col gap-5 text-white">
      {/* Encabezado */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="font-display text-4xl sm:text-5xl">Resumen del día</h2>
          <p className="text-lg text-white/90 first-letter:uppercase">{fmtDiaLargo(dia)}</p>
          <p className={`truncate ${chico} text-white/80`}>
            Sesión: {email}
            {actualizado && ` · Actualizado ${fmtHoraLocal(actualizado)}`}
            {cargando && " · Cargando…"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void cargar(dia)} disabled={cargando} className={botonBlanco}>
            Actualizar
          </button>
          <button type="button" onClick={onCerrarSesion} className={botonClaro}>
            Cerrar sesión
          </button>
        </div>
      </header>

      {/* Selector de día */}
      <nav aria-label="Elegir día" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {opcionesDia.map((o) => {
          const sel = o.dia === dia;
          return (
            <button
              key={o.dia}
              type="button"
              onClick={() => setDia(o.dia)}
              aria-pressed={sel}
              className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 ${normal} transition-colors ${
                sel
                  ? "bg-white text-[#0099A2]"
                  : "border-2 border-white/60 text-white active:bg-white/15"
              }`}
            >
              <span>{fmtDiaCorto(o.dia)}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-score text-sm ${
                  sel ? "bg-[#0099A2] text-white" : "bg-white/20 text-white"
                }`}
              >
                {o.partidas}
              </span>
            </button>
          );
        })}
      </nav>

      {error && (
        <p role="alert" className="rounded-2xl border-2 border-white/85 bg-[#1FA4A8] px-5 py-3 text-lg text-white">
          {error}
        </p>
      )}

      {/* Cola de este dispositivo */}
      <div className="flex flex-col gap-3 rounded-3xl bg-[#1FA4A8] p-5 shadow-[0_18px_40px_-26px_rgba(0,92,98,0.6)] sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <span className={`${chico} uppercase tracking-[0.06em] text-white/90`}>
            Pendientes en este dispositivo
          </span>
          <span className={teclado ? "text-2xl" : "text-lg"}>
            {cola === 0 ? (
              "Todo sincronizado"
            ) : (
              <>
                <span className="font-score text-3xl">{cola}</span>{" "}
                {cola === 1 ? "partida sin enviar" : "partidas sin enviar"}
              </>
            )}
          </span>
          {avisoCola && (
            <span role="status" className={`${normal} text-white/95`}>
              {avisoCola}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void sincronizar()}
          disabled={sincronizando}
          className={botonBlanco}
        >
          {sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
        </button>
      </div>

      {!r ? (
        <div className="rounded-3xl bg-white/15 px-6 py-16 text-center text-xl">
          {error ? "No hay datos para mostrar todavía." : "Cargando el resumen…"}
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Kpi grande={teclado} etiqueta="Partidas" valor={fmtNumero(r.partidas)} detalle={r.primera ? `De ${fmtHora(r.primera)} a ${fmtHora(r.ultima)}` : "Sin partidas"} />
            <Kpi grande={teclado} etiqueta="Jugadores únicos" valor={fmtNumero(r.jugadores)} detalle="Por nombre" />
            <Kpi
              grande={teclado}
              etiqueta="Contactos"
              valor={fmtNumero(r.contactos)}
              detalle={`${fmtPorcentaje(r.contactos, r.partidas)} de captación`}
            />
            <Kpi grande={teclado} etiqueta="Promedio" valor={fmtNumero(r.promedio)} detalle="Puntaje por partida" />
          </div>

          {/* Récord */}
          <section className="flex flex-col gap-2 rounded-3xl bg-[#1FA4A8] p-5 shadow-[0_18px_40px_-26px_rgba(0,92,98,0.6)] sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex min-w-0 flex-col gap-1">
              <span className={`${chico} uppercase tracking-[0.06em] text-white/90`}>Récord del día</span>
              <span className="truncate font-display text-4xl sm:text-5xl">
                {r.record ? r.record.nombre : "Aún sin récord"}
              </span>
              {r.record && (
                <span className="text-lg text-white/90">
                  {r.record.nivel_nombre} · {DIFICULTAD_LABEL[r.record.dificultad]}
                </span>
              )}
            </div>
            {r.record && (
              <span className="font-score text-7xl leading-none sm:text-8xl">{r.record.puntaje}</span>
            )}
          </section>

          {/* Gráficos */}
          <Tarjeta titulo="Partidas por hora">
            <BarrasPorHora porHora={r.por_hora} />
          </Tarjeta>
          <div className="grid gap-4 md:grid-cols-2">
            <Tarjeta titulo="Por dificultad">
              <PorDificultad porDificultad={r.por_dificultad} />
            </Tarjeta>
            <Tarjeta titulo="Por nivel">
              <PorNivel porNivel={r.por_nivel} porNivelDificultad={r.por_nivel_dificultad} />
            </Tarjeta>
          </div>

          {/* Tabla */}
          <Tarjeta>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl sm:text-2xl">Partidas del día</h3>
              {/* En el tótem no se descarga: el CSV con contactos quedaría
                  en la carpeta de descargas de un equipo público. */}
              {!teclado && (
                <button
                  type="button"
                  onClick={descargarCsv}
                  disabled={!partidas || partidas.length === 0}
                  className="rounded-full bg-[#0099A2] px-5 py-3 font-display text-base text-white transition-opacity active:opacity-80 disabled:opacity-40 sm:text-lg"
                >
                  Descargar CSV
                </button>
              )}
            </div>
            <TablaPartidas
              partidas={partidas ?? []}
              teclado={teclado}
              onBorrar={onBorrar}
            />
          </Tarjeta>
        </>
      )}
    </div>
  );
}
