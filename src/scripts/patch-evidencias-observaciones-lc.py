#!/usr/bin/env python3
"""Enriquece columna Observaciones en consolidados parte1/parte2 (preguntas LC + negritas)."""

from __future__ import annotations

import json
import re
import shutil
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

REPO = Path(__file__).resolve().parents[2]
FINALES = REPO / "docs" / "auditorias-finales"
OUT_JSON = FINALES / "_criterios-anadidos-observaciones.json"

DOCS = [
    "1. Evidencias solicitudes web inapi parte1 - Consolidado 25-11-26 (1).docx",
    "2. Evidencias solicitudes web inapi parte2.docx",
]

COMPLIANCE_RE = re.compile(
    r"^(Medianamente cumple|No cumple|Cumple con observaciones|Cumple)\s*"
    r"(\(corrección\s+\d+\s+de\s+\d+\))?\s*\.?",
    re.IGNORECASE | re.DOTALL,
)


def load_ordinal_map() -> dict[str, dict[str, str]]:
    cmd = [
        "bun",
        "-e",
        "import { ordinalCriterionMapJson } from './src/lib/observaciones-checklist-word.ts';"
        "console.log(JSON.stringify(ordinalCriterionMapJson()));",
    ]
    out = subprocess.check_output(cmd, cwd=REPO, text=True)
    return json.loads(out)


def para_text(p: ET.Element) -> str:
    return "".join(t.text or "" for t in p.findall(".//" + W + "t"))


def cell_text(tc: ET.Element) -> str:
    lines = [para_text(p) for p in tc.findall(W + "p")]
    return "\n".join(line for line in lines if line.strip() or line == "")


def criterion_for(map_: dict, hito: int, criterio: int) -> tuple[str | None, str]:
    entry = map_.get(f"{hito}-{criterio}")
    if not entry:
        return None, ""
    return entry["lcId"], entry["criterion"]


def normalize_head(hito: int, criterio: int, compliance: str, correction: str | None) -> str:
    label = (compliance or "—").strip().rstrip(".")
    if correction and "corrección" not in label.lower():
        label = f"{label} {correction}".strip()
    return f"Checklist Hito {hito} - Criterio {criterio} — {label}."


def already_has_question(body: str, question: str) -> bool:
    if not body.strip() or not question:
        return False
    q = re.sub(r"\s+", " ", question)[:48].lower()
    b = re.sub(r"\s+", " ", body).lower()
    if b.startswith("¿") and q[:32] in b:
        return True
    return q[:40] in b


def split_segments(text: str) -> list[str]:
    t = (text or "").strip()
    if not t:
        return []
    pat = re.compile(r"(?:^|\n)\s*(?:Checklist\s+)?Hito\s+\d+\s*-\s*Criterio\s+\d+", re.IGNORECASE)
    indices: list[int] = []
    for m in pat.finditer(t):
        start = m.start()
        if t[start] == "\n":
            start += 1
        if start not in indices:
            indices.append(start)
    if not indices:
        return [t]
    indices.sort()
    parts = []
    for i, start in enumerate(indices):
        end = indices[i + 1] if i + 1 < len(indices) else len(t)
        parts.append(t[start:end].strip())
    return [p for p in parts if p]


def parse_segment(seg: str, map_: dict) -> dict | None:
    m = re.match(
        r"^(?:Checklist\s+)?Hito\s+(\d+)\s*-\s*Criterio\s+(\d+)\s*[:—]\s*(.*)$",
        seg,
        re.DOTALL | re.IGNORECASE,
    )
    if not m:
        return None
    hito, criterio = int(m.group(1)), int(m.group(2))
    rest = (m.group(3) or "").strip()
    lines = rest.split("\n")
    first = lines[0].strip() if lines else ""
    compliance, correction = "", None
    comp = COMPLIANCE_RE.match(first)
    if comp:
        compliance = comp.group(1) or ""
        correction = comp.group(2)
        rest = (first[comp.end() :].strip() + "\n" + "\n".join(lines[1:])).strip()
    else:
        inline = re.match(
            r"^(Medianamente cumple|No cumple|Cumple con observaciones|Cumple)\s*"
            r"(\(corrección\s+\d+\s+de\s+\d+\))?\s*\.?\s*(.*)$",
            first,
            re.IGNORECASE | re.DOTALL,
        )
        if inline:
            compliance = inline.group(1) or ""
            correction = inline.group(2)
            tail_first = inline.group(4) or ""
            rest = (tail_first + "\n" + "\n".join(lines[1:])).strip()

    lc_id, question = criterion_for(map_, hito, criterio)
    head = normalize_head(hito, criterio, compliance, correction)
    question_inserted = False
    tail = rest
    if question and not already_has_question(rest, question):
        question_inserted = True
        tail = f"{question}\n\n{rest}" if rest else question

    return {
        "hito": hito,
        "criterio": criterio,
        "lc_id": lc_id,
        "head": head,
        "tail": tail,
        "question": question,
        "question_inserted": question_inserted,
    }


def enrich_text(text: str, map_: dict) -> tuple[list[dict], list[dict]]:
    if not re.search(r"Hito\s+\d+\s*-\s*Criterio", text, re.I):
        return [], []
    blocks: list[dict] = []
    added: list[dict] = []
    for seg in split_segments(text):
        b = parse_segment(seg, map_)
        if not b:
            continue
        blocks.append(b)
        if b["question_inserted"] and b["question"]:
            added.append(
                {
                    "hito": b["hito"],
                    "criterio": b["criterio"],
                    "lc_id": b["lc_id"],
                    "question": b["question"],
                }
            )
    return blocks, added


def make_paragraph(text: str, bold: bool = False) -> ET.Element:
    p = ET.Element(W + "p")
    r = ET.SubElement(p, W + "r")
    if bold:
        rpr = ET.SubElement(r, W + "rPr")
        ET.SubElement(rpr, W + "b")
    t = ET.SubElement(r, W + "t")
    if text.startswith(" ") or text.endswith(" "):
        t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    t.text = text if text else " "
    return p


def set_cell_obs(tc: ET.Element, blocks: list[dict]) -> None:
    for p in list(tc.findall(W + "p")):
        tc.remove(p)
    if not blocks:
        tc.append(make_paragraph(" "))
        return
    for b in blocks:
        tc.append(make_paragraph(b["head"], bold=True))
        if b["tail"]:
            for line in b["tail"].split("\n"):
                tc.append(make_paragraph(line, bold=False))
        tc.append(make_paragraph("", bold=False))


def count_media(docx: Path) -> int:
    with zipfile.ZipFile(docx) as z:
        return sum(1 for n in z.namelist() if n.startswith("word/media/"))


def patch_doc(path: Path, map_: dict, doc_label: str, report: list) -> None:
    bak = path.with_suffix(path.suffix + ".bak")
    if not bak.exists():
        shutil.copy2(path, bak)

    with zipfile.ZipFile(path, "r") as zin:
        xml = zin.read("word/document.xml")
        other = {n: zin.read(n) for n in zin.namelist() if n != "word/document.xml"}

    root = ET.fromstring(xml)
    row_global = 0
    for tbl in root.iter(W + "tbl"):
        rows = tbl.findall(W + "tr")
        if len(rows) < 2:
            continue
        hdr_cells = rows[0].findall(W + "tc")
        hdr = [cell_text(tc) for tc in hdr_cells]
        obs_idx = next((i for i, h in enumerate(hdr) if "Observaciones" in h), None)
        if obs_idx is None:
            continue

        for ri, tr in enumerate(rows[1:], start=1):
            cells = tr.findall(W + "tc")
            if obs_idx >= len(cells):
                continue
            tc = cells[obs_idx]
            raw = cell_text(tc).strip()
            if "Hito" not in raw or "Criterio" not in raw:
                continue
            blocks, added = enrich_text(raw, map_)
            if not blocks:
                continue
            set_cell_obs(tc, blocks)
            row_global += 1
            num_cell = cell_text(cells[0]).strip() if cells else str(ri)
            for a in added:
                report.append(
                    {
                        "documento": doc_label,
                        "fila": num_cell or str(ri),
                        "fila_tabla": ri,
                        "hito": a["hito"],
                        "criterio": a["criterio"],
                        "lc_id": a["lc_id"],
                        "pregunta_anadida": a["question"],
                    }
                )

    new_xml = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        zout.writestr("word/document.xml", new_xml)
        for name, data in other.items():
            zout.writestr(name, data)


def main() -> None:
    map_ = load_ordinal_map()
    report: list[dict] = []
    for fname in DOCS:
        path = FINALES / fname
        if not path.exists():
            raise SystemExit(f"Falta {path}")
        media_before = count_media(path)
        patch_doc(path, map_, fname, report)
        media_after = count_media(path)
        if media_before != media_after:
            raise SystemExit(f"Conteo imágenes cambió en {fname}: {media_before} -> {media_after}")

    OUT_JSON.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print({"patched_docs": len(DOCS), "criterios_anadidos": len(report), "out": str(OUT_JSON)})


if __name__ == "__main__":
    main()