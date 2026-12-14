// Rutas y textos fijos de las páginas legales. Las fuentes de cada texto están
// en docs/LEGALES.md: si cambia la norma, se cambia acá y allá.

export const LEGAL_PATHS = {
  terms: "/legales/terminos",
  privacy: "/legales/privacidad",
  revocation: "/legales/arrepentimiento",
} as const;

/** Fecha de la última revisión de los textos legales. */
export const LEGAL_TEXTS_UPDATED = "14 de diciembre de 2026";

/** Días corridos para arrepentirse (art. 34 de la Ley 24.240 y art. 1110 del Código Civil y Comercial). */
export const REVOCATION_DAYS = 10;

/** Leyenda de la AAIP, textual (Resolución AAIP 14/2018, artículo 3°). */
export const AAIP_LEGEND =
  "LA AGENCIA DE ACCESO A LA INFORMACIÓN PÚBLICA, en su carácter de Órgano de Control de la Ley N° 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.";

export const AAIP_URL = "https://www.argentina.gob.ar/aaip/datospersonales";

/** Trámite oficial para reclamar ante Defensa del Consumidor (Ventanilla Federal Única). */
export const CONSUMER_COMPLAINTS_URL =
  "https://www.argentina.gob.ar/servicio/iniciar-un-reclamo-ante-defensa-del-consumidor";

export const MERCADO_PAGO_PRIVACY_URL = "https://www.mercadopago.com.ar/privacidad";
