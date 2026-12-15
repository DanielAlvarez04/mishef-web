"use client"

import * as React from "react"
import {
  ChevronDownIcon,
  ChevronUpIcon,
  FileDownIcon,
  Loader2Icon,
  PrinterIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  getCashCut,
  getCashSessionDetail,
  listCashCuts,
  printCashCut,
} from "@/lib/cash-actions"
import {
  CASH_MOVEMENT_LABELS,
  type CashCut,
  type CashCutDetail,
  type CashPayment,
  type CashSessionDetail,
  type CashSessionListItem,
} from "@/lib/cash"
import { useMoney } from "@/lib/currency"
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/orders"

/**
 * Detalle de un turno histórico en Reportes → Caja.
 *
 * Carga los pagos, movimientos, resumen por usuario y cortes parciales del
 * turno. Los cortes se pueden expandir para ver la foto del momento y se
 * pueden descargar en PDF o reimprimir en la terminal Point.
 */
export function CashSessionDetailDialog({
  session,
  onOpenChange,
}: {
  session: CashSessionListItem | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={session !== null} onOpenChange={onOpenChange}>
      {session ? (
        <CashSessionDetailContent key={session.id} session={session} />
      ) : null}
    </Dialog>
  )
}

function CashSessionDetailContent({
  session,
}: {
  session: CashSessionListItem
}) {
  const money = useMoney()
  const [detail, setDetail] = React.useState<CashSessionDetail | null>(null)
  const [cuts, setCuts] = React.useState<CashCut[]>([])
  const [error, setError] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [revision, setRevision] = React.useState(0)
  const [expandedCut, setExpandedCut] = React.useState<CashCutDetail | null>(
    null
  )
  const [cutLoadingId, setCutLoadingId] = React.useState<string | null>(null)
  const [printingId, setPrintingId] = React.useState<string | null>(null)

  React.useEffect(() => {
    let cancelled = false

    void Promise.all([
      getCashSessionDetail(session.id),
      listCashCuts(session.id),
    ])
      .then(([detailResult, cutsResult]) => {
        if (cancelled) return

        if (!detailResult.ok || !detailResult.data) {
          setError(detailResult.message ?? "No se pudo cargar el turno.")
          setLoading(false)
          return
        }

        setDetail(detailResult.data)
        setCuts(cutsResult.ok && cutsResult.data ? cutsResult.data : [])
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setError("No se pudo cargar el turno.")
        setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [session.id, revision])

  function retry() {
    setDetail(null)
    setCuts([])
    setError(null)
    setExpandedCut(null)
    setLoading(true)
    setRevision((value) => value + 1)
  }

  async function toggleCut(cutId: string) {
    if (expandedCut?.id === cutId) {
      setExpandedCut(null)
      return
    }

    setCutLoadingId(cutId)

    try {
      const result = await getCashCut(cutId)

      if (result.ok && result.data) {
        setExpandedCut(result.data)
      } else {
        toast.error(result.message ?? "No se pudo cargar el corte")
      }
    } finally {
      setCutLoadingId(null)
    }
  }

  async function reprintCut(cutId: string) {
    setPrintingId(cutId)

    try {
      const printed = await printCashCut(cutId)

      if (printed.ok && printed.data?.printed) {
        toast.success("Corte enviado a la terminal")
        return
      }

      toast.info("No se pudo imprimir en Point", {
        description:
          printed.data?.message ??
          printed.message ??
          "Se descargó el PDF del corte.",
      })
      downloadCutPdf(cutId)
    } finally {
      setPrintingId(null)
    }
  }

  const activeSession = detail?.session ?? session
  const mode = detail?.mode ?? activeSession.cashMode ?? "SHARED"
  const perCashier = mode === "PER_CASHIER"

  return (
    <DialogContent
      mobile="full"
      className="max-h-[92dvh] overflow-y-auto sm:max-w-3xl"
    >
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            Turno de caja
            <Badge
              variant={
                activeSession.status === "OPEN" ? "secondary" : "outline"
              }
            >
              {activeSession.status === "OPEN" ? "Abierta" : "Cerrada"}
            </Badge>
            <Badge variant="outline">
              {perCashier ? "Caja por cajero" : "Caja compartida"}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {[
              activeSession.branchName ?? "General",
              activeSession.openedBy?.name
                ? `Abrió ${activeSession.openedBy.name}`
                : null,
              activeSession.closedBy?.name
                ? `Cerró ${activeSession.closedBy.name}`
                : null,
              formatDateTime(activeSession.openedAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </DialogDescription>
        </DialogHeader>

        {loading && !detail ? (
          <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2Icon className="size-4 animate-spin" />
            Cargando turno…
          </p>
        ) : error ? (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="text-destructive">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={retry}
            >
              Reintentar
            </Button>
          </div>
        ) : detail ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <SummaryMetric
                label="Ventas"
                value={money(detail.summary.sales)}
              />
              <SummaryMetric
                label="Propinas"
                value={money(detail.summary.tips)}
              />
              <SummaryMetric
                label="Cobros"
                value={String(detail.summary.count)}
              />
              <SummaryMetric
                label="Efectivo esperado"
                value={money(
                  activeSession.expectedCash ?? detail.summary.cash.expected
                )}
              />
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-3">
              <Info label="Fondo inicial" value={money(activeSession.openingFloat)} />
              <Info
                label="Efectivo esperado"
                value={money(
                  activeSession.expectedCash ?? detail.summary.cash.expected
                )}
              />
              <Info
                label="Efectivo contado"
                value={
                  activeSession.countedCash === null
                    ? "—"
                    : money(activeSession.countedCash)
                }
              />
              <Info
                label="Diferencia"
                value={
                  activeSession.difference === null
                    ? "—"
                    : `${activeSession.difference > 0 ? "+" : ""}${money(
                        activeSession.difference
                      )}`
                }
                tone={
                  activeSession.difference === null
                    ? undefined
                    : activeSession.difference === 0
                      ? "text-emerald-600 dark:text-emerald-400"
                      : activeSession.difference > 0
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-destructive"
                }
              />
              <Info
                label="Efectivo cobrado"
                value={money(detail.summary.cash.sales)}
              />
              <Info
                label="Retiros"
                value={money(detail.summary.cash.withdrawals)}
              />
              {activeSession.notes ? (
                <div className="col-span-full border-t pt-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Notas:</span>{" "}
                  {activeSession.notes}
                </div>
              ) : null}
            </dl>

            <section className="flex flex-col gap-2">
              <div>
                <h3 className="text-sm font-medium">Cobros por usuario</h3>
                <p className="text-xs text-muted-foreground">
                  {perCashier
                    ? "Turno individual: todos los cobros de esta caja pertenecen al cajero que la abrió."
                    : "Desglose de quién cobró cada pago dentro de la caja compartida."}
                </p>
              </div>
              {detail.summary.byUser.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Sin cobros registrados en el turno.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Usuario</TableHead>
                        <TableHead className="text-right">Cobros</TableHead>
                        <TableHead className="text-right">Ventas</TableHead>
                        <TableHead className="text-right">Propinas</TableHead>
                        <TableHead className="text-right">Efectivo</TableHead>
                        <TableHead className="text-right">Reembolsos</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.summary.byUser.map((row) => (
                        <TableRow key={row.userId ?? row.name}>
                          <TableCell>
                            <span className="font-medium">
                              {row.name || row.username || "Sin usuario"}
                            </span>
                            {row.username && row.name !== row.username ? (
                              <span className="text-muted-foreground">
                                {" "}
                                · {row.username}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.count}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(row.total)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(row.tips)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(row.cashTotal)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {row.refunds || "—"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                Pagos ({detail.payments.length})
              </h3>
              {detail.payments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Sin pagos registrados en el turno.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Hora</TableHead>
                        <TableHead>Cuenta</TableHead>
                        <TableHead>Método</TableHead>
                        <TableHead className="text-right">Importe</TableHead>
                        <TableHead className="text-right">Propina</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Cobró</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell className="whitespace-nowrap">
                            {formatTime(payment.createdAt)}
                          </TableCell>
                          <TableCell>
                            <span className="font-medium">
                              {orderLabel(payment.order)}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col">
                              <span>
                                {PAYMENT_METHOD_LABELS[payment.method]}
                              </span>
                              {payment.reference ? (
                                <span className="text-xs text-muted-foreground">
                                  {payment.reference}
                                </span>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(Number(payment.amount))}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {money(Number(payment.tipAmount ?? 0))}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                payment.status === "CONFIRMED"
                                  ? "secondary"
                                  : payment.status === "PENDING"
                                    ? "outline"
                                    : "destructive"
                              }
                            >
                              {PAYMENT_STATUS_LABELS[payment.status]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {payment.user?.name ??
                              payment.user?.username ??
                              "Sin usuario"}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                Movimientos de efectivo ({detail.movements.length})
              </h3>
              {detail.movements.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Sin retiros, ingresos ni gastos en el turno.
                </p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {detail.movements.map((movement) => (
                    <li
                      key={movement.id}
                      className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium">
                          {CASH_MOVEMENT_LABELS[movement.type]}
                        </p>
                        <p className="truncate text-muted-foreground">
                          {formatTime(movement.createdAt)} ·{" "}
                          {movement.user?.name ??
                            movement.user?.username ??
                            "Sin usuario"}
                          {movement.reason ? ` · ${movement.reason}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums">
                        {movement.type === "WITHDRAWAL" ||
                        movement.type === "EXPENSE"
                          ? "-"
                          : "+"}
                        {money(movement.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                Cortes parciales ({cuts.length})
              </h3>
              {cuts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Sin cortes parciales en este turno.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {cuts.map((cut) => {
                    const expanded = expandedCut?.id === cut.id

                    return (
                      <li
                        key={cut.id}
                        className="flex flex-col gap-2 rounded-lg border p-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">
                              {formatDateTime(cut.createdAt)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {cut.user?.name ??
                                cut.user?.username ??
                                "Sin usuario"}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void toggleCut(cut.id)}
                              disabled={cutLoadingId === cut.id}
                            >
                              {cutLoadingId === cut.id ? (
                                <Loader2Icon className="animate-spin" />
                              ) : expanded ? (
                                <ChevronUpIcon />
                              ) : (
                                <ChevronDownIcon />
                              )}
                              {expanded ? "Ocultar" : "Ver resumen"}
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => downloadCutPdf(cut.id)}
                            >
                              <FileDownIcon />
                              PDF
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => void reprintCut(cut.id)}
                              disabled={printingId === cut.id}
                            >
                              {printingId === cut.id ? (
                                <Loader2Icon className="animate-spin" />
                              ) : (
                                <PrinterIcon />
                              )}
                              Reimprimir
                            </Button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                          <span>
                            Contado{" "}
                            <strong className="text-foreground tabular-nums">
                              {money(cut.countedCash)}
                            </strong>
                          </span>
                          <span>
                            Esperado{" "}
                            <strong className="text-foreground tabular-nums">
                              {money(cut.expectedCash)}
                            </strong>
                          </span>
                          <span>
                            Diferencia{" "}
                            <strong
                              className={
                                cut.difference === 0
                                  ? "text-emerald-600 tabular-nums dark:text-emerald-400"
                                  : "text-destructive tabular-nums"
                              }
                            >
                              {cut.difference > 0 ? "+" : ""}
                              {money(cut.difference)}
                            </strong>
                          </span>
                          {cut.notes ? <span>· {cut.notes}</span> : null}
                        </div>

                        {expanded && expandedCut ? (
                          <CutDetailPanel cut={expandedCut} />
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : null}
    </DialogContent>
  )
}

function SummaryMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-base font-semibold tabular-nums">{value}</span>
    </div>
  )
}

function Info({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: string
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`tabular-nums ${tone ?? ""}`}>{value}</dd>
    </div>
  )
}

function CutDetailPanel({ cut }: { cut: CashCutDetail }) {
  const money = useMoney()

  return (
    <div className="flex flex-col gap-2 rounded-md border bg-muted/30 p-3 text-xs">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <SummaryMetric label="Ventas" value={money(cut.summary.sales)} />
        <SummaryMetric label="Propinas" value={money(cut.summary.tips)} />
        <SummaryMetric
          label="Efectivo esperado"
          value={money(cut.expectedCash)}
        />
        <SummaryMetric
          label="Diferencia"
          value={`${cut.difference > 0 ? "+" : ""}${money(cut.difference)}`}
        />
      </div>

      {cut.summary.byUser.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="font-medium">Cobros por usuario al momento del corte</span>
          <ul className="flex flex-col gap-1">
            {cut.summary.byUser.map((row) => (
              <li
                key={row.userId ?? row.name}
                className="flex items-start justify-between gap-2"
              >
                <span className="min-w-0 truncate">
                  {row.name || row.username || "Sin usuario"}
                </span>
                <span className="shrink-0 text-right tabular-nums text-muted-foreground">
                  {row.count} cobro(s) · {money(row.total)}
                  {row.cashTotal > 0
                    ? ` · efectivo ${money(row.cashTotal)}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {cut.movements.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="font-medium">Movimientos al momento del corte</span>
          <ul className="flex flex-col gap-1">
            {cut.movements.map((movement) => (
              <li
                key={movement.id}
                className="flex items-start justify-between gap-2"
              >
                <span className="min-w-0 truncate">
                  {CASH_MOVEMENT_LABELS[movement.type]}
                  {movement.reason ? ` · ${movement.reason}` : ""}
                </span>
                <span className="shrink-0 tabular-nums">
                  {movement.type === "WITHDRAWAL" ||
                  movement.type === "EXPENSE"
                    ? "-"
                    : "+"}
                  {money(movement.amount)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {cut.pendingReviewCount > 0 ? (
        <p className="text-amber-700 dark:text-amber-300">
          {cut.pendingReviewCount} pago(s) por conciliar no incluidos en el corte.
        </p>
      ) : null}
    </div>
  )
}

function orderLabel(order: CashPayment["order"]): string {
  if (!order) return "Cuenta"

  if (order.tableNumber) return `Mesa ${order.tableNumber}`
  if (order.isTakeaway || order.channel === "TAKEAWAY") return "Para llevar"
  if (order.channel === "DELIVERY") return "Domicilio"
  return "Cuenta"
}

function formatDateTime(value: string | null): string {
  if (!value) return "—"

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date)
}

function formatTime(value: string | null): string {
  if (!value) return "—"

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date)
}

function downloadCutPdf(cutId: string) {
  const anchor = document.createElement("a")
  anchor.href = `/api/cash-cuts/${cutId}/pdf`
  anchor.download = ""
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
