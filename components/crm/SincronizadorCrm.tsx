"use client";

import { useEffect } from "react";
import { iniciarSincronizacion } from "@/lib/crm/outbox";

/**
 * Envía en segundo plano las partidas que quedaron en la cola local
 * (sin internet al terminar el juego): al cargar, al volver la conexión y
 * cada 30 s. Va una sola vez en el layout global; no pinta nada.
 */
export function SincronizadorCrm() {
  useEffect(() => iniciarSincronizacion(), []);
  return null;
}
