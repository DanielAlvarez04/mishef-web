"use client"

import { useState } from "react"
import { ChevronRightIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import { useMoney } from "@/lib/currency"
import type {
  CashSessionList,
  CashSessionListItem,
  ChargesReport,
} from "@/lib/cash"

import { CashSessionDetailDialog } from "./cash-session-detail-dialog"

/** Reporte de caja: turnos y control de cobros por usuario. */
export function CashReport({
  sessions,
  charges,
}: {
  sessions: CashSessionList | null
  charges: ChargesReport | null
}) {
  const money = useMoney()
  const [selectedSession, setSelectedSession] =
    useState<CashSessionListItem | null>(null)

  return (
    <div className="flex flex-col gap-4">
      {charges?.totals ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Metric label="Ventas confirmadas" value={money(charges.totals.total)} />
          <Metric label="Propinas" value={money(charges.totals.tips)} />
          <Metric
            label="Reembolsos"
            value={`${charges.totals.refundedCount} · ${money(charges.totals.refundedAmount)}`}
          />
          <Metric
            label="Cuentas canceladas"
            value={String(charges.totals.cancelledOrders)}
          />
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Control de cobros por usuario</CardTitle>
          <CardDescription>
            Ventas, propinas, anulaciones y cancelaciones de cada persona. Los
            reembolsos altos o las cuentas canceladas se marcan para revisión.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!charges || charges.users.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay cobros en el periodo.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead className="text-right">Cobros</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Propinas</TableHead>
                  <TableHead className="text-right">Reembolsos</TableHead>
                  <TableHead className="text-right">Canceladas</TableHead>
                  <TableHead className="text-right">Alerta</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {charges.users.map((row) => {
                  const flagged =
                    row.refundRate > 3 ||
                    row.refundedCount > 0 ||
                    row.cancelledOrders > 0

                  return (
                    <TableRow key={row.userId}>
                      <TableCell>
                        <span className="font-medium">
                          {row.name}
                          {row.username ? (
                            <span className="text-muted-foreground">
                              {" "}
                              · {row.username}
                            </span>
                          ) : null}
                        </span>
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
                        {row.refundedCount > 0
                          ? `${row.refundedCount} · ${money(row.refundedAmount)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.cancelledOrders || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {flagged ? (
                          <Badge variant="destructive">Revisar</Badge>
                        ) : (
                          <Badge variant="secondary">OK</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Turnos de caja</CardTitle>
          <CardDescription>
            Apertura, cierre y diferencia entre el efectivo esperado y el
            contado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!sessions || sessions.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No hay turnos en el periodo.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Turno</TableHead>
                  <TableHead>Sucursal / responsables</TableHead>
                  <TableHead className="text-right">Ventas</TableHead>
                  <TableHead className="text-right">Propinas</TableHead>
                  <TableHead className="text-right">Esperado</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="text-right">Diferencia</TableHead>
                  <TableHead className="text-right">Estado</TableHead>
                  <TableHead className="text-right">Detalle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sessions.items.map((session) => (
                  <TableRow key={session.id}>
                    <TableCell className="whitespace-nowrap">
                      {new Date(session.openedAt).toLocaleString("es-MX", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {session.branchName ?? "General"}
                          <Badge variant="outline">
                            {session.cashMode === "PER_CASHIER"
                              ? "Por cajero"
                              : "Compartida"}
                          </Badge>
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Abrió {session.openedBy?.name ?? "—"}
                          {session.closedBy?.name
                            ? ` · cerró ${session.closedBy.name}`
                            : ""}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(session.totals.sales)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {money(session.totals.tips)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {session.expectedCash === null
                        ? "—"
                        : money(session.expectedCash)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {session.countedCash === null
                        ? "—"
                        : money(session.countedCash)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {session.difference === null ? (
                        "—"
                      ) : session.difference === 0 ? (
                        <span className="text-muted-foreground">Cuadra</span>
                      ) : (
                        <span
                          className={
                            session.difference > 0
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-destructive"
                          }
                        >
                          {session.difference > 0 ? "+" : ""}
                          {money(session.difference)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={
                          session.status === "OPEN" ? "secondary" : "outline"
                        }
                      >
                        {session.status === "OPEN" ? "Abierta" : "Cerrada"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedSession(session)}
                        aria-label={`Ver detalle del turno de ${session.branchName ?? "caja"}`}
                      >
                        Ver
                        <ChevronRightIcon />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CashSessionDetailDialog
        session={selectedSession}
        onOpenChange={(open) => {
          if (!open) setSelectedSession(null)
        }}
      />
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-1 py-3">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-lg font-semibold tabular-nums">{value}</span>
      </CardContent>
    </Card>
  )
}
