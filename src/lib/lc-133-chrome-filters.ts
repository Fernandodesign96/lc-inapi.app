/** Filtros compartidos: excluir header, footer y paneles globales del inventario LC-1.3.3. */

export type Lc133Item = {
  tipo: string
  texto: string
  href?: string
  notaLc133: string
}

export type Lc133Section = { titulo: string; items: Lc133Item[] }

const DROP_SECTION_TITLES = new Set([
  "INAPI",
  "MARCAS",
  "PATENTES",
  "Buscar y tramitar",
  "BUSCAR Y TRAMITAR",
  "Av. Libertador Bernardo O'Higgins 194, Santiago",
  "Contenido principal",
])

const CHROME_TEXT = [
  /^cerrar menu$/i,
  /^accesos$/i,
  /^usuario frecuente$/i,
  /^registro$/i,
  /^link externo$/i,
  /^buscador$/i,
  /^©/i,
  /todos los derechos reservados/i,
  /¿quieres contactarnos\?/i,
  /^menú de webreader$/i,
]

const CHROME_HREF = [
  /cerrar\.png/i,
  /img-footer\.png/i,
  /logo-footer/i,
  /ic-login/i,
  /\/assets\/images\/l-(left|right)\.png/i,
]

/** Enlaces típicos del menú burger / pie global (no cuerpo de página). */
const CHROME_LINK_LABELS = new Set([
  "Centro de Documentación",
  "Sala de Prensa",
  "Preguntas Frecuentes",
  "Datos Abiertos",
  "Gasto Presupuestario",
  "Contacto",
  "Nosotros",
  "Glosario",
  "Atajos del Teclado",
  "Descarga de Visualizadores",
  "Mapa del Sitio",
  "Uso de los Contenidos de este Sitio",
  "Accesibilidad",
  "Política de privacidad",
])

export function isChromeItem(item: Lc133Item): boolean {
  const t = item.texto.trim()
  if (CHROME_TEXT.some((re) => re.test(t))) return true
  if (item.href && CHROME_HREF.some((re) => re.test(item.href!))) return true
  if (
    (item.tipo === "enlace" || item.tipo === "texto") &&
    CHROME_LINK_LABELS.has(t)
  ) {
    return true
  }
  if (item.tipo === "imagen" && t === "Cerrar menu") return true
  return false
}

export function filterLc133Sections(sections: Lc133Section[]): Lc133Section[] {
  return sections
    .filter((s) => !DROP_SECTION_TITLES.has(s.titulo))
    .filter((s) => !/^buscar y tramitar$/i.test(s.titulo))
    .map((s) => ({
      titulo: s.titulo,
      items: s.items.filter((i) => !isChromeItem(i)),
    }))
    .filter((s) => s.items.length > 0)
}