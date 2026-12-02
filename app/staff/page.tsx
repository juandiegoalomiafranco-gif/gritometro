"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAudioEngine } from "@/hooks/useAudioEngine";
import { audioEngine } from "@/lib/audio/engine";
import { DB_CEIL, dbfsToScale } from "@/lib/audio/dsp";
import type { EngineSnapshot, EngineStatus } from "@/lib/audio/types";
import { clearTodayLeaderboard } from "@/lib/storage";
import { CrmApp } from "@/components/crm/CrmApp";
import { cerrarSesion } from "@/lib/crm/api";
import { autorizacionPendienteLegal } from "@/lib/crm/autorizacion";
import { pendientes, vaciarDatosLocales } from "@/lib/crm/outbox";

/* --- Configuración --------------------------------------------------- */

/**
 * PIN del staff. Es una barrera suave: NEXT_PUBLIC_* queda en el JS público
 * (ver .env.example). Si la variable no es de 4 dígitos se usa el de fábrica.
 */
const RAW_PIN = process.env.NEXT_PUBLIC_STAFF_PIN ?? "2580";
const STAFF_PIN = /^\d{4}$/.test(RAW_PIN) ? RAW_PIN : "2580";

/** Clave de sessionStorage con el desbloqueo del panel. */
const UNLOCK_KEY = "gritometro:staff";

/** Si nadie escribe el PIN en este tiempo, vuelve al inicio (no queda el teclado colgado en el tótem). */
const PIN_IDLE_MS = 60_000;

/**
 * Panel abierto sin que nadie lo toque: se cierra solo (vuelve a pedir PIN y
 * deja el tótem en el inicio) para que no quede expuesto al público.
 */
const PANEL_IDLE_MS = 150_000;

/** El pico de la prueba de grito se reinicia tras este tiempo sin superarse. */
const PEAK_HOLD_MS = 5000;

/** Tiempo para confirmar el borrado del ranking con el segundo toque. */
const CONFIRM_MS = 4000;

const SENS_MIN = -20;
const SENS_MAX = 20;

/* --- Utilidades ------------------------------------------------------ */

function readUnlocked(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === "1";
  } catch {
    return false;
  }
}

function writeUnlocked(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (on) sessionStorage.setItem(UNLOCK_KEY, "1");
    else sessionStorage.removeItem(UNLOCK_KEY);
  } catch {
    /* sessionStorage bloqueado: el desbloqueo dura solo en memoria */
  }
}

function clampSens(db: number): number {
  return Math.min(SENS_MAX, Math.max(SENS_MIN, Math.round(db)));
}

/** dBFS con un decimal; muy por debajo del piso se muestra «—». */
function fmtDb(db: number): string {
  if (!Number.isFinite(db) || db <= -100) return "—";
  return db.toFixed(1).replace("-", "−");
}

function fmtSens(db: number): string {
  if (db > 0) return `+${db} dB`;
  if (db < 0) return `−${Math.abs(db)} dB`;
  return "0 dB";
}

const STATUS_LABEL: Record<EngineStatus, string> = {
  idle: "Apagado",
  requesting: "Activando…",
  active: "Activo",
  error: "Con error",
};

/* --- Página ---------------------------------------------------------- */

export default function StaffPage() {
  // null = aún no se leyó sessionStorage (evita parpadeo en la hidratación).
  const [unlocked, setUnlocked] = useState<boolean | null>(null);

  useEffect(() => {
    setUnlocked(readUnlocked());
  }, []);

  if (unlocked === null) return <main className="h-dvh w-full" />;

  return unlocked ? (
    <StaffPanel />
  ) : (
    <PinPad
      onUnlock={() => {
        writeUnlocked(true);
        setUnlocked(true);
      }}
    />
  );
}

/* --- Teclado del PIN ------------------------------------------------- */

function PinPad({ onUnlock }: { onUnlock: () => void }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);

  // Sin actividad en el teclado → de vuelta al inicio.
  useEffect(() => {
    const t = setTimeout(() => router.push("/"), PIN_IDLE_MS);
    return () => clearTimeout(t);
  }, [pin, router]);

  const press = (d: string): void => {
    if (pin.length >= 4) return;
    const next = pin + d;
    setWrong(false);
    if (next.length < 4) {
      setPin(next);
      return;
    }
    if (next === STAFF_PIN) {
      onUnlock();
    } else {
      setWrong(true);
      setPin("");
    }
  };

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <main className="flex h-dvh w-full flex-col items-center justify-center gap-10 px-6 text-center">
      <div className="flex flex-col items-center gap-3">
        <h1 className="font-display text-5xl text-white">Staff</h1>
        <p className="text-xl text-white/90">Escribe el PIN de 4 dígitos</p>
      </div>

      {/* Puntos del PIN */}
      <div className="flex gap-5" aria-label={`${pin.length} de 4 dígitos`}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-6 w-6 rounded-full border-2 border-white ${
              i < pin.length ? "bg-white" : "bg-transparent"
            }`}
          />
        ))}
      </div>

      <p className="h-8 font-display text-2xl text-white" role="alert">
        {wrong ? "PIN incorrecto" : ""}
      </p>

      <div className="grid grid-cols-3 gap-5">
        {keys.map((k) => (
          <PinKey key={k} label={k} onPress={() => press(k)} />
        ))}
        <PinKey
          label="Borrar"
          small
          onPress={() => {
            setWrong(false);
            setPin((p) => p.slice(0, -1));
          }}
        />
        <PinKey label="0" onPress={() => press("0")} />
        <PinKey label="Volver" small onPress={() => router.push("/")} />
      </div>
    </main>
  );
}

function PinKey({
  label,
  onPress,
  small = false,
}: {
  label: string;
  onPress: () => void;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      className={`flex h-24 w-24 items-center justify-center rounded-full border-2 border-white/80 text-white active:bg-white active:text-[#0099A2] ${
        small ? "font-display text-lg" : "font-score text-4xl"
      }`}
    >
      {label}
    </button>
  );
}

/* --- Panel ----------------------------------------------------------- */

function StaffPanel() {
  const router = useRouter();
  const snap = useAudioEngine();

  // Al entrar al panel el micrófono se enciende (si no lo estaba ya).
  useEffect(() => {
    void audioEngine.start();
  }, []);

  // Sin toques durante PANEL_IDLE_MS → se bloquea y vuelve al inicio. Al
  // desmontar (p. ej. gesto de atrás en vez de «Salir») también se bloquea:
  // el desbloqueo nunca sobrevive fuera del panel.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        writeUnlocked(false);
        void cerrarSesion();
        router.push("/");
      }, PANEL_IDLE_MS);
    };
    window.addEventListener("pointerdown", schedule, { passive: true });
    window.addEventListener("keydown", schedule);
    schedule();
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointerdown", schedule);
      window.removeEventListener("keydown", schedule);
      writeUnlocked(false);
    };
  }, [router]);

  const exit = (): void => {
    writeUnlocked(false);
    // La sesión del CRM nunca sobrevive fuera del panel en el tótem.
    void cerrarSesion();
    router.push("/");
  };

  const [tab, setTab] = useState<StaffTab>("totem");

  return (
    <main className="h-dvh w-full overflow-y-auto overscroll-contain">
      <div
        className={`mx-auto flex w-full flex-col gap-6 px-6 py-10 ${
          tab === "crm" ? "max-w-5xl" : "max-w-3xl"
        }`}
      >
        <header className="flex items-center justify-between gap-4">
          <h1 className="font-display text-4xl text-white md:text-5xl">
            Panel de staff
          </h1>
          <button
            type="button"
            onClick={exit}
            className="rounded-full border-2 border-white/80 px-8 py-4 font-display text-xl text-white active:bg-white active:text-[#0099A2]"
          >
            Salir
          </button>
        </header>

        {/* Pestañas: ajustes del tótem o resumen del día (CRM) */}
        <div
          role="tablist"
          aria-label="Secciones del panel"
          className="grid grid-cols-2 gap-2 rounded-full bg-white/15 p-1.5"
        >
          <TabButton
            active={tab === "totem"}
            onPress={() => setTab("totem")}
            label="Tótem"
          />
          <TabButton
            active={tab === "crm"}
            onPress={() => setTab("crm")}
            label="Resumen del día (CRM)"
          />
        </div>

        {tab === "totem" ? (
          <>
            <MicStatusCard snap={snap} />
            <LiveMeterCard snap={snap} />
            <PeakCard />
            <MicSelectCard snap={snap} />
            <SensitivityCard value={snap.sensitivityDb} />
            <ActionsCard />
            <DatosLocalesCard />
          </>
        ) : (
          <>
            <CrmApp teclado />
            {/* Texto plano a propósito: /crm no debe abrirse en el tótem. */}
            <p className="text-center text-lg text-white/90">
              Para ver los contactos con calma, abre /crm en esta misma
              dirección desde tu celular o computador.
            </p>
          </>
        )}
      </div>
    </main>
  );
}

type StaffTab = "totem" | "crm";

function TabButton({
  active,
  onPress,
  label,
}: {
  active: boolean;
  onPress: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onPress}
      className={`rounded-full px-4 py-4 font-display text-lg leading-tight transition-colors md:text-xl ${
        active ? "bg-white text-[#0099A2]" : "text-white active:bg-white/15"
      }`}
    >
      {label}
    </button>
  );
}

/* --- Tarjetas -------------------------------------------------------- */

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-3xl bg-white p-6 text-[#0099A2] shadow-[0_18px_40px_-26px_rgba(0,92,98,0.55)]">
      <h2 className="font-display text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-xl">
      <span className="text-[#0099A2]/80">{label}</span>
      <span className="tabular text-right">{value}</span>
    </div>
  );
}

function MicStatusCard({ snap }: { snap: EngineSnapshot }) {
  const ts = snap.trackSettings;
  // Procesados que el navegador no dejó apagar: alteran la medición.
  const forced: string[] = [];
  if (ts?.autoGainControl) forced.push("el control automático de ganancia");
  if (ts?.noiseSuppression) forced.push("la supresión de ruido");
  if (ts?.echoCancellation) forced.push("la cancelación de eco");

  return (
    <Card title="Micrófono">
      <div className="flex items-center gap-3 font-display text-2xl">
        <span
          aria-hidden
          className={`h-5 w-5 rounded-full ${
            snap.status === "active"
              ? "bg-[#0099A2]"
              : snap.status === "error"
                ? "border-4 border-[#0099A2] bg-white"
                : "bg-[#0099A2]/30"
          }`}
        />
        {STATUS_LABEL[snap.status]}
      </div>

      <Row label="Dispositivo" value={snap.deviceLabel ?? "—"} />
      {ts?.sampleRate ? (
        <Row label="Frecuencia" value={`${ts.sampleRate} Hz`} />
      ) : null}
      {ts?.channelCount ? (
        <Row label="Canales" value={ts.channelCount} />
      ) : null}

      {snap.errorMessage && (
        <p className="rounded-2xl bg-[#0099A2] p-4 text-xl text-white">
          {snap.errorMessage}
        </p>
      )}

      {forced.map((name) => (
        <p
          key={name}
          className="rounded-2xl border-2 border-[#0099A2]/50 p-4 text-lg"
        >
          El navegador no dejó apagar {name}: la medición puede variar.
        </p>
      ))}
    </Card>
  );
}

function LiveMeterCard({ snap }: { snap: EngineSnapshot }) {
  const level = Math.min(100, Math.max(0, snap.level));
  const floor = Math.min(100, Math.max(0, snap.noiseFloor));
  const historyS = Math.min(10, snap.floorHistoryMs / 1000);

  return (
    <Card title="Medidor en vivo">
      {/* Barra de nivel con la marca del piso de ruido */}
      <div className="relative h-14 w-full overflow-hidden rounded-full bg-[#DEDDDC]">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-[#0099A2]"
          style={{ width: `${level}%` }}
        />
        <div
          aria-hidden
          className="absolute inset-y-0 w-2 bg-[#1FA4A8] shadow-[0_0_0_2px_#FFFFFF]"
          style={{ left: `calc(${floor}% - 4px)` }}
        />
      </div>
      <div className="flex justify-between text-lg">
        <span>
          Nivel{" "}
          <span className="tabular font-score text-2xl">{Math.round(level)}</span>
        </span>
        <span>
          Ruido (marca verde){" "}
          <span className="tabular font-score text-2xl">{Math.round(floor)}</span>
        </span>
      </div>

      <Row label="Nivel (dBFS)" value={fmtDb(snap.levelDbfs)} />
      <Row label="Piso de ruido (dBFS)" value={fmtDb(snap.noiseFloorDbfs)} />
      <Row
        label="Historial del piso"
        value={`${historyS.toFixed(1)} s de 10 s`}
      />
      {snap.capturing && <Row label="Captura" value="En juego (piso congelado)" />}

      {snap.clipping && (
        <div
          role="alert"
          className="flex flex-col items-center gap-1 rounded-2xl border-4 border-[#1FA4A8] bg-[#0099A2] p-5 text-center text-white"
        >
          <span className="font-display text-5xl">Satura</span>
          <span className="text-xl">
            Baja la ganancia del micrófono o aléjalo un poco
          </span>
        </div>
      )}
    </Card>
  );
}

function PeakCard() {
  const [peak, setPeak] = useState(0);
  const peakRef = useRef({ value: 0, at: 0 });

  // Se suscribe directo al motor: el pico se calcula con cada emisión.
  useEffect(() => {
    return audioEngine.subscribe((s) => {
      const now = performance.now();
      const p = peakRef.current;
      if (s.level > p.value || now - p.at > PEAK_HOLD_MS) {
        peakRef.current = { value: s.level, at: now };
        setPeak(s.level);
      }
    });
  }, []);

  const reset = (): void => {
    peakRef.current = { value: 0, at: performance.now() };
    setPeak(0);
  };

  return (
    <Card title="Prueba de grito">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-lg text-[#0099A2]/80">
            Pico (se reinicia a los 5 s)
          </span>
          <span className="tabular font-score text-7xl">
            {Math.round(peak)}
          </span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-[#0099A2] px-8 py-4 font-display text-xl text-white active:opacity-80"
        >
          Reiniciar pico
        </button>
      </div>
      <div className="relative h-6 w-full overflow-hidden rounded-full bg-[#DEDDDC]">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-[#1FA4A8]"
          style={{ width: `${Math.min(100, Math.max(0, peak))}%` }}
        />
      </div>
    </Card>
  );
}

function MicSelectCard({ snap }: { snap: EngineSnapshot }) {
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setInputs(await audioEngine.listInputs());
    } catch {
      setInputs([]);
    }
  }, []);

  // Las etiquetas solo aparecen con permiso: se recarga al activarse el motor.
  useEffect(() => {
    void refresh();
  }, [refresh, snap.status]);

  const select = async (id: string | null): Promise<void> => {
    setBusy(true);
    try {
      await audioEngine.selectDevice(id);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  return (
    <Card title="Elegir micrófono">
      <div className="flex flex-col gap-3">
        <MicOption
          label="Predeterminado del sistema"
          active={false}
          disabled={busy}
          onPress={() => void select(null)}
        />
        {inputs.map((d, i) => (
          <MicOption
            key={d.deviceId || `mic-${i}`}
            label={d.label || `Micrófono ${i + 1}`}
            active={!!snap.deviceId && d.deviceId === snap.deviceId}
            disabled={busy || !d.deviceId}
            onPress={() => void select(d.deviceId)}
          />
        ))}
        {inputs.length === 0 && (
          <p className="text-lg">
            No aparecen micrófonos. Conecta el USB y toca «Refrescar lista».
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => void refresh()}
        className="self-start rounded-full border-2 border-[#0099A2] px-8 py-4 font-display text-xl active:bg-[#0099A2] active:text-white"
      >
        Refrescar lista
      </button>
    </Card>
  );
}

function MicOption({
  label,
  active,
  disabled,
  onPress,
}: {
  label: string;
  active: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={disabled}
      className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-4 text-left text-xl disabled:opacity-60 ${
        active
          ? "bg-[#0099A2] text-white"
          : "border-2 border-[#0099A2]/40"
      }`}
    >
      <span className="break-words">{label}</span>
      {active && <span className="font-display text-lg">En uso</span>}
    </button>
  );
}

function SensitivityCard({ value }: { value: number }) {
  const set = (db: number): void => audioEngine.setSensitivityDb(clampSens(db));
  // Con sensibilidad negativa, ni la señal máxima (0 dBFS) llega a 100.
  const maxReachable = Math.round(dbfsToScale(DB_CEIL, value));

  return (
    <Card title="Sensibilidad">
      <div className="flex items-center justify-between gap-4">
        <StepButton label="−" aria="Bajar 1 dB" onPress={() => set(value - 1)} />
        <span className="tabular font-score text-5xl">{fmtSens(value)}</span>
        <StepButton label="+" aria="Subir 1 dB" onPress={() => set(value + 1)} />
      </div>
      <input
        type="range"
        min={SENS_MIN}
        max={SENS_MAX}
        step={1}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        aria-label="Sensibilidad en dB"
        className="h-12 w-full accent-[#0099A2]"
      />
      <div className="flex justify-between text-lg">
        <span>−20 dB</span>
        <span>0</span>
        <span>+20 dB</span>
      </div>
      <p className="text-lg">
        Ajústala en el sitio con la «Prueba de grito»: un grito fuerte a un
        palmo del micrófono debe marcar entre 85 y 95. Si el aviso «Satura»
        aparece, baja la ganancia del micrófono, no la sensibilidad.
      </p>
      {value < 0 && (
        <p className="rounded-2xl border-2 border-[#0099A2]/50 p-4 text-lg">
          Con {fmtSens(value)} el medidor llega como máximo a {maxReachable} de
          100: los niveles más altos pueden quedar inalcanzables.
        </p>
      )}
    </Card>
  );
}

function StepButton({
  label,
  aria,
  onPress,
}: {
  label: string;
  aria: string;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={aria}
      className="flex h-20 w-20 items-center justify-center rounded-full bg-[#0099A2] font-score text-5xl text-white active:opacity-80"
    >
      {label}
    </button>
  );
}

function ActionsCard() {
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, []);

  const clearRanking = (): void => {
    if (!confirming) {
      // Primer toque: pide confirmación durante 4 s.
      setConfirming(true);
      setNotice(null);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirming(false), CONFIRM_MS);
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setConfirming(false);
    const n = clearTodayLeaderboard();
    setNotice(
      n === 0
        ? "No había partidas de hoy en el ranking."
        : `Se borraron ${n} ${n === 1 ? "partida" : "partidas"} de hoy.`,
    );
  };

  const recalibrate = (): void => {
    audioEngine.resetNoiseFloor();
    setNotice("Recalibrando: el piso de ruido se rehace en unos 10 s.");
  };

  const restartMic = (): void => {
    setNotice("Reiniciando el micrófono…");
    void audioEngine.restart();
  };

  const btn =
    "w-full rounded-full px-8 py-5 font-display text-xl active:opacity-80";

  return (
    <Card title="Acciones">
      <button
        type="button"
        onClick={recalibrate}
        className={`${btn} bg-[#0099A2] text-white`}
      >
        Recalibrar ambiente
      </button>
      <button
        type="button"
        onClick={restartMic}
        className={`${btn} bg-[#0099A2] text-white`}
      >
        Reiniciar micrófono
      </button>
      <button
        type="button"
        onClick={clearRanking}
        className={`${btn} ${
          confirming
            ? "bg-[#1FA4A8] text-white ring-4 ring-[#0099A2] ring-offset-2"
            : "border-2 border-[#0099A2] text-[#0099A2]"
        }`}
      >
        {confirming ? "Toca otra vez para confirmar" : "Borrar ranking de hoy"}
      </button>
      {notice && (
        <p className="text-lg" role="status">
          {notice}
        </p>
      )}
    </Card>
  );
}

/* --- Cierre del evento: datos locales del CRM ------------------------ */

function DatosLocalesCard() {
  const [cola, setCola] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const leer = (): void => setCola(pendientes());
    leer();
    const t = setInterval(leer, 5000);
    return () => {
      clearInterval(t);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, []);

  const vaciar = (): void => {
    if (!confirming) {
      setConfirming(true);
      setNotice(null);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      confirmTimer.current = setTimeout(() => setConfirming(false), CONFIRM_MS);
      return;
    }
    if (confirmTimer.current) clearTimeout(confirmTimer.current);
    setConfirming(false);
    const r = vaciarDatosLocales();
    setCola(r.pendientes);
    setNotice(
      r.ok
        ? "Listo: no quedan datos del CRM guardados en este tótem."
        : `No se vació: hay ${r.pendientes} ${r.pendientes === 1 ? "partida" : "partidas"} sin enviar.`,
    );
  };

  const pendienteLegal = autorizacionPendienteLegal();

  return (
    <Card title="Datos del CRM en este tótem">
      {pendienteLegal && (
        <p className="rounded-2xl bg-[#1FA4A8] px-5 py-3 text-lg text-white">
          El texto de autorización de datos sigue en BORRADOR: falta la
          aprobación del área legal antes del evento.
        </p>
      )}
      <p className="text-lg">
        Partidas sin enviar:{" "}
        <span className="font-score text-2xl">{cola}</span>
      </p>
      <p className="text-base">
        Al cerrar el evento, vacía los datos locales (cola, diagnósticos y
        sesión). Solo se puede cuando todo está sincronizado.
      </p>
      <button
        type="button"
        onClick={vaciar}
        disabled={cola > 0}
        className={`w-full rounded-full px-8 py-5 font-display text-xl active:opacity-80 disabled:opacity-40 ${
          confirming
            ? "bg-[#1FA4A8] text-white ring-4 ring-[#0099A2] ring-offset-2"
            : "border-2 border-[#0099A2] text-[#0099A2]"
        }`}
      >
        {confirming ? "Toca otra vez para confirmar" : "Vaciar datos locales del tótem"}
      </button>
      {notice && (
        <p className="text-lg" role="status">
          {notice}
        </p>
      )}
    </Card>
  );
}
