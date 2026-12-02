/**
 * Texto de autorización para el tratamiento de datos personales.
 *
 * ⚠ BORRADOR. Debe revisarlo y aprobarlo el área legal de Tecnoquímicas S.A.
 * antes de usarse en un evento real (Ley 1581 de 2012 y Decreto 1377 de 2013,
 * compilado en el Decreto 1074 de 2015). Los textos entre corchetes son datos
 * que debe completar Tecnoquímicas.
 *
 * Si el texto cambia, sube AUTORIZACION_VERSION: cada contacto guarda la
 * versión que aceptó (columna `version_autorizacion`, máximo 40 caracteres)
 * y la base SOLO acepta versiones registradas en `public.autorizaciones`
 * (con su texto exacto). Al subir la versión hay que insertar la fila nueva
 * con una migración; `autorizacion.test.ts` comprueba que el texto de aquí y
 * el de la última migración coincidan.
 *
 * El título lo pone la pantalla (AutorizacionPanel), por eso el texto
 * completo empieza directamente con la declaración.
 */

/** true mientras el texto tenga datos por completar o siga en borrador. */
export function autorizacionPendienteLegal(): boolean {
  return /\[|borrador/i.test(AUTORIZACION_VERSION + AUTORIZACION_COMPLETA);
}

export const AUTORIZACION_VERSION = "v1-borrador-2026-12";

/** Texto corto para mostrar junto a la casilla de aceptación. */
export const AUTORIZACION_CORTA =
  "Autorizo a Tecnoquímicas S.A. a tratar mi celular y/o correo para " +
  "contactarme sobre el Gritómetro Noraver Garganta y enviarme información " +
  "de sus marcas, según su Política de Tratamiento de Datos Personales " +
  "(Ley 1581 de 2012).";

/** Texto completo (pantalla de “ver más”). */
export const AUTORIZACION_COMPLETA = [
  "De manera libre, previa, expresa e informada autorizo a TECNOQUÍMICAS S.A., " +
    "[NIT por confirmar], con domicilio en [ciudad y dirección por confirmar], " +
    "como responsable del tratamiento, para recolectar, almacenar, usar y " +
    "suprimir los datos que entrego en esta actividad (nombre o apodo, número " +
    "de celular y/o correo electrónico y el resultado de mi partida).",
  "",
  "Finalidades: (1) contactarme en relación con el Gritómetro Noraver Garganta, " +
    "incluida la entrega de premios si aplica; (2) enviarme información " +
    "comercial, promocional y de bienestar de Noraver y otras marcas de " +
    "Tecnoquímicas por celular, mensajería o correo; (3) elaborar estadísticas " +
    "sobre la actividad.",
  "",
  "Mis datos podrán ser tratados por terceros encargados que presten servicios " +
    "a Tecnoquímicas (por ejemplo, proveedores de tecnología o de la " +
    "activación), bajo las mismas finalidades y con las medidas de seguridad " +
    "debidas.",
  "",
  "Como titular tengo derecho a conocer, actualizar, rectificar y suprimir mis " +
    "datos, a solicitar prueba de esta autorización, a revocarla, a ser " +
    "informado del uso que se da a mis datos y a presentar quejas ante la " +
    "Superintendencia de Industria y Comercio. Puedo ejercer estos derechos en " +
    "[correo o canal de atención por confirmar]. La Política de Tratamiento " +
    "de Datos Personales está disponible en [enlace por confirmar].",
  "",
  "Entregar mis datos es voluntario: puedo jugar y aparecer en el ranking sin " +
    "dejar celular ni correo. Declaro que soy mayor de edad o que cuento con " +
    "la autorización de mi representante legal.",
].join("\n");
