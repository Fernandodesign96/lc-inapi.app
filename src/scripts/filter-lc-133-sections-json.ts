/**
 * Aplica filtros de chrome al JSON de secciones ya capturado (sin red).
 */
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { filterLc133Sections } from "../lib/lc-133-chrome-filters"

const __dirname = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(__dirname, "../..")
const DATE = "2026-11-30"
const path = join(REPO, `docs/auditorias-finales/lc-133-sections-${DATE}.json`)

type Row = {
  vistas: Array<{ sections: Parameters<typeof filterLc133Sections>[0] }>
}

const data = JSON.parse(readFileSync(path, "utf8")) as Row[]
for (const row of data) {
  for (const vista of row.vistas) {
    vista.sections = filterLc133Sections(vista.sections)
  }
}
writeFileSync(path, JSON.stringify(data, null, 2) + "\n")
console.log("Filtered", path)