/**
 * Genera informe-LC-1.3.3-meta-mei-11urls.md desde lc-133-sections-*.json
 * Uso: bun run src/scripts/build-informe-lc-133-from-sections.ts
 */

import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { filterLc133Sections } from "../lib/lc-133-chrome-filters"
import { MEI_META_MEI_URLS } from "../lib/mei-export/mei-meta-mei-urls"

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, "../..")
const DATE = "2026-11-30"
const IN = join(REPO, `docs/auditorias-finales/lc-133-sections-${DATE}.json`)
const OUT = join(REPO, "docs/auditorias-finales/informe-LC-1.3.3-meta-mei-11urls.md")

const LABELS = [
  "",
  "URL 1 — Homepage www.inapi.cl",
  "URL 2 — Marcas (www.inapi.cl/marcas)",
  "URL 3 — Patentes (www.inapi.cl/patentes)",
  "URL 4 — Acerca de INAPI (www.inapi.cl/acerca-de/inapi)",
  "URL 5 — Buscador de noticias",
  "URL 6 — Solicitud nueva marcas (informativa)",
  "URL 7 — Sala de prensa / noticias",
  "URL 8 — Noticia detalle: Cuenta pública participativa 2026",
  "URL 9 — Noticia detalle: Cifra patentes nacionales",
  "URL 10 — Formulario Contacto SIAC",
  "URL 11 — Portal de Trámites (landing)",
]

const CONCLUSION_DEFAULT =
  "No es una versión anterior del mismo contenido publicada en paralelo: es contenido vigente, navegación o elemento interactivo sin duplicado archivado en pantalla."

const CONCLUSION_IMAGEN =
  "Imagen o ícono de apoyo visual: no expone una versión anterior de un mismo texto o documento sin rotular."

const CONCLUSION_DESCARGA =
  "Enlace a un único archivo visible en esta vista; no convive con otra versión del mismo documento de otro año sin rótulo de archivo."

const CONCLUSION_BOTON =
  "Control interactivo (modal, envío, alternancia): no publica contenido archivado ni versiones anteriores."

type Item = { tipo: string; texto: string; href?: string; notaLc133: string }
type Section = { titulo: string; items: Item[] }
type Row = {
  orden: number
  url: string
  vistas: Array<{ label: string; sections: Section[] }>
}

type TipoGrupo = "enlaces" | "textos" | "imagenes" | "descargas" | "botones"

const GRUPO_ORDER: TipoGrupo[] = [
  "enlaces",
  "textos",
  "imagenes",
  "descargas",
  "botones",
]

const GRUPO_LABEL: Record<TipoGrupo, string> = {
  enlaces: "Enlaces",
  textos: "Textos",
  imagenes: "Imágenes",
  descargas: "Descargas",
  botones: "Botones",
}

function fixNota(orden: number, item: Item): string {
  if (
    (orden === 8 || orden === 9) &&
    item.tipo === "texto" &&
    /\b(19|20)\d{2}\b/.test(item.texto)
  ) {
    return "Mención de un año en el cuerpo de la noticia (hecho histórico o dato de contexto): no es una versión anterior del mismo artículo conviviendo sin rotular."
  }
  if (
    orden === 7 &&
    item.tipo !== "imagen" &&
    /noticia|prensa|octubre|septiembre|noviembre|diciembre/i.test(item.texto)
  ) {
    return "Ítem de listado de noticias con su fecha de publicación: cada nota es vigente en su fecha; no es archivo de una versión previa del listado."
  }
  return item.notaLc133
}

function grupoDeItem(item: Item): TipoGrupo | null {
  if (item.tipo === "enlace" || item.tipo === "botón-enlace") return "enlaces"
  if (item.tipo === "texto") return "textos"
  if (item.tipo === "imagen") return "imagenes"
  if (item.tipo === "descarga") return "descargas"
  if (item.tipo === "botón") return "botones"
  return null
}

function conclusionCanon(item: Item, nota: string): string {
  if (/Imagen o ícono/.test(nota)) return CONCLUSION_IMAGEN
  if (/único archivo/.test(nota)) return CONCLUSION_DESCARGA
  if (/Control interactivo/.test(nota)) return CONCLUSION_BOTON
  if (nota !== CONCLUSION_DEFAULT && nota !== item.notaLc133) return nota
  if (/Mención de un año|listado de noticias|Texto que ya distingue/.test(nota))
    return nota
  if (item.tipo === "imagen") return CONCLUSION_IMAGEN
  if (item.tipo === "descarga") return CONCLUSION_DESCARGA
  if (item.tipo === "botón") return CONCLUSION_BOTON
  return CONCLUSION_DEFAULT
}

function formatItemLine(item: Item, grupo: TipoGrupo): string {
  const texto = item.texto.replace(/`/g, "'").trim()
  if (grupo === "enlaces") {
    return item.href ? `«${texto}» → \`${item.href}\`` : `«${texto}»`
  }
  if (grupo === "textos") return `«${texto}»`
  if (grupo === "imagenes") {
    return item.href ? `«${texto}» → \`${item.href}\`` : `«${texto}»`
  }
  if (grupo === "descargas") {
    return item.href ? `«${texto}» → \`${item.href}\`` : `«${texto}»`
  }
  return `«${texto}»`
}

function dedupeLines(lines: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const line of lines) {
    if (seen.has(line)) continue
    seen.add(line)
    out.push(line)
  }
  return out
}

type Bloque = {
  sectionTitles: string[]
  byGrupo: Map<TipoGrupo, { lines: string[]; conclusion: string }>
}

function isNoticiaSection(sec: Section): boolean {
  if (sec.titulo.length < 45) return false
  const hasTexto = sec.items.some((i) => i.tipo === "texto")
  return hasTexto && !/^(Para Informarse|Buscadores|TRÁMITES|Marcas|Patentes)$/i.test(sec.titulo)
}

function addItemsToBloque(bloque: Bloque, sec: Section, orden: number) {
  if (!bloque.sectionTitles.includes(sec.titulo)) {
    bloque.sectionTitles.push(sec.titulo)
  }
  for (const item of sec.items) {
    const grupo = grupoDeItem(item)
    if (!grupo) continue
    const nota = fixNota(orden, item)
    const conclusion = conclusionCanon(item, nota)
    let bucket = bloque.byGrupo.get(grupo)
    if (!bucket) {
      bucket = { lines: [], conclusion }
      bloque.byGrupo.set(grupo, bucket)
    }
    bucket.lines.push(formatItemLine(item, grupo))
    if (bucket.conclusion === CONCLUSION_DEFAULT && conclusion !== CONCLUSION_DEFAULT) {
      bucket.conclusion = conclusion
    }
  }
}

function buildBloquesHomepage(sections: Section[], orden: number): Bloque[] {
  const byTitle = new Map(sections.map((s) => [s.titulo, s]))
  const pick = (...titles: string[]) =>
    titles.map((t) => byTitle.get(t)).filter((s): s is Section => !!s)

  const bloques: Bloque[] = []
  const hero = pick(
    "Conoce y utiliza",
    "Patentes",
    "Marcas",
    "PRODUCTIVO SOSTENIBLE",
    "Programa de asistencia a inventores",
    "Cuenta Pública 2026",
  )
  const noticias = sections.filter(isNoticiaSection)
  const banners = pick(
    "PRODUCTIVO SOSTENIBLE",
    "Guías para usuarios",
    "Programa de asistencia a inventores",
    "Cuenta Pública 2026",
  )
  const guias = byTitle.get("Guías para usuarios")

  if (hero.length) {
    const b: Bloque = { sectionTitles: [], byGrupo: new Map() }
    for (const s of hero) {
      addItemsToBloque(
        b,
        {
          ...s,
          items: s.items.filter((i) => grupoDeItem(i) === "enlaces"),
        },
        orden,
      )
    }
    for (const s of noticias) {
      for (const item of s.items) {
        if (grupoDeItem(item) === "enlaces") addItemsToBloque(b, { titulo: s.titulo, items: [item] }, orden)
      }
    }
    const titles = [
      "Conoce y utiliza",
      "Patentes",
      "Marcas",
      "Producto sostenible",
      "Programa de asistencia a inventores",
      "Cuenta Pública 2026",
    ]
    b.sectionTitles = titles
    bloques.push(b)
  }

  if (noticias.length) {
    const b: Bloque = {
      sectionTitles: noticias.map((s) => s.titulo),
      byGrupo: new Map(),
    }
    for (const s of noticias) {
      addItemsToBloque(
        b,
        { ...s, items: s.items.filter((i) => grupoDeItem(i) === "textos") },
        orden,
      )
    }
    bloques.push(b)
  }

  if (banners.length) {
    const b: Bloque = { sectionTitles: [], byGrupo: new Map() }
    for (const s of banners) {
      addItemsToBloque(
        b,
        { ...s, items: s.items.filter((i) => grupoDeItem(i) === "imagenes") },
        orden,
      )
    }
    bloques.push(b)
  }

  if (guias) {
    const b: Bloque = {
      sectionTitles: ["Guías para usuarios"],
      byGrupo: new Map(),
    }
    addItemsToBloque(
      b,
      { ...guias, items: guias.items.filter((i) => grupoDeItem(i) === "descargas") },
      orden,
    )
    bloques.push(b)
  }

  return bloques
}

function buildBloques(sections: Section[], orden: number): Bloque[] {
  if (orden === 1) return buildBloquesHomepage(sections, orden)

  const bloques: Bloque[] = []
  let nav: Bloque | null = null
  let noticias: Section[] = []

  const flushNoticias = () => {
    if (noticias.length === 0) return
    const b: Bloque = {
      sectionTitles: noticias.map((s) => s.titulo),
      byGrupo: new Map(),
    }
    for (const s of noticias) addItemsToBloque(b, s, orden)
    bloques.push(b)
    noticias = []
  }

  for (const sec of sections) {
    if (sec.items.length === 0) continue

    if (isNoticiaSection(sec)) {
      if (nav) nav = null
      noticias.push(sec)
      continue
    }
    flushNoticias()

    const onlyEnlaces = sec.items.every((i) => {
      const g = grupoDeItem(i)
      return g === "enlaces" || g === null
    })

    if (onlyEnlaces && sec.items.some((i) => grupoDeItem(i) === "enlaces")) {
      if (!nav) {
        nav = { sectionTitles: [], byGrupo: new Map() }
        bloques.push(nav)
      }
      addItemsToBloque(nav, sec, orden)
      continue
    }

    if (nav) nav = null

    const b: Bloque = { sectionTitles: [], byGrupo: new Map() }
    addItemsToBloque(b, sec, orden)
    bloques.push(b)
  }
  flushNoticias()

  return bloques
}

function renderBloque(bloque: Bloque, md: { value: string }) {
  if (bloque.sectionTitles.length > 0) {
    bloque.sectionTitles.forEach((t, i) => {
      md.value += `${i + 1}. ${t}\n`
    })
    md.value += `\n`
  }

  for (const grupo of GRUPO_ORDER) {
    const bucket = bloque.byGrupo.get(grupo)
    if (!bucket || bucket.lines.length === 0) continue
    const lines = dedupeLines(bucket.lines)
    md.value += `**${GRUPO_LABEL[grupo]}:**\n\n`
    if (grupo === "enlaces" && lines.length >= 4) {
      const labels: string[] = []
      const seen = new Set<string>()
      for (const l of lines) {
        const m = l.match(/^«([^»]+)»/)
        const label = m ? m[1] : l
        if (seen.has(label)) continue
        seen.add(label)
        labels.push(label)
      }
      md.value += `${labels.join(" — ")}\n\n`
    } else {
      for (const line of lines) {
        md.value += `- ${line}\n`
      }
      md.value += `\n`
    }
    md.value += `**Conclusión:** ${bucket.conclusion}\n\n`
  }
}

const rows: Row[] = JSON.parse(readFileSync(IN, "utf8"))

let md = `# Informe Evidencias Rótulos — 11 URLs META MEI

**Fecha de revisión en vivo:** ${DATE}  
**Criterio:** rotular versiones anteriores de contenidos como **archivo no vigente** (año o periodo).  
**Metodología:** inventario textual e interactivo por URL, agrupado por **bloques visibles en pantalla**. No se listan menú superior, barra de accesos/buscador ni pie de página (componentes raíz repetidos). Tampoco modales ocultos «Buscar y tramitar» / panel INAPI si no están abiertos. Cada bloque consolida ítems por tipo (enlaces, textos, imágenes, descargas, botones) con **una conclusión** por tipo.

**Veredicto global:** **no_aplica** en las 11 URLs — no hay dos versiones del mismo contenido publicadas en paralelo sin rotular.

---

## Resumen

| URL | LC-1.3.3 |
|-----|----------|
`

for (const u of MEI_META_MEI_URLS) {
  const short = u.url.replace(/^https:\/\//, "")
  md += `| ${LABELS[u.orden]} — ${short} | no_aplica |\n`
}
md += `\n---\n\n`

for (const row of rows) {
  md += `## ${LABELS[row.orden]}\n\n`
  md += `**URL capturada:** ${row.url}\n\n`
  md += `**Veredicto Criterio:** no_aplica.\n\n`

  for (const vista of row.vistas) {
    if (row.vistas.length > 1) {
      md +=
        vista.label === "ver_todas_noticias"
          ? `### Listado extendido (tras «Ver todas las noticias»)\n\n`
          : `### Vista principal\n\n`
    }

    const vistaSections = filterLc133Sections(vista.sections)
    const bloques = buildBloques(vistaSections, row.orden)

    if (bloques.length === 0) {
      md += `_Sin contenido inventariado en el cuerpo de página (excluido chrome global)._\n\n`
      continue
    }

    const buf = { value: "" }
    for (const bloque of bloques) {
      renderBloque(bloque, buf)
    }
    md += buf.value
  }
  md += `---\n\n`
}

md += `## Cierre PTD #518 / #473

En la muestra META MEI no procede solicitar rotulado de archivo en ninguna URL: o no hay versiones anteriores visibles, o los años citados son datos periodísticos/institucionales dentro de un único contenido vigente. El consolidado de correcciones (nov 2025–26) **no requiere filas nuevas** por este criterio.
`

writeFileSync(OUT, md)
console.log(`Wrote ${OUT} (${md.split("\n").length} lines)`)