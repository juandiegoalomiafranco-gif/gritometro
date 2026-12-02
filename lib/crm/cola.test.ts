/**
 * Pruebas de la cola del CRM. Se corren con `npm test` (node --test).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  CLAVE_COLA,
  CLAVE_RECHAZADAS,
  ErrorCrm,
  MAX_COLA,
  agregarACola,
  esRechazoValidacion,
  guardarCola,
  guardarRechazadas,
  leerCola,
  leerRechazadas,
  normalizarCelular,
  normalizarCorreo,
  listasParaEnviar,
  normalizarPartida,
  parsearCola,
  parsearRetenidas,
  procesarCola,
  purgarContactosViejos,
  quitarEnviada,
  quitarProcesadas,
  sinContacto,
  sinDuplicados,
  type AlmacenSimple,
} from "./cola.ts";
import type { PartidaPayload } from "./types.ts";

function partida(id: string, extra: Partial<PartidaPayload> = {}): PartidaPayload {
  return {
    id,
    jugado_en: "2026-12-01T15:00:00.000Z",
    dispositivo: "totem-1",
    nombre: "ANA",
    dificultad: "medium",
    nivel: 3,
    nivel_nombre: "Grito",
    puntaje: 120,
    ...extra,
  };
}

function almacenFalso(inicial: Record<string, string> = {}): AlmacenSimple & {
  datos: Map<string, string>;
} {
  const datos = new Map(Object.entries(inicial));
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => {
      datos.set(k, v);
    },
  };
}

const errorRed = () => new ErrorCrm("TypeError: Failed to fetch", "");
const errorCheck = () => new ErrorCrm("violates check constraint", "23514");

describe("procesarCola", () => {
  it("envía todo en orden cuando no hay errores", async () => {
    const orden: string[] = [];
    const cola = [partida("a"), partida("b"), partida("c")];
    const r = await procesarCola(cola, async (p) => {
      orden.push(p.id);
    });
    assert.deepEqual(orden, ["a", "b", "c"]);
    assert.deepEqual(r.enviadas.map((p) => p.id), ["a", "b", "c"]);
    assert.deepEqual(r.restantes, []);
    assert.deepEqual(r.rechazadas, []);
  });

  it("se detiene al primer error de red y conserva esa y las siguientes", async () => {
    const intentos: string[] = [];
    const cola = [partida("a"), partida("b"), partida("c")];
    const r = await procesarCola(cola, async (p) => {
      intentos.push(p.id);
      if (p.id === "b") throw errorRed();
    });
    assert.deepEqual(intentos, ["a", "b"], "no debe intentar 'c' tras el error de red");
    assert.deepEqual(r.enviadas.map((p) => p.id), ["a"]);
    assert.deepEqual(r.restantes.map((p) => p.id), ["b", "c"]);
  });

  it("descarta solo las rechazadas por validación y sigue", async () => {
    const cola = [partida("a"), partida("b"), partida("c")];
    const r = await procesarCola(cola, async (p) => {
      if (p.id === "b") throw errorCheck();
    });
    assert.deepEqual(r.enviadas.map((p) => p.id), ["a", "c"]);
    assert.deepEqual(r.restantes, []);
    assert.equal(r.rechazadas.length, 1);
    assert.equal(r.rechazadas[0].partida.id, "b");
    assert.equal(r.rechazadas[0].codigo, "23514");
  });

  it("los errores de auth/servidor (no 22/23) se tratan como transitorios", async () => {
    const r = await procesarCola([partida("a")], async () => {
      throw { code: "PGRST301", message: "JWT expired" };
    });
    assert.deepEqual(r.restantes.map((p) => p.id), ["a"]);
    assert.equal(r.rechazadas.length, 0);
  });

  it("cola vacía no llama a enviar", async () => {
    let llamadas = 0;
    const r = await procesarCola([], async () => {
      llamadas++;
    });
    assert.equal(llamadas, 0);
    assert.deepEqual(r, { enviadas: [], restantes: [], rechazadas: [] });
  });
});

describe("esRechazoValidacion", () => {
  it("clasifica los códigos de Postgres", () => {
    for (const c of ["22P02", "22003", "23514", "23502", "23505", "P0001"]) {
      assert.equal(esRechazoValidacion({ code: c }), true, c);
    }
    for (const c of ["", "42501", "PGRST301", "PGRST202", "57014", "08006"]) {
      assert.equal(esRechazoValidacion({ code: c }), false, c);
    }
    assert.equal(esRechazoValidacion(new Error("x")), false);
    assert.equal(esRechazoValidacion(null), false);
  });
});

describe("duplicados", () => {
  it("sinDuplicados conserva la posición de la primera y los datos de la última", () => {
    const r = sinDuplicados([
      partida("a", { puntaje: 1 }),
      partida("b"),
      partida("a", { puntaje: 2 }),
    ]);
    assert.deepEqual(r.map((p) => p.id), ["a", "b"]);
    assert.equal(r[0].puntaje, 2);
  });

  it("agregarACola reemplaza por id en vez de duplicar", () => {
    let cola: PartidaPayload[] = [];
    cola = agregarACola(cola, partida("a"));
    cola = agregarACola(cola, partida("a"));
    cola = agregarACola(cola, partida("b"));
    assert.deepEqual(cola.map((p) => p.id), ["a", "b"]);
  });

  it(`aplica el tope de ${MAX_COLA} descartando las más viejas`, () => {
    let cola: PartidaPayload[] = [];
    for (let i = 0; i < MAX_COLA + 5; i++) cola = agregarACola(cola, partida(`p${i}`));
    assert.equal(cola.length, MAX_COLA);
    assert.equal(cola[0].id, "p5");
    assert.equal(cola[cola.length - 1].id, `p${MAX_COLA + 4}`);
  });

  it("quitarProcesadas conserva una versión nueva encolada durante el envío", () => {
    const enviada = partida("a");
    const nueva = partida("a", { puntaje: 150 });
    const r = quitarProcesadas([nueva, partida("b")], [enviada]);
    assert.deepEqual(r.map((p) => [p.id, p.puntaje]), [["a", 150], ["b", 120]]);
    assert.deepEqual(quitarProcesadas([partida("a")], [partida("a")]), []);
  });
});

describe("JSON corrupto y almacenamiento", () => {
  it("parsearCola tolera null, JSON roto, no-arreglos y basura", () => {
    assert.deepEqual(parsearCola(null), []);
    assert.deepEqual(parsearCola(""), []);
    assert.deepEqual(parsearCola("{no es json"), []);
    assert.deepEqual(parsearCola('{"id":"a"}'), []);
    assert.deepEqual(parsearCola("42"), []);
    const mezclado = JSON.stringify([
      partida("a"),
      null,
      7,
      "x",
      { id: "", nombre: "X", puntaje: 1 },
      { id: "z" },
      partida("a", { puntaje: 9 }),
      partida("b"),
    ]);
    const r = parsearCola(mezclado);
    assert.deepEqual(r.map((p) => p.id), ["a", "b"]);
    assert.equal(r[0].puntaje, 9);
  });

  it("leerCola no lanza si getItem lanza; guardarCola informa el fallo", () => {
    const roto: AlmacenSimple = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    assert.deepEqual(leerCola(roto), []);
    assert.equal(guardarCola(roto, [partida("a")]), false);
  });

  it("guardar y leer ida y vuelta, sin duplicados", () => {
    const a = almacenFalso({ [CLAVE_COLA]: "basura{" });
    assert.deepEqual(leerCola(a), []);
    assert.equal(guardarCola(a, [partida("a"), partida("a"), partida("b")]), true);
    assert.deepEqual(leerCola(a).map((p) => p.id), ["a", "b"]);
  });

  it("las rechazadas se acumulan aparte y toleran JSON corrupto", () => {
    const a = almacenFalso({ [CLAVE_RECHAZADAS]: "}{" });
    assert.deepEqual(leerRechazadas(a), []);
    guardarRechazadas(a, [
      { partida: partida("x"), codigo: "23514", mensaje: "check", en: "2026-12-01T00:00:00Z" },
    ]);
    guardarRechazadas(a, [
      { partida: partida("y"), codigo: "22P02", mensaje: "cast", en: "2026-12-01T00:00:01Z" },
    ]);
    assert.deepEqual(leerRechazadas(a).map((r) => r.partida.id), ["x", "y"]);
    assert.equal(a.datos.has(CLAVE_COLA), false, "no toca la cola principal");
  });
});

describe("normalización", () => {
  it("ajusta la partida a las restricciones de la tabla", () => {
    const p = normalizarPartida(
      partida("a", {
        nombre: "  juan diego alomía  ",
        nivel: 9,
        puntaje: 250.6,
        pico: -3,
        duracion_ms: 99999,
        nivel_nombre: "x".repeat(40),
        jugado_en: "no es fecha",
      }),
    );
    assert.equal(p.nombre, "JUAN DIEGO A");
    assert.equal(p.nivel, 5);
    assert.equal(p.puntaje, 200);
    assert.equal(p.pico, 0);
    assert.equal(p.duracion_ms, 60000);
    assert.equal(p.nivel_nombre.length, 24);
    assert.ok(!Number.isNaN(Date.parse(p.jugado_en)));
  });

  it("valida celular y correo; quita el contacto si no queda ninguno válido", () => {
    assert.equal(normalizarCelular("+57 300 123 4567"), "+573001234567");
    assert.equal(normalizarCelular("300-123-4567"), "3001234567");
    assert.equal(normalizarCelular("123"), undefined);
    assert.equal(normalizarCorreo("  Ana@Correo.COM "), "ana@correo.com");
    assert.equal(normalizarCorreo("ana@correo"), undefined);

    const base = {
      acepta_datos: true as const,
      acepta_en: "2026-12-01T15:00:00Z",
      version_autorizacion: "v1",
    };
    const sinValidos = normalizarPartida(
      partida("a", { contacto: { ...base, celular: "12", correo: "x@" } }),
    );
    assert.equal(sinValidos.contacto, undefined);

    const soloCorreo = normalizarPartida(
      partida("a", { contacto: { ...base, celular: "12", correo: "a@b.co" } }),
    );
    assert.deepEqual(soloCorreo.contacto, {
      correo: "a@b.co",
      acepta_datos: true,
      acepta_en: "2026-12-01T15:00:00.000Z",
      version_autorizacion: "v1",
    });
  });
});

const contacto = {
  celular: "3001234567",
  acepta_datos: true as const,
  acepta_en: "2026-12-01T15:01:00.000Z",
  version_autorizacion: "v1",
};

describe("endurecimiento (revisión de seguridad y offline)", () => {
  it("pasa a mayúsculas antes de recortar el nombre a 12", () => {
    const p = normalizarPartida(partida("a", { nombre: "straßeeeeeee" }));
    assert.equal(p.nombre, "STRASSEEEEEE");
    assert.ok(p.nombre.length <= 12);
  });

  it("las rechazadas se guardan SIN contacto", () => {
    const a = almacenFalso();
    guardarRechazadas(a, [
      { partida: partida("x", { contacto }), codigo: "23514", mensaje: "m", en: "t" },
    ]);
    const raw = a.datos.get(CLAVE_RECHAZADAS) ?? "";
    assert.ok(!raw.includes("3001234567"));
    assert.equal(leerRechazadas(a)[0].partida.contacto, undefined);
  });

  it("leerRechazadas limpia contactos guardados por versiones viejas", () => {
    const a = almacenFalso({
      [CLAVE_RECHAZADAS]: JSON.stringify([
        { partida: partida("x", { contacto }), codigo: "23514", mensaje: "m", en: "t" },
      ]),
    });
    assert.equal(leerRechazadas(a)[0].partida.contacto, undefined);
  });

  it("purga el contacto de las partidas viejas y conserva la partida", () => {
    const ahora = Date.parse("2026-12-10T15:00:00Z");
    const cola = [
      partida("vieja", { contacto }),
      partida("nueva", { contacto: { ...contacto, acepta_en: "2026-12-09T15:00:00Z" } }),
      partida("sin"),
    ];
    const r = purgarContactosViejos(cola, ahora, 3 * 86_400_000);
    assert.deepEqual(r.map((p) => p.id), ["vieja", "nueva", "sin"]);
    assert.equal(r[0].contacto, undefined);
    assert.ok(r[1].contacto);
  });

  it("quitarEnviada quita la misma versión o la que no tiene contacto", () => {
    const sin = partida("a");
    const con = partida("a", { contacto });
    assert.deepEqual(quitarEnviada([sin, partida("b")], con).map((p) => p.id), ["b"]);
    assert.deepEqual(quitarEnviada([con], con), []);
    // Se envió sin contacto pero en la cola quedó la versión con contacto: se conserva.
    assert.deepEqual(quitarEnviada([con], sin), [con]);
    assert.deepEqual(sinContacto(con), sin);
  });

  it("las retenidas no se envían hasta que vencen", () => {
    const ahora = 1_000_000;
    const ret = parsearRetenidas(JSON.stringify({ a: ahora + 5000, b: ahora - 1, c: "x" }), ahora);
    assert.deepEqual(ret, { a: ahora + 5000 });
    const cola = [partida("a"), partida("b")];
    assert.deepEqual(listasParaEnviar(cola, ret, ahora).map((p) => p.id), ["b"]);
    assert.deepEqual(listasParaEnviar(cola, ret, ahora + 6000).map((p) => p.id), ["a", "b"]);
    assert.deepEqual(parsearRetenidas("{roto", ahora), {});
  });

  it("si el contacto es inválido para el servidor, reintenta sin contacto", async () => {
    const enviados: PartidaPayload[] = [];
    const r = await procesarCola([partida("a", { contacto }), partida("b")], async (p) => {
      if (p.contacto) throw errorCheck();
      enviados.push(p);
    });
    assert.deepEqual(enviados.map((p) => [p.id, p.contacto]), [["a", undefined], ["b", undefined]]);
    assert.deepEqual(r.enviadas.map((p) => p.id), ["a", "b"]);
    assert.equal(r.rechazadas.length, 1);
    assert.match(r.rechazadas[0].mensaje, /Contacto descartado/);
    assert.deepEqual(r.restantes, []);
  });

  it("si el reintento sin contacto falla por red, la partida se conserva", async () => {
    let n = 0;
    const r = await procesarCola([partida("a", { contacto })], async () => {
      n++;
      throw n === 1 ? errorCheck() : errorRed();
    });
    assert.equal(r.restantes.length, 1);
    assert.ok(r.restantes[0].contacto);
    assert.equal(r.rechazadas.length, 0);
  });
});
