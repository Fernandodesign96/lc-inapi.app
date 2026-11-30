/**
 * Convierte Markdown simple (informes auditorías) a .docx (Calibri).
 * Uso: bun run src/scripts/md-to-docx.ts <entrada.md> [salida.docx]
 */
import { readFileSync, writeFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type FileChild,
} from "docx"

const __dirname = dirname(fileURLToPath(import.meta.url))
const FONT = "Calibri"
const SIZE = 22 // 11 pt

/** Evita caracteres de control que rompen OOXML en Word para Windows. */
function sanitizeXmlText(text: string): string {
  return text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
}

function runsFromInline(text: string): TextRun[] {
  text = sanitizeXmlText(text)
  const runs: TextRun[] = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      runs.push(
        new TextRun({ text: text.slice(last, m.index), font: FONT, size: SIZE }),
      )
    }
    const token = m[1]
    if (token.startsWith("**")) {
      runs.push(
        new TextRun({
          text: token.slice(2, -2),
          font: FONT,
          size: SIZE,
          bold: true,
        }),
      )
    } else {
      runs.push(
        new TextRun({
          text: token.slice(1, -1),
          font: "Consolas",
          size: SIZE,
        }),
      )
    }
    last = m.index + token.length
  }
  if (last < text.length) {
    runs.push(new TextRun({ text: text.slice(last), font: FONT, size: SIZE }))
  }
  if (runs.length === 0) {
    runs.push(new TextRun({ text, font: FONT, size: SIZE }))
  }
  return runs
}

function parseTableRow(line: string): string[] {
  return line
    .split("|")
    .map((c) => c.trim())
    .filter((_, i, arr) => i > 0 && i < arr.length - 1)
}

function isTableSeparator(line: string): boolean {
  return /^\|?[\s:-]+\|/.test(line) && line.includes("---")
}

function mdToDocxChildren(md: string): FileChild[] {
  const children: FileChild[] = []
  const lines = md.split(/\r?\n/)
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (trimmed === "" || trimmed === "---") {
      i++
      continue
    }

    if (trimmed.startsWith("# ")) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          children: runsFromInline(trimmed.slice(2)),
        }),
      )
      i++
      continue
    }

    if (trimmed.startsWith("## ")) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          children: runsFromInline(trimmed.slice(3)),
        }),
      )
      i++
      continue
    }

    if (trimmed.startsWith("#### ")) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          children: runsFromInline(trimmed.slice(5)),
        }),
      )
      i++
      continue
    }

    if (trimmed.startsWith("|")) {
      const header = parseTableRow(trimmed)
      i++
      if (i < lines.length && isTableSeparator(lines[i])) i++
      const rows: string[][] = [header]
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        if (!isTableSeparator(lines[i])) {
          rows.push(parseTableRow(lines[i].trim()))
        }
        i++
      }
      const colCount = Math.max(...rows.map((r) => r.length))
      const table = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: rows.map(
          (cells, ri) =>
            new TableRow({
              children: Array.from({ length: colCount }, (_, ci) => {
                const text = cells[ci] ?? ""
                return new TableCell({
                  children: [
                    new Paragraph({
                      children: runsFromInline(text),
                      alignment:
                        ri === 0 ? AlignmentType.CENTER : AlignmentType.LEFT,
                    }),
                  ],
                })
              }),
            }),
        ),
      })
      children.push(table)
      children.push(new Paragraph({ text: "" }))
      continue
    }

    if (trimmed.startsWith("- ")) {
      children.push(
        new Paragraph({
          children: runsFromInline(`• ${trimmed.slice(2)}`),
          indent: { left: 360 },
        }),
      )
      i++
      continue
    }

    if (/^\d+\.\s/.test(trimmed)) {
      children.push(
        new Paragraph({
          children: runsFromInline(trimmed),
          indent: { left: 360 },
        }),
      )
      i++
      continue
    }

    children.push(
      new Paragraph({
        children: runsFromInline(trimmed),
      }),
    )
    i++
  }

  return children
}

async function main() {
  const inArg = process.argv[2]
  if (!inArg) {
    console.error("Uso: bun run src/scripts/md-to-docx.ts <entrada.md> [salida.docx]")
    process.exit(1)
  }
  const inPath = resolve(inArg)
  const outPath =
    process.argv[3] ??
    join(
      dirname(inPath),
      basename(inPath).replace(/\.md$/i, ".docx"),
    )

  const md = readFileSync(inPath, "utf8")
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: FONT, size: SIZE },
        },
      },
    },
    sections: [{ children: mdToDocxChildren(md) }],
  })

  const buf = await Packer.toBuffer(doc)
  writeFileSync(outPath, buf)
  console.log(outPath)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})