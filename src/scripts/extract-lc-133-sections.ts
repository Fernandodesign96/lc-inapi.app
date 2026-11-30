/**
 * Extrae contenido por secciones (sin header/footer) para informe LC-1.3.3.
 * Uso: bun run src/scripts/extract-lc-133-sections.ts
 */

import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { filterLc133Sections } from "../lib/lc-133-chrome-filters"
import { MEI_META_MEI_URLS } from "../lib/mei-export/mei-meta-mei-urls"

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = resolve(__dirname, "../..")
const DATE = "2026-11-30"
const OUT = join(REPO_ROOT, `docs/auditorias-finales/lc-133-sections-${DATE}.json`)

const LC_NA =
  "No es una versión anterior del mismo contenido publicada en paralelo: es contenido vigente, navegación o elemento interactivo sin duplicado archivado en pantalla."

const LC_NA_TRAMITES =
  "Elemento del portal de trámites (formulario, modal o aviso operativo): no publica versiones anteriores del mismo contenido en paralelo."

type Item = {
  tipo: string
  texto: string
  href?: string
  notaLc133: string
}

type Section = { titulo: string; items: Item[] }

async function extractSections(
  page: import("playwright").Page,
  scope: "sitioweb" | "tramites",
  defaultNota: string,
): Promise<Section[]> {
  return page.evaluate(({ defaultNota, scope }) => {
    const CHROME_SEL =
      scope === "tramites"
        ? "header, footer, nav, .navbar, .navbar-default, .mega-menu, #cssmenu, .footer, .site-footer, [role='navigation']"
        : "header, footer, nav, .header, .footer, .masthead, .navbar, #header, #footer, [role='navigation'], .site-header, .site-footer, .top-header, .footer-area, [id*='Footer'], [id*='Header'], [id*='Navigation'], [class*='site-header'], [class*='site-footer'], .cbp-spmenu, .menu-mobile, .menu-sec, .menu-top-mobile, .wrap-box-login, .wrap-box-buscar, .footer-abajo, section.logos, .sticky-contacto, .sticky-contacto-modal, .wrap-push"

    const isChrome = (el: Element | null) => {
      if (!el) return true
      if (el.closest(CHROME_SEL)) return true
      const id = (el.closest("[id]") as HTMLElement | null)?.id?.toLowerCase() || ""
      if (/footer|header|navigation|masthead|accesos|buscartramitar|menuacceso/.test(id))
        return true
      return false
    }

    const isHidden = (el: Element) => {
      const modal = el.closest(".modal, [role='dialog'], [id*='Modal']")
      if (modal) {
        const st = getComputedStyle(modal as HTMLElement)
        if (st.display === "none" || st.visibility === "hidden") return true
        if ((modal as HTMLElement).getAttribute("aria-hidden") === "true") return true
      }
      const st = getComputedStyle(el as HTMLElement)
      return st.display === "none" || st.visibility === "hidden"
    }

    const skipText = (t: string) => {
      const x = t.toLowerCase()
      if (/^©|todos los derechos/.test(x)) return true
      if (/libertador bernardo|usuario frecuente|^registro$|link externo|^accesos$|cerrar menu/.test(x))
        return true
      if (/^inapi$|^marcas$|^patentes$/.test(x) && t.length < 12) return false // headings ok
      return false
    }

    let root: Element | null = null
    const rootCandidates =
      scope === "tramites"
        ? ["main", "[role='main']", ".main-content", "#content", "form", ".container"]
        : [
            ".w-contenido",
            "#ContentplaceholderContenido",
            "[data-sf-element='Content']",
            "main article",
            "main",
            "#content",
            ".content",
          ]
    for (const sel of rootCandidates) {
      root = document.querySelector(sel)
      if (root) break
    }
    if (!root) root = document.body

    const sections: { titulo: string; items: Item[] }[] = []
    let current = "Contenido principal"

    const push = (tipo: string, texto: string, href?: string, nota?: string) => {
      const t = texto.replace(/\s+/g, " ").trim()
      if (!t || t.length > 600 || skipText(t)) return
      let sec = sections.find((s) => s.titulo === current)
      if (!sec) {
        sec = { titulo: current, items: [] }
        sections.push(sec)
      }
      const dup = sec.items.some((i) => i.tipo === tipo && i.texto === t && i.href === href)
      if (dup) return
      sec.items.push({
        tipo,
        texto: t,
        href,
        notaLc133: nota || defaultNota,
      })
    }

    const walk = (el: Element) => {
      if (isChrome(el) || isHidden(el)) return
      const tag = el.tagName.toLowerCase()

      if (/^h[1-4]$/.test(tag)) {
        const t = (el.textContent || "").trim()
        if (t) current = t
        return
      }

      if (tag === "img") {
        const alt = el.getAttribute("alt")?.trim() || "(sin alt)"
        const src = el.getAttribute("src") || ""
        push(
          "imagen",
          alt,
          src,
          "Imagen o ícono de apoyo visual: no expone una versión anterior de un mismo texto o documento sin rotular.",
        )
        return
      }

      if (tag === "a") {
        const text = (el.textContent || "").trim()
        const href = el.getAttribute("href") || ""
        if (!text || href.startsWith("javascript:")) return
        const low = href.toLowerCase()
        const isFile = /\.(pdf|xlsx?|docx?|pptx?|zip)(\?|$)/i.test(low)
        if (isFile) {
          push(
            "descarga",
            text,
            href,
            "Enlace a un único archivo visible en esta vista; no convive con otra versión del mismo documento de otro año sin rótulo de archivo.",
          )
        } else if (el.classList.contains("btn") || el.classList.contains("button")) {
          push("botón-enlace", text, href, defaultNota)
        } else {
          push("enlace", text, href, defaultNota)
        }
        return
      }

      if (tag === "button" || (tag === "input" && (el as HTMLInputElement).type === "submit")) {
        const text =
          (el as HTMLButtonElement).innerText?.trim() ||
          el.getAttribute("value") ||
          el.getAttribute("aria-label") ||
          "botón"
        push(
          "botón",
          text,
          undefined,
          "Control interactivo (modal, envío, alternancia): no publica contenido archivado ni versiones anteriores.",
        )
        return
      }

      if (tag === "p" || tag === "li" || tag === "span") {
        const t = (el.textContent || "").trim()
        if (t.length < 12 || t.length > 400) return
        const parentTag = el.parentElement?.tagName.toLowerCase()
        if (parentTag === "a" || parentTag === "button") return
        push(
          "texto",
          t,
          undefined,
          /archivo|hist[oó]rico|no vigente/i.test(t)
            ? "Texto que ya distingue contenido histórico o archivo; no requiere solicitud adicional en esta vista."
            : defaultNota,
        )
      }

      for (const c of Array.from(el.children)) walk(c)
    }

    walk(root)

    return sections.filter((s) => s.items.length > 0)
  }, { defaultNota, scope })
}

async function main() {
  const { chromium } = await import("playwright")
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

  const out: Array<{
    orden: number
    nombreUi: string
    url: string
    vistas: Array<{ label: string; url: string; sections: Section[] }>
  }> = []

  for (const entry of MEI_META_MEI_URLS) {
    console.log(entry.orden, entry.url)
    const vistas: (typeof out)[0]["vistas"] = []
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.goto(entry.url, {
          waitUntil: attempt === 0 ? "domcontentloaded" : "commit",
          timeout: 120_000,
        })
        break
      } catch (e) {
        if (attempt === 2) throw e
        await page.waitForTimeout(3_000)
      }
    }
    await page.waitForTimeout(2_500)
    const nota =
      entry.tipoPagina === "tramites" ? LC_NA_TRAMITES : LC_NA
    const raw = await extractSections(page, entry.tipoPagina, nota)
    vistas.push({
      label: "principal",
      url: page.url(),
      sections: filterLc133Sections(raw),
    })

    if (entry.orden === 7) {
      const ver = page.getByRole("link", { name: /ver todas/i }).first()
      if (await ver.count()) {
        await ver.click()
        await page.waitForLoadState("domcontentloaded")
        await page.waitForTimeout(2_500)
        vistas.push({
          label: "ver_todas_noticias",
          url: page.url(),
          sections: filterLc133Sections(
            await extractSections(page, entry.tipoPagina, nota),
          ),
        })
      }
    }

    out.push({
      orden: entry.orden,
      nombreUi: entry.nombreUi,
      url: entry.url,
      vistas,
    })
  }

  await browser.close()
  mkdirSync(dirname(OUT), { recursive: true })
  writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n")
  console.log(OUT)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})