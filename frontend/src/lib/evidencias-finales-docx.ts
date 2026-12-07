/** Words de evidencia en `docs/auditorias-finales/` (descarga MVP). */
export const EVIDENCIAS_FINALES_DOCX = {
  "www-parte1": {
    filename:
      "1. Evidencias solicitudes web inapi parte1 - Consolidado 25-11-26.docx",
    downloadAs: "evidencias-www-inapi-parte1-consolidado.docx",
    label: "www.inapi.cl — parte 1 (consolidado)",
  },
  "www-parte2": {
    filename: "2. Evidencias solicitudes web inapi parte2.docx",
    downloadAs: "evidencias-www-inapi-parte2.docx",
    label: "www.inapi.cl — parte 2",
  },
  "tramites-siac": {
    filename:
      "10. Evidencias Cambios de contenidos_web tramites.inapi.cl formulario siac_191126.docx",
    downloadAs: "evidencias-tramites-inapi-formulario-siac.docx",
    label: "tramites.inapi.cl — formulario SIAC",
  },
  "tramites-portal": {
    filename:
      "11. Evidencias Cambios de contenidos_web tramites.inapi.cl portal tramites_191126.docx",
    downloadAs: "evidencias-tramites-inapi-portal-tramites.docx",
    label: "tramites.inapi.cl — portal trámites",
  },
} as const

export type EvidenciasFinalesDocxKey = keyof typeof EVIDENCIAS_FINALES_DOCX

export const EVIDENCIAS_FINALES_DOCX_KEYS = Object.keys(
  EVIDENCIAS_FINALES_DOCX,
) as EvidenciasFinalesDocxKey[]