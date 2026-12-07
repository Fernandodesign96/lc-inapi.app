"use client"

import Link from "next/link"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatFechaEvaluacion } from "@/components/resultado-claude-pilot-sections"
import { Button } from "@/components/ui/button"
import { CeldaEstadoLcAceptacion } from "@/lib/lc-aceptacion-visual"
import {
  MEI_COMPLETO_EXPORT_HREF,
  metaMeiCompletoExcelReady,
} from "@/lib/mei-calidad-web/export-href"
import {
  META_MEI_TABLE_ROWS,
  metaMeiResultadoHref,
} from "@/lib/mei-meta-mei-launch"
import { META_MEI_EXTRA_AUDITS } from "@/lib/claude-audits-launch"
import { ETIQUETA_ESTADO_ACEPTACION } from "@/lib/resultado-mock-copy"
import { cn } from "@/lib/utils"

const AVISOS_AUDIT = META_MEI_EXTRA_AUDITS.find(
  (r) => r.url === "inapi://avisos-sistemas-tramites",
)

function labelTipoPagina(tipo: "sitioweb" | "tramites"): string {
  return tipo === "tramites" ? "Trámites" : "Sitio web"
}

export function AuditarClaudePilotSection() {
  const excelCompletoListo = metaMeiCompletoExcelReady()

  return (
    <Card className="border-border bg-card">
      <CardHeader>
        <CardTitle className="text-base">
          Auditoría 11 URLs INAPI - META MEI
        </CardTitle>
        <CardDescription>
          Cada fila muestra la última auditoría con checklist PTD-LC v3.0
          (contenido visible en pantalla). Órdenes en reauditoría 1-URL aparecen
          como «En proceso». El Excel de las 11 URLs aparece aquí cuando todas
          estén listas; entretanto, cada resultado descarga el Excel de esa URL.
        </CardDescription>
        {excelCompletoListo ? (
          <div className="pt-1">
            <Button type="button" variant="secondary" size="sm" asChild>
              <a href={MEI_COMPLETO_EXPORT_HREF} download>
                Descargar Excel MEI (11 URLs)
              </a>
            </Button>
          </div>
        ) : null}
      </CardHeader>
      <CardContent className="pt-0">
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="meta-mei-11">
            <AccordionTrigger className="text-start text-sm sm:text-base">
              11 URLs - META MEI
            </AccordionTrigger>
            <AccordionContent>
              <div className="overflow-x-auto px-1 pb-2">
                <Table className="min-w-[56rem]">
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <TableHead className="w-10">#</TableHead>
                      <TableHead>Página</TableHead>
                      <TableHead>Rol META MEI</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>% LC</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Última evaluación</TableHead>
                      <TableHead>Encargado</TableHead>
                      <TableHead>MVP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {META_MEI_TABLE_ROWS.map((row) => {
                      const href = metaMeiResultadoHref(row)
                      const resumen = row.resumenMvp
                      return (
                        <TableRow
                          key={`meta-mei-${row.orden}`}
                          className={cn(
                            href &&
                              "cursor-pointer hover:bg-muted/40 focus-within:bg-muted/40",
                          )}
                        >
                          <TableCell className="font-mono text-xs tabular-nums">
                            {href ? (
                              <Link
                                href={href}
                                className="font-semibold text-primary underline-offset-4 hover:underline"
                              >
                                {row.orden}
                              </Link>
                            ) : (
                              row.orden
                            )}
                          </TableCell>
                          <TableCell className="max-w-[14rem]">
                            {href ? (
                              <Link
                                href={href}
                                className="text-sm font-medium leading-snug text-primary underline-offset-4 hover:underline"
                              >
                                {row.label}
                              </Link>
                            ) : (
                              <span className="text-sm font-medium leading-snug">
                                {row.label}
                              </span>
                            )}
                            <p className="mt-0.5 break-all text-xs text-muted-foreground">
                              {row.url}
                            </p>
                          </TableCell>
                          <TableCell className="max-w-[12rem] text-xs text-muted-foreground">
                            {row.rolMetaMei}
                          </TableCell>
                          <TableCell className="text-sm">
                            {labelTipoPagina(row.tipoPagina)}
                          </TableCell>
                          <TableCell className="tabular-nums text-sm">
                            {resumen
                              ? `${resumen.porcentajeLc.toFixed(1).replace(".", ",")} %`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            {resumen ? (
                              <CeldaEstadoLcAceptacion
                                bucket={resumen.estadoAceptacion}
                                etiqueta={
                                  ETIQUETA_ESTADO_ACEPTACION[
                                    resumen.estadoAceptacion
                                  ]
                                }
                              />
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                —
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-sm">
                            {resumen
                              ? formatFechaEvaluacion(
                                  resumen.fechaEvaluacionIso,
                                )
                              : "—"}
                          </TableCell>
                          <TableCell className="max-w-[10rem] text-sm">
                            {resumen?.evaluadorUid ?? "—"}
                          </TableCell>
                          <TableCell>
                            {href ? (
                              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                Disponible
                              </span>
                            ) : row.enProceso ? (
                              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                                En proceso
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                Pendiente
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <div className="mt-6 rounded-md border border-border p-4">
          <h3 className="text-sm font-semibold text-foreground">
            Evidencias de correcciones — Words consolidados
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Formularios con capturas Antes/Después y columna Observaciones
            (hito, criterio y cumplimiento en negrita; pregunta del checklist LC
            en texto plano). Trámites URL 10–11 cerrados; parte 1 y 2 cubren el
            sitio informativo www.inapi.cl.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" asChild>
              <a href="/api/auditorias-finales/docx/www-parte1" download>
                Descargar — www.inapi.cl parte 1
              </a>
            </Button>
            <Button type="button" size="sm" asChild>
              <a href="/api/auditorias-finales/docx/www-parte2" download>
                Descargar — www.inapi.cl parte 2
              </a>
            </Button>
            <Button type="button" size="sm" variant="secondary" asChild>
              <a href="/api/auditorias-finales/docx/tramites-siac" download>
                Descargar — tramites SIAC
              </a>
            </Button>
            <Button type="button" size="sm" variant="secondary" asChild>
              <a href="/api/auditorias-finales/docx/tramites-portal" download>
                Descargar — tramites portal
              </a>
            </Button>
          </div>
        </div>

        {AVISOS_AUDIT ? (
          <div className="mt-6 rounded-md border border-border p-4">
            <h3 className="text-sm font-semibold text-foreground">
              {AVISOS_AUDIT.label}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Corpus de 130 avisos (Avisos Sistemas.xlsx): solo texto visible,
              no HTML. Checklist PTD-LC v3.0 —{" "}
              {AVISOS_AUDIT.resumenMvp.porcentajeLc} % ·{" "}
              {
                ETIQUETA_ESTADO_ACEPTACION[
                  AVISOS_AUDIT.resumenMvp.estadoAceptacion
                ]
              }
              .
            </p>
            <div className="mt-3">
              <Button type="button" size="sm" asChild>
                <Link
                  href={`/auditar/resultado?claudeAudit=${encodeURIComponent(AVISOS_AUDIT.id)}&url=${encodeURIComponent(AVISOS_AUDIT.url)}`}
                >
                  Ver resultado y descargas
                </Link>
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
