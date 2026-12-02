/**
 * Validación de los datos de contacto del tótem (pantalla /contact).
 * Mensajes en español de Colombia, pensados para leerse a 1 m.
 */

/** Celular colombiano: 10 dígitos que empiezan por 3. */
const CELULAR_CO = /^3\d{9}$/;
/** Correo razonable (el servidor vuelve a validar con su propio check). */
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;

export const CELULAR_MAX = 10;
export const CORREO_MAX = 120;

export function limpiarCelular(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, CELULAR_MAX);
}

export function limpiarCorreo(valor: string): string {
  return valor.replace(/\s/g, "").toLowerCase().slice(0, CORREO_MAX);
}

/** Devuelve el mensaje de error o null si el celular es válido. */
export function errorCelular(celular: string): string | null {
  if (celular.length === 0) return null;
  if (!CELULAR_CO.test(celular)) {
    return "El celular debe tener 10 dígitos y empezar por 3.";
  }
  return null;
}

/** Devuelve el mensaje de error o null si el correo es válido. */
export function errorCorreo(correo: string): string | null {
  if (correo.length === 0) return null;
  if (correo.length > CORREO_MAX || !CORREO.test(correo)) {
    return "Revisa el correo: debe verse como nombre@correo.com.";
  }
  return null;
}

/** «3001234567» → «300 123 4567» (solo para mostrar). */
export function formatearCelular(celular: string): string {
  return [celular.slice(0, 3), celular.slice(3, 6), celular.slice(6)]
    .filter(Boolean)
    .join(" ");
}
