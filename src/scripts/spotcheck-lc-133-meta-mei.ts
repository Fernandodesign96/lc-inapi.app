/// <reference lib="dom" />
/**
 * Spot-check LC-1.3.3-01 (archivo no vigente) en las 11 URLs META MEI.
 *
 * Uso:
 *   bun run src/scripts/spotcheck-lc-133-meta-mei.ts
 *   bun run src/scripts/spotcheck-lc-133-meta-mei.ts -- --date 2026-11-30
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { MEI_META_MEI_URLS } from "../lib/mei-export/mei-meta-mei-urls"

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, "../..")

const ARCHIVE_RE =
  /archivo|hist[oó]rico|no vigente|versi[oó]n anterior|obsoleto|edici[oó]n anterior/i
const YEAR_RE = /\b(19\d{2}|20\d{2})\b/g

type LinkRow = { text: string; href: string }
type Snippet = { year: number; excerpt: string; hasArchiveLabel: boolean }

type PageExtract = {
  url: string
  title: string
  links: LinkRow[]
  snippetsWithYear: Snippet[]
  archiveLabeledLinks: LinkRow[]
  suspectUnlabeled: LinkRow[]
  bodyTextLength: number
}

type SpotRow = {
  orden: number
  nombreUi: string
  tipoPagina: "sitioweb" | "tramites"
  auditId: string | null
  url: string
  capturaFecha: string
  views: Array<{
    label: string
    url: string
    screenshot: string
    extract: PageExtract
  }>
  heuristicVerdict: "no_aplica" | "cumple" | "incumple" | "revisar"
  heuristicNotes: string[]
}

function parseDateArg(argv: string[]): string {
  const i = argv.indexOf("--date")
  if (i >= 0 && argv[i + 1]) return argv[i + 1]
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function slug(orden: number): string {
  return `orden-${String(orden).padStart(2, "0")}`
}

async function extractPage(page: import("playwright").Page): Promise<PageExtract> {
  return page.evaluate(() => {
    const ARCHIVE =
      /archivo|hist[oó]rico|no vigente|versi[oó]n anterior|obsoleto|edici[oó]n anterior/i
    const YEAR = /\b(19\d{2}|20\d{2})\b/g

    const links: { text: string; href: string }[] = []
    for (const a of Array.from(document.querySelectorAll("a[href]"))) {
      const text = (a.textContent || "").replace(/\s+/g, " ").trim()
      const href = a.getAttribute("href") || ""
      if (text.length > 0 && href.length > 0 && text.length < 500) {
        links.push({ text, href })
      }
    }

    const bodyText = (document.body?.innerText || "").replace(/\s+/g, " ")
    const snippetsWithYear: {
      year: number
      excerpt: string
      hasArchiveLabel: boolean
    }[] = []
    const seen = new Set<string>()
    let m: RegExpExecArray | null
    const scan = bodyText.slice(0, 120_000)
    while ((m = YEAR.exec(scan)) !== null) {
      const year = Number(m[1])
      const start = Math.max(0, m.index - 70)
      const end = Math.min(scan.length, m.index + 70)
      const excerpt = scan.slice(start, end).trim()
      const key = `${year}:${excerpt.slice(0, 40)}`
      if (!seen.has(key)) {
        seen.add(key)
        snippetsWithYear.push({
          year,
          excerpt,
          hasArchiveLabel: ARCHIVE.test(excerpt),
        })
      }
      if (snippetsWithYear.length > 80) break
    }

    const archiveLabeledLinks = links.filter((l) => ARCHIVE.test(l.text))
    const suspectUnlabeled = links.filter((l) => {
      const years = [...l.text.matchAll(/\b(19\d{2}|20\d{2})\b/g)].map((x) =>
        Number(x[1]),
      )
      if (years.length === 0) return false
      if (ARCHIVE.test(l.text)) return false
      // Año en el rótulo sin marca de archivo (candidato)
      return years.some((y) => y < 2026)
    })

    return {
      url: location.href,
      title: document.title || "",
      links,
      snippetsWithYear,
      archiveLabeledLinks,
      suspectUnlabeled,
      bodyTextLength: bodyText.length,
    }
  })
}

function classifyHeuristic(
  extract: PageExtract,
  extraViews: PageExtract[],
): { verdict: SpotRow["heuristicVerdict"]; notes: string[] } {
  const notes: string[] = []
  const all = [extract, ...extraViews]
  const archiveLinks = all.flatMap((e) => e.archiveLabeledLinks)
  const suspects = all.flatMap((e) => e.suspectUnlabeled)

  // Coexistencia de años distintos en la misma vista (no noticia aislada)
  const yearsInPage = new Set(
    all.flatMap((e) => e.snippetsWithYear.map((s) => s.year)),
  )
  const hasOld = [...yearsInPage].some((y) => y < 2026)
  const hasNew = yearsInPage.has(2026)

  if (archiveLinks.length > 0) {
    notes.push(
      `Enlaces con rótulo de archivo/histórico: ${archiveLinks
        .slice(0, 5)
        .map((l) => `«${l.text.slice(0, 60)}»`)
        .join("; ")}`,
    )
  }

  if (suspects.length > 0) {
    notes.push(
      `Enlaces con año < 2026 sin palabra archivo/histórico (${suspects.length}): ${suspects
        .slice(0, 4)
        .map((l) => `«${l.text.slice(0, 55)}»`)
        .join("; ")}`,
    )
  }

  // PDF/plan institucional: varios años en pie sin archivo en el mismo snippet
  const unlabeledOldSnippets = all
    .flatMap((e) => e.snippetsWithYear)
    .filter((s) => s.year < 2026 && !s.hasArchiveLabel)
  if (unlabeledOldSnippets.length > 0 && hasOld && hasNew) {
    const sample = unlabeledOldSnippets
      .slice(0, 3)
      .map((s) => `${s.year}: …${s.excerpt.slice(0, 50)}…`)
    notes.push(`Texto con año antiguo sin rótulo cercano: ${sample.join(" | ")}`)
  }

  if (suspects.length >= 2) {
    return { verdict: "revisar", notes }
  }

  if (suspects.length === 1) {
    return {
      verdict: "revisar",
      notes: [...notes, "Un solo enlace sospechoso; revisión humana (puede ser noticia fechada)."],
    }
  }

  if (archiveLinks.length > 0 && !hasOld) {
    return {
      verdict: "cumple",
      notes: [...notes, "Rótulo histórico/archivo presente; sin coexistencia de versiones sin marcar."],
    }
  }

  if (archiveLinks.length > 0 && hasOld && unlabeledOldSnippets.length === 0) {
    return {
      verdict: "cumple",
      notes: [...notes, "Contenidos antiguos aparecen solo bajo enlaces ya rotulados."],
    }
  }

  if (!hasOld || unlabeledOldSnippets.length === 0) {
    return {
      verdict: "no_aplica",
      notes: [
        ...notes,
        "No se detectan versiones anteriores de contenido coexistiendo en pantalla.",
      ],
    }
  }

  return {
    verdict: "revisar",
    notes: [...notes, "Hay años antiguos en pantalla; clasificar manualmente (noticia vs archivo)."],
  }
}

async function main(): Promise<void> {
  const date = parseDateArg(process.argv.slice(2))
  let chromium: typeof import("playwright").chromium
  try {
    ({ chromium } = await import("playwright"))
  } catch {
    console.error(
      "Falta playwright. Ejecuta: bun add -d playwright && bun x playwright install chromium",
    )
    process.exit(1)
  }

  const outJson = join(REPO_ROOT, `docs/auditorias-finales/lc-133-spotcheck-${date}.json`)
  const shotDir = join(REPO_ROOT, "auditorias/evidencias/lc-133-spotcheck", date)
  mkdirSync(shotDir, { recursive: true })
  mkdirSync(dirname(outJson), { recursive: true })

  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "es-CL",
  })
  const page = await context.newPage()

  const rows: SpotRow[] = []

  for (const entry of MEI_META_MEI_URLS) {
    const baseSlug = slug(entry.orden)
    const views: SpotRow["views"] = []

    console.log(`[${entry.orden}/11] ${entry.url}`)
    try {
      await page.goto(entry.url, { waitUntil: "networkidle", timeout: 90_000 })
      await page.waitForTimeout(1_500)

      const shot1 = join(shotDir, `${baseSlug}-principal.png`)
      await page.screenshot({ path: shot1, fullPage: true })
      const ext1 = await extractPage(page)
      views.push({
        label: "principal",
        url: page.url(),
        screenshot: shot1.replace(REPO_ROOT + "/", ""),
        extract: ext1,
      })

      const extraExtracts: PageExtract[] = []

      if (entry.orden === 7) {
        const verTodas = page.getByRole("link", { name: /ver todas/i }).first()
        if (await verTodas.count()) {
          try {
            await verTodas.click({ timeout: 15_000 })
            await page.waitForLoadState("networkidle", { timeout: 60_000 })
            await page.waitForTimeout(1_500)
            const shot2 = join(shotDir, `${baseSlug}-ver-todas.png`)
            await page.screenshot({ path: shot2, fullPage: true })
            const ext2 = await extractPage(page)
            extraExtracts.push(ext2)
            views.push({
              label: "ver_todas_noticias",
              url: page.url(),
              screenshot: shot2.replace(REPO_ROOT + "/", ""),
              extract: ext2,
            })
          } catch (err) {
            views.push({
              label: "ver_todas_noticias_error",
              url: page.url(),
              screenshot: "",
              extract: {
                ...ext1,
                url: page.url(),
                title: `Error clic Ver todas: ${err instanceof Error ? err.message : String(err)}`,
              },
            })
          }
        } else {
          views.push({
            label: "ver_todas_no_encontrado",
            url: page.url(),
            screenshot: "",
            extract: {
              ...ext1,
              title: "No se encontró enlace «Ver todas»",
            },
          })
        }
      }

      const { verdict, notes } = classifyHeuristic(ext1, extraExtracts)

      rows.push({
        orden: entry.orden,
        nombreUi: entry.nombreUi,
        tipoPagina: entry.tipoPagina,
        auditId: entry.auditId,
        url: entry.url,
        capturaFecha: date,
        views,
        heuristicVerdict: verdict,
        heuristicNotes: notes,
      })
    } catch (err) {
      rows.push({
        orden: entry.orden,
        nombreUi: entry.nombreUi,
        tipoPagina: entry.tipoPagina,
        auditId: entry.auditId,
        url: entry.url,
        capturaFecha: date,
        views: [],
        heuristicVerdict: "revisar",
        heuristicNotes: [
          `Error de navegación: ${err instanceof Error ? err.message : String(err)}`,
        ],
      })
    }
  }

  await browser.close()

  const payload = {
    criterio: "LC-1.3.3-01",
    ptdTareas: ["518 sitio web", "473 servicios digitales"],
    fecha: date,
    rows,
  }
  writeFileSync(outJson, JSON.stringify(payload, null, 2) + "\n", "utf8")
  console.log(`\nJSON: ${outJson}`)
  console.log(`PNG:  ${shotDir}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})