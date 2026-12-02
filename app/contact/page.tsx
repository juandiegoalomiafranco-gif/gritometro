"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AUTORIZACION_CORTA,
  AUTORIZACION_VERSION,
} from "@/lib/crm/autorizacion";
import { registrarPartida } from "@/lib/crm/api";
import { encolarPartida } from "@/lib/crm/outbox";
import type { ContactoPayload, PartidaPayload } from "@/lib/crm/types";
import {
  loadPartidaPendiente,
  setPosicion,
  type PartidaPendiente,
} from "@/lib/storage";
import { sfxSave, sfxTap } from "@/lib/sfx";
import type { KeyboardVariant } from "@/components/OnScreenKeyboard";
import { AutorizacionPanel } from "@/components/contact/AutorizacionPanel";
import {
  errorCelular,
  errorCorreo,
  formatearCelular,
  limpiarCelular,
  limpiarCorreo,
} from "@/components/contact/validacion";

/** Lo máximo que se espera al CRM antes de seguir (si tarda, queda en cola). */
const ESPERA_MAX_MS = 1500;
/**
 * Un desmontaje antes de este tiempo es el doble montaje de StrictMode (dev):
 * no se registra la partida (ya está en la cola, retenida, desde /name).
 */
const MONTAJE_MIN_MS = 500;

type Campo = Extract<KeyboardVariant, "celular" | "correo">;

/**
 * Pantalla opcional «¿Quieres participar por premios?».
 * El jugador puede dejar celular y/o correo (con autorización obligatoria)
 * u omitir. En ambos casos la partida se registra en el CRM (Supabase) sin
 * bloquear la pantalla más de ~1,5 s; si no hay conexión queda en la cola
 * de envío. La partida ya está en la cola desde /name (retenida mientras se
 * decide), así que no se pierde aunque el navegador se cierre aquí.
 * El contacto vive solo en el estado de esta pantalla: nunca se escribe en
 * localStorage/sessionStorage (salvo dentro de la cola de envío).
 */
export default function ContactPage() {
  const router = useRouter();
  const [partida, setPartida] = useState<PartidaPendiente | null>(null);
  const [campo, setCampo] = useState<Campo>("celular");
  const [celular, setCelular] = useState("");
  const [correo, setCorreo] = useState("");
  const [acepta, setAcepta] = useState(false);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalido, setInvalido] = useState<Campo | "autorizacion" | null>(null);
  const [enviando, setEnviando] = useState<"guardar" | "omitir" | null>(null);

  // true cuando ya se envió (guardar u omitir): evita dobles envíos y que el
  // respaldo del desmontaje vuelva a registrar.
  const enviadoRef = useRef(false);
  const partidaRef = useRef<PartidaPendiente | null>(null);

  useEffect(() => {
    const p = loadPartidaPendiente();
    if (!p) {
      router.replace("/");
      return;
    }
    partidaRef.current = p;
    enviadoRef.current = false;
    setPartida(p);
    const montadaEn = Date.now();

    // Respaldo: si el kiosk se reinicia por inactividad (o se sale de aquí
    // sin guardar ni omitir), la partida igual se registra, sin contacto.
    // registrar_partida es idempotente por id, así que no se duplica.
    return () => {
      const pendiente = partidaRef.current;
      if (Date.now() - montadaEn < MONTAJE_MIN_MS) return;
      if (!enviadoRef.current && pendiente) {
        enviadoRef.current = true;
        void registrarPartida(pendiente).catch(() => undefined);
      }
    };
  }, [router]);

  const limpiarError = (): void => {
    setError(null);
    setInvalido(null);
  };

  const onKey = (text: string): void => {
    limpiarError();
    if (campo === "celular") setCelular((v) => limpiarCelular(v + text));
    else setCorreo((v) => limpiarCorreo(v + text));
  };

  const onBackspace = (): void => {
    limpiarError();
    if (campo === "celular") setCelular((v) => v.slice(0, -1));
    else setCorreo((v) => v.slice(0, -1));
  };

  const enviar = async (contacto?: ContactoPayload): Promise<void> => {
    const p = partidaRef.current;
    if (!p || enviadoRef.current) return;
    enviadoRef.current = true;
    setEnviando(contacto ? "guardar" : "omitir");
    const payload: PartidaPayload = contacto ? { ...p, contacto } : { ...p };
    // Primero a la cola durable: si la página se recarga o se cierra antes de
    // que responda el servidor, el contacto no se pierde (reemplaza por id a
    // la versión sin contacto que dejó /name).
    if (contacto) encolarPartida(payload);
    try {
      const resultado = await Promise.race([
        registrarPartida(payload),
        new Promise<null>((resolve) =>
          setTimeout(() => resolve(null), ESPERA_MAX_MS),
        ),
      ]);
      if (resultado?.posicion) setPosicion(p.id, resultado.posicion);
    } catch {
      // registrarPartida encola por su cuenta; aquí solo se sigue.
    }
    // Borra el contacto de la memoria de la pantalla antes de salir.
    setCelular("");
    setCorreo("");
    router.push("/leaderboard");
  };

  const guardar = (): void => {
    if (enviando) return;
    sfxTap();
    if (celular.length === 0 && correo.length === 0) {
      setError("Escribe tu celular o tu correo, o toca «Omitir».");
      setInvalido(campo);
      return;
    }
    const errCel = errorCelular(celular);
    if (errCel) {
      setError(errCel);
      setInvalido("celular");
      setCampo("celular");
      return;
    }
    const errCorreo = errorCorreo(correo);
    if (errCorreo) {
      setError(errCorreo);
      setInvalido("correo");
      setCampo("correo");
      return;
    }
    if (!acepta) {
      setError("Para guardar tus datos debes aceptar la autorización.");
      setInvalido("autorizacion");
      return;
    }
    sfxSave();
    void enviar({
      ...(celular ? { celular } : {}),
      ...(correo ? { correo } : {}),
      acepta_datos: true,
      acepta_en: new Date().toISOString(),
      version_autorizacion: AUTORIZACION_VERSION,
    });
  };

  const omitir = (): void => {
    if (enviando) return;
    sfxTap();
    void enviar();
  };

  const cerrarPanel = useCallback(() => setPanelAbierto(false), []);
  const aceptarPanel = useCallback(() => {
    setAcepta(true);
    setPanelAbierto(false);
    setError(null);
    setInvalido(null);
  }, []);

  if (!partida) return <section className="screen" id="s-contacto" />;

  const campos: { kind: Campo; label: string; ph: string; value: string }[] = [
    { kind: "celular", label: "CELULAR", ph: "TU CELULAR", value: formatearCelular(celular) },
    { kind: "correo", label: "CORREO", ph: "TU CORREO", value: correo },
  ];
  const filas = campo === "celular" ? FILAS_CELULAR : FILAS_CORREO;

  // Contacto · mismo lenguaje visual que la pantalla Nombre del mockup aprobado
  // (eyebrow, título 104 con palabra en bloque, campos en superficie, teclado
  // de teclas blancas 78×104 y teclas secundarias en verde claro, botones a 1600).
  return (
    <section className="screen" id="s-contacto">
      <div className="eyebrow">Opcional · Premios</div>
      <h2 className="tondu">
        <div>DÉJANOS TU</div>
        <div className="l2">
          <span className="em">CONTACTO</span>
        </div>
      </h2>
      <p className="sub neo">Te contactamos si ganas.</p>

      {campos.map((c, i) => (
        <div
          key={c.kind}
          role="button"
          tabIndex={0}
          className={`campo ${campo === c.kind ? "on" : ""} ${invalido === c.kind ? "bad" : ""}`}
          style={{ top: 632 + i * 120 }}
          onClick={() => {
            sfxTap();
            setCampo(c.kind);
          }}
        >
          <span className="lab">{c.label}</span>
          <span className={`val ${c.kind === "correo" ? "mail" : ""}`}>
            {c.value || <span className="ph">{c.ph}</span>}
          </span>
        </div>
      ))}

      <div className={`kb ${campo === "celular" ? "num" : ""}`}>
        {filas.map((fila) => (
          <div className="row" key={fila.join("")}>
            {fila.map((k) => (
              <div
                key={k}
                role="button"
                tabIndex={0}
                className={`k ${k.length > 1 ? "short" : ""} ${campo === "celular" ? "num" : ""}`}
                onClick={() => enviando === null && onKey(k)}
              >
                {k}
              </div>
            ))}
          </div>
        ))}
        <div className="row">
          {campo === "correo" &&
            ATAJOS.map((k) => (
              <div key={k} role="button" tabIndex={0} className="k short" onClick={() => enviando === null && onKey(k)}>
                {k}
              </div>
            ))}
          {campo === "celular" && (
            <div className="k num" role="button" tabIndex={0} onClick={() => enviando === null && onKey("0")}>
              0
            </div>
          )}
          <div className="k del" role="button" tabIndex={0} onClick={() => enviando === null && onBackspace()}>
            BORRAR
          </div>
        </div>
      </div>

      {/* Autorización (obligatoria solo si se deja algún dato) */}
      <div className={`auth ${invalido === "autorizacion" ? "bad" : ""}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={acepta}
          aria-label="Acepto la autorización de tratamiento de datos"
          className={`check ${acepta ? "on" : ""}`}
          onClick={() => {
            sfxTap();
            setAcepta((v) => !v);
            limpiarError();
          }}
        >
          {acepta ? "✓" : ""}
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            className="legal"
            onClick={() => {
              sfxTap();
              setAcepta((v) => !v);
              limpiarError();
            }}
          >
            {AUTORIZACION_CORTA}
          </p>
          <button
            type="button"
            className="ver"
            onClick={() => {
              sfxTap();
              setPanelAbierto(true);
            }}
          >
            VER AUTORIZACIÓN
          </button>
        </div>
      </div>

      {error && (
        <p className="err neo" aria-live="polite">
          {error}
        </p>
      )}

      <button
        type="button"
        className="cta ghost"
        style={{ left: "29%", top: 1610 }}
        onClick={omitir}
        disabled={enviando !== null}
      >
        {enviando === "omitir" ? "UN MOMENTO…" : "OMITIR"}
      </button>
      <button
        type="button"
        className="cta"
        style={{ left: "67%", top: 1600 }}
        onClick={guardar}
        disabled={enviando !== null}
      >
        {enviando === "guardar" ? "GUARDANDO…" : "GUARDAR"}
      </button>

      <AutorizacionPanel open={panelAbierto} onClose={cerrarPanel} onAccept={aceptarPanel} />
    </section>
  );
}

/** Teclados en el estilo del mockup (teclas 78×104 de la pantalla Nombre). */
const FILAS_CELULAR = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
];
const FILAS_CORREO = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l", "_"],
  ["z", "x", "c", "v", "b", "n", "m", ".", "-"],
];
const ATAJOS = ["@", "@gmail.com", ".com", ".co"];
