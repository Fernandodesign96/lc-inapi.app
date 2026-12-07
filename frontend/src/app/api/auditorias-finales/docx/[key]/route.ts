import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { NextResponse } from "next/server"

import {
  EVIDENCIAS_FINALES_DOCX,
  type EvidenciasFinalesDocxKey,
} from "@/lib/evidencias-finales-docx"
import { contentDispositionAttachment } from "@/lib/informe-piloto-filename"

export const runtime = "nodejs"

function repoRoot(): string {
  return process.env.LC_REPO_ROOT ?? join(process.cwd(), "..")
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string }> },
) {
  const { key: raw } = await context.params
  const key = decodeURIComponent(raw.trim()) as EvidenciasFinalesDocxKey
  const meta = EVIDENCIAS_FINALES_DOCX[key]
  if (!meta) {
    return NextResponse.json(
      {
        error:
          "key inválida. Use: www-parte1, www-parte2, tramites-siac, tramites-portal",
      },
      { status: 404 },
    )
  }

  const path = join(repoRoot(), "docs", "auditorias-finales", meta.filename)
  if (!existsSync(path)) {
    return NextResponse.json(
      { error: `Word no encontrado: ${meta.filename}` },
      { status: 404 },
    )
  }

  const bytes = new Uint8Array(readFileSync(path))
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": contentDispositionAttachment(meta.downloadAs),
      "Cache-Control": "private, no-store",
    },
  })
}