/**
 * La base solo acepta contactos con una versión registrada en
 * public.autorizaciones, con su texto exacto. Esta prueba comprueba que el
 * texto que ve el jugador (lib/crm/autorizacion.ts) sea el mismo que guarda
 * la migración que registra AUTORIZACION_VERSION.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import {
  AUTORIZACION_COMPLETA,
  AUTORIZACION_CORTA,
  AUTORIZACION_VERSION,
} from "./autorizacion.ts";

const CARPETA = join(process.cwd(), "supabase", "migrations");

function migracionDeLaVersion(): string | null {
  const archivos = readdirSync(CARPETA).filter((f) => f.endsWith(".sql")).sort().reverse();
  for (const f of archivos) {
    const sql = readFileSync(join(CARPETA, f), "utf8");
    if (sql.includes(`'${AUTORIZACION_VERSION}'`) && sql.includes("$completo$")) return sql;
  }
  return null;
}

function entre(sql: string, marca: string): string {
  const a = sql.indexOf(marca);
  const b = sql.indexOf(marca, a + marca.length);
  assert.ok(a >= 0 && b > a, `falta el bloque ${marca}`);
  return sql.slice(a + marca.length, b);
}

describe("autorización de datos", () => {
  it("la versión actual está registrada en una migración con el mismo texto", () => {
    const sql = migracionDeLaVersion();
    assert.ok(sql, `ninguna migración registra ${AUTORIZACION_VERSION} en public.autorizaciones`);
    assert.equal(entre(sql, "$corto$"), AUTORIZACION_CORTA);
    assert.equal(entre(sql, "$completo$"), AUTORIZACION_COMPLETA);
  });

  it("la versión cabe en la columna y el texto no repite el título del panel", () => {
    assert.ok(AUTORIZACION_VERSION.length <= 40);
    assert.ok(!/^AUTORIZACI/i.test(AUTORIZACION_COMPLETA));
  });
});
