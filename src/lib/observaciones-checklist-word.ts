/**
 * Enriquecimiento de columna Observaciones en Words de solicitudes:
 * cabecera Checklist (negrita) + pregunta LC (texto plano).
 */
import lcFile from "../../data/checklist-criteria-lc-ptd.json"
import { ptdHitoTareaPorCriterio } from "./ptd-hito-tarea-por-criterio"

export type ChecklistObsBlock = {
  hitoOrdinal: number
  criterioOrdinal: number
  lcId: string | null
  /** Línea completa en negrita (termina en punto). */
  headBold: string
  /** Pregunta del catálogo LC. */
  questionPlain: string
  /** Texto operativo / motivo después de la pregunta (sin negrita). */
  tailPlain: string
  questionInserted: boolean
}

export type EnrichedObservaciones = {
  blocks: ChecklistObsBlock[]
  /** Texto plano para inventario (sin marcado). */
  plainText: string
  addedQuestions: Array<{
    hitoOrdinal: number
    criterioOrdinal: number
    lcId: string | null
    question: string
  }>
}

type LcCriterion = {
  id: string
  criterion: string
  verification?: string
}

const criteria = (lcFile as { criteria: LcCriterion[] }).criteria

/** `"${hito}-${criterio}"` → pregunta LC */
let ordinalMap: Map<
  string,
  { lcId: string; criterion: string }
> | null = null

export function ordinalCriterionMap(): Map<
  string,
  { lcId: string; criterion: string }
> {
  if (ordinalMap) return ordinalMap
  ordinalMap = new Map()
  for (const c of criteria) {
    const meta = ptdHitoTareaPorCriterio(c.id)
    const h = meta.hitoOrdinal
    const k = meta.criterioOrdinal
    if (h == null || k == null) continue
    const text = (c.criterion || c.verification || "").trim()
    if (!text) continue
    ordinalMap.set(`${h}-${k}`, { lcId: c.id, criterion: text })
  }
  return ordinalMap
}

export function criterionForOrdinal(
  hitoOrdinal: number,
  criterioOrdinal: number,
): { lcId: string; criterion: string } | null {
  return ordinalCriterionMap().get(`${hitoOrdinal}-${criterioOrdinal}`) ?? null
}

const COMPLIANCE_RE =
  /^(Medianamente cumple|No cumple|Cumple con observaciones|Cumple)\s*(\(corrección\s+\d+\s+de\s+\d+\))?\s*\.?/i

const HEADER_RE =
  /(?:Checklist\s+)?Hito\s+(\d+)\s*-\s*Criterio\s+(\d+)\s*[:—]\s*/gi

function normalizeHead(
  hito: number,
  criterio: number,
  complianceRaw: string,
  correction?: string,
): string {
  let label = complianceRaw.trim()
  if (!label) label = "—"
  else {
    label = label.replace(/\.$/, "")
    if (correction && !label.includes("corrección")) {
      label = `${label} ${correction}`
    }
  }
  return `Checklist Hito ${hito} - Criterio ${criterio} — ${label}.`
}

function alreadyHasQuestion(body: string, question: string): boolean {
  const b = body.trim()
  if (!b) return false
  const qCore = question.replace(/\s+/g, " ").slice(0, 48).toLowerCase()
  const bLow = b.replace(/\s+/g, " ").toLowerCase()
  if (bLow.startsWith("¿") && bLow.includes(qCore.slice(0, 32))) return true
  if (bLow.includes(qCore.slice(0, 40))) return true
  return false
}

function splitIntoChecklistSegments(text: string): string[] {
  const t = (text || "").trim()
  if (!t) return []
  const indices: number[] = []
  const re = /(?:^|\n)\s*(?:Checklist\s+)?Hito\s+\d+\s*-\s*Criterio\s+\d+/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(t)) !== null) {
    const start = m.index + (m[0].startsWith("\n") ? 1 : 0)
    if (!indices.includes(start)) indices.push(start)
  }
  if (indices.length === 0) return [t]
  indices.sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < indices.length; i++) {
    const start = indices[i]!
    const end = indices[i + 1] ?? t.length
    parts.push(t.slice(start, end).trim())
  }
  return parts.filter(Boolean)
}

function parseSegment(segment: string): ChecklistObsBlock | null {
  const headMatch = segment.match(
    /^(?:Checklist\s+)?Hito\s+(\d+)\s*-\s*Criterio\s+(\d+)\s*[:—]\s*(.*)$/s,
  )
  if (!headMatch) return null
  const hito = Number(headMatch[1])
  const criterio = Number(headMatch[2])
  let rest = (headMatch[3] || "").trim()

  let compliance = ""
  let correction: string | undefined
  const lines = rest.split(/\n/)
  const firstLine = lines[0]?.trim() ?? ""
  const compMatch = firstLine.match(COMPLIANCE_RE)
  if (compMatch) {
    compliance = compMatch[1] ?? ""
    correction = compMatch[2]
    rest = [firstLine.slice(compMatch[0].length).trim(), ...lines.slice(1)]
      .join("\n")
      .trim()
  } else {
    const inline = firstLine.match(
      /^(Medianamente cumple|No cumple|Cumple con observaciones|Cumple)\s*(\(corrección\s+\d+\s+de\s+\d+\))?\s*\.?\s*(.*)$/i,
    )
    if (inline) {
      compliance = inline[1] ?? ""
      correction = inline[2]
      rest = [inline[4] ?? "", ...lines.slice(1)].join("\n").trim()
    }
  }

  const cat = criterionForOrdinal(hito, criterio)
  const question = cat?.criterion ?? ""
  const headBold = normalizeHead(hito, criterio, compliance, correction)

  let tailPlain = rest
  let questionInserted = false
  if (question && !alreadyHasQuestion(rest, question)) {
    questionInserted = true
    tailPlain = rest ? `${question}\n\n${rest}` : question
  } else if (question && alreadyHasQuestion(rest, question)) {
    tailPlain = rest
  }

  return {
    hitoOrdinal: hito,
    criterioOrdinal: criterio,
    lcId: cat?.lcId ?? null,
    headBold,
    questionPlain: question,
    tailPlain,
    questionInserted,
  }
}

/** Enriquece observaciones con preguntas LC y normaliza cabeceras. */
export function enrichObservacionesText(raw: string): EnrichedObservaciones {
  const segments = splitIntoChecklistSegments(raw)
  const blocks: ChecklistObsBlock[] = []
  const addedQuestions: EnrichedObservaciones["addedQuestions"] = []

  if (segments.length === 0 || !/Hito\s+\d+\s*-\s*Criterio/i.test(raw)) {
    return { blocks: [], plainText: raw, addedQuestions: [] }
  }

  for (const seg of segments) {
    const block = parseSegment(seg)
    if (!block) continue
    blocks.push(block)
    if (block.questionInserted && block.questionPlain) {
      addedQuestions.push({
        hitoOrdinal: block.hitoOrdinal,
        criterioOrdinal: block.criterioOrdinal,
        lcId: block.lcId,
        question: block.questionPlain,
      })
    }
  }

  const plainText = blocks
    .map((b) => {
      const parts = [b.headBold]
      if (b.tailPlain) parts.push("", b.tailPlain)
      return parts.join("\n")
    })
    .join("\n\n")

  return { blocks, plainText, addedQuestions }
}

/** Párrafos para docx: alterna negrita (cabecera) y cuerpo. */
export function observacionesParagraphLines(
  enriched: EnrichedObservaciones,
  footerLines: string[] = [],
): Array<{ text: string; bold: boolean }> {
  const out: Array<{ text: string; bold: boolean }> = []
  for (const b of enriched.blocks) {
    out.push({ text: b.headBold, bold: true })
    if (b.tailPlain) {
      for (const line of b.tailPlain.split("\n")) {
        if (line.trim() || out.length === 0) out.push({ text: line, bold: false })
      }
    }
    out.push({ text: "", bold: false })
  }
  for (const line of footerLines) {
    if (line) out.push({ text: line, bold: false })
  }
  return out
}

/** JSON para scripts Python (mapa ordinal → pregunta). */
export function ordinalCriterionMapJson(): Record<
  string,
  { lcId: string; criterion: string }
> {
  return Object.fromEntries(ordinalCriterionMap())
}