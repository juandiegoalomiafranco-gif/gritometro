/**
 * Pruebas del exportador CSV del CRM. Se corren con `npm test` (node --test).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { CSV_BOM, celdaCsv, fechaHoraBogota, partidasACsv } from "./csv.ts";
import type { PartidaConContacto } from "./types.ts";

function fila(extra: Partial<PartidaConContacto> = {}): PartidaConContacto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    jugado_en: "2026-12-01T20:05:09.000Z",
    dia: "2026-12-01",
    dispositivo: "totem-1",
    nombre: "ANA",
    dificultad: "medium",
    nivel: 3,
    nivel_nombre: "Grito",
    puntaje: 120,
    pico: 80,
    duracion_ms: 5000,
    contacto: null,
    ...extra,
  };
}

/** Separa un CSV en filas/celdas respetando comillas (para verificar). */
function parsear(csv: string): string[][] {
  const filas: string[][] = [];
  let celda = "";
  let fila: string[] = [];
  let entreComillas = false;
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (entreComillas) {
      if (ch === '"' && csv[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (ch === '"') {
        entreComillas = false;
      } else {
        celda += ch;
      }
    } else if (ch === '"') {
      entreComillas = true;
    } else if (ch === ";") {
      fila.push(celda);
      celda = "";
    } else if (ch === "\r" && csv[i + 1] === "\n") {
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
      i++;
    } else {
      celda += ch;
    }
  }
  if (celda !== "" || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  return filas;
}

describe("celdaCsv", () => {
  it("deja intactos los valores simples", () => {
    assert.equal(celdaCsv("ANA"), "ANA");
    assert.equal(celdaCsv(120), "120");
    assert.equal(celdaCsv(null), "");
    assert.equal(celdaCsv(undefined), "");
    assert.equal(celdaCsv(Number.NaN), "");
  });

  it("escapa ; comillas y saltos de línea", () => {
    assert.equal(celdaCsv("a;b"), '"a;b"');
    assert.equal(celdaCsv('di "hola"'), '"di ""hola"""');
    assert.equal(celdaCsv("línea1\nlínea2"), '"línea1\nlínea2"');
    assert.equal(celdaCsv("a\r\nb"), '"a\r\nb"');
  });

  it("neutraliza fórmulas y deja el celular con + como texto", () => {
    assert.equal(celdaCsv("=HYPERLINK(1)"), "'=HYPERLINK(1)");
    assert.equal(celdaCsv("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(celdaCsv("+cmd"), "'+cmd");
    assert.equal(celdaCsv("-2+3;x"), "\"'-2+3;x\"");
    assert.equal(celdaCsv("+573001234567"), "'+573001234567");
    assert.equal(celdaCsv("3001234567"), "3001234567");
    assert.equal(celdaCsv("-15"), "-15");
  });
});

describe("partidasACsv", () => {
  it("empieza con BOM UTF-8, usa ; y CRLF, y trae encabezados", () => {
    const csv = partidasACsv([]);
    assert.ok(csv.startsWith(CSV_BOM));
    assert.equal(csv.charCodeAt(0), 0xfeff);
    assert.ok(csv.endsWith("\r\n"));
    const filas = parsear(csv.slice(1));
    assert.equal(filas.length, 1);
    assert.equal(filas[0][0], "Fecha y hora (Bogotá)");
    assert.ok(filas[0].includes("Celular"));
  });

  it("ida y vuelta con nombres raros, contacto y fecha en hora de Bogotá", () => {
    const csv = partidasACsv([
      fila({
        nombre: 'O"NEIL;\nX',
        contacto: {
          celular: "+573001234567",
          correo: "ana@correo.com",
          acepta_en: "2026-12-01T20:06:00.000Z",
          version_autorizacion: "v1-borrador-2026-12",
        },
      }),
      fila({ id: "otro", nombre: "LUIS", dificultad: "hard", pico: null, duracion_ms: null }),
    ]);
    const filas = parsear(csv.slice(1));
    assert.equal(filas.length, 3);
    const enc = filas[0];
    const col = (nombre: string) => enc.indexOf(nombre);
    const [, f1, f2] = filas;
    assert.equal(f1.length, enc.length);
    assert.equal(f1[col("Nombre")], 'O"NEIL;\nX');
    assert.equal(f1[col("Fecha y hora (Bogotá)")], "2026-12-01 15:05:09");
    assert.equal(f1[col("Dificultad")], "Intermedio");
    assert.equal(f1[col("Celular")], "'+573001234567");
    assert.equal(f1[col("Correo")], "ana@correo.com");
    assert.equal(f1[col("Autorizó datos")], "Sí");
    assert.equal(f1[col("Fecha autorización (Bogotá)")], "2026-12-01 15:06:00");
    assert.equal(f2[col("Dificultad")], "Difícil");
    assert.equal(f2[col("Pico")], "");
    assert.equal(f2[col("Autorizó datos")], "No");
    assert.equal(f2[col("Celular")], "");
  });

  it("fechaHoraBogota cruza la medianoche correctamente (UTC-5)", () => {
    assert.equal(fechaHoraBogota("2026-12-02T03:30:00Z"), "2026-12-01 22:30:00");
    assert.equal(fechaHoraBogota("no-fecha"), "");
    assert.equal(fechaHoraBogota(null), "");
  });
});
