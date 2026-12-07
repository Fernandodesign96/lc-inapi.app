# Nota analítica — 4 Words de evidencias (dic 2026)

**Carpeta:** `docs/auditorias-finales/`  
**Alcance:** lectura de los cuatro consolidados de evidencias; sin edición en trámites 10/11.

## Resumen por documento

| Documento | Alcance | Filas con tabla + capturas | Estado evidencias |
| --- | --- | --- | --- |
| `10. … formulario siac_191126.docx` | `tramites.inapi.cl` — formulario SIAC | 5 solicitudes | **Cierre:** correcciones implementadas; Observaciones con hito/criterio/cumplimiento en negrita y pregunta LC en texto plano. |
| `11. … portal tramites_191126.docx` | `tramites.inapi.cl` — portal trámites | (misma estructura que 10) | **Cierre:** idem SIAC. |
| `1. … parte1 - Consolidado 25-11-26 (1).docx` | `www.inapi.cl` — bloque 1 (home, secciones principales, buscador, etc.) | 16 filas de datos en 1 tabla | **Consolidado con capturas Antes/Después**; Observaciones enriquecidas con preguntas LC (dic 2026). |
| `2. … parte2.docx` | `www.inapi.cl` — bloque 2 (marcas, patentes, acerca-de, sala de prensa, noticias, etc.) | 12 filas en 5 tablas | **Consolidado**; Observaciones enriquecidas con preguntas LC (dic 2026). |

Los Words **10** y **11** sirven de **plantilla de formato** para Observaciones (cabecera Checklist en negrita + pregunta del checklist sin negrita).

## Correcciones pendientes en producción (www.inapi.cl)

No están listas para evidencia final en el consolidado; siguen en cola de implementación:

1. **Novedades (home):** preposición «de» en fechas del carrusel (`source_id` 1 / inventario fila 1.5 — Hito 1, Criterio 1).
2. **Detalle noticias (2 URLs):** alineación del texto a la izquierda (Hito 7, Criterio 34 — `LC-1.2.3-02`; URLs sala de prensa / detalle en Words 7–9).
3. **Pie «Actualización»:** formato «Actualización: DD de mes del AAAA» (sin guión sobrante, mes en minúscula; ligado a Hito 4 / Criterio 27 — `LC-1.1.4-01`).

## MVP descargable (proveedor/futuro)

- Generado con `bun run build:words-proveedor-futuro` desde los 9 Words fuente en `docs/words-solicitudes-correccion/`.
- **Iteración actual:** solo enriquecimiento de **Observaciones** (preguntas LC + negritas); original, propuesto e imágenes sin cambio hasta nuevo Word consolidado post-corrección.
- API: `auditorias/evidencias/solicitudes-correcciones-proveedor/{proveedor,futuro}.docx`.

## Archivos de soporte generados

- `_criterios-anadidos-observaciones.json` — listado de preguntas LC insertadas en parte1/parte2.
- Respaldos: `*.docx.bak` de parte1 y parte2 antes del patch OOXML.