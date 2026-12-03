import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { LeakageReport } from "@/lib/leakage"

export function LeakageReportView({ report }: { report: LeakageReport }) {
  const summary = report.summary

  if (!summary) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        No pudimos cargar las señales de fuga.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Patrones para revisar: cancelaciones, cuentas sin pago y totales que no
        coinciden con sus conceptos. Las propinas se cobran aparte y no cuentan
        como pago de la cuenta.
      </p>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Metric label="Cancelaciones" value={String(summary.cancellations)} />
        <Metric
          label="Cuentas sin pago completo"
          value={String(summary.ordersWithoutPayment)}
          detail={`$${summary.missingAmount.toFixed(2)} sin cobrar`}
          tone={summary.ordersWithoutPayment > 0 ? "bad" : "good"}
        />
        <Metric
          label="Totales que no cuadran"
          value={String(summary.discounts)}
          detail={`$${summary.discountAmount.toFixed(2)} de diferencia`}
          tone={summary.discounts > 0 ? "warn" : "good"}
        />
        <Metric
          label="Personas a revisar"
          value={String(summary.usersFlagged)}
          tone={summary.usersFlagged > 0 ? "bad" : "good"}
        />
      </div>

      <Section
        title="Personas con señales"
        description="Puntaje = cancelaciones ×2 + reembolsos ×3 + cuentas sin pago ×3."
        empty="Nadie supera el umbral en el periodo."
      >
        {report.users.length > 0 ? (
          <Table
            badgeLast
            head={[
              "Persona",
              "Cancelaciones",
              "Reembolsos",
              "Sin pago",
              "Ventas",
              "Riesgo",
            ]}
            rows={report.users.map((row) => [
              row.name ?? row.username ?? row.email ?? row.userId,
              String(row.cancellations),
              String(row.refunds),
              String(row.ordersWithoutPayment),
              `$${row.sales.toFixed(2)}`,
              String(row.riskScore),
            ])}
          />
        ) : null}
      </Section>

      <Section
        title="Cuentas cerradas sin el pago completo"
        description="La suma de pagos confirmados de la cuenta, sin propinas, no coincide con el total."
        empty="Todas las cuentas cerradas están pagadas."
      >
        {report.ordersWithoutPayment.length > 0 ? (
          <Table
            head={[
              "Ticket",
              "Mesa",
              "Total",
              "Pagado cuenta",
              "Falta",
              "Fecha",
            ]}
            rows={report.ordersWithoutPayment.map((row) => [
              row.ticketNumber ? `#${row.ticketNumber}` : "—",
              row.tableNumber ?? "—",
              `$${row.total.toFixed(2)}`,
              `$${row.paid.toFixed(2)}`,
              `$${row.missing.toFixed(2)}`,
              new Date(row.createdAt).toLocaleDateString("es-MX"),
            ])}
          />
        ) : null}
      </Section>

      <Section
        title="Totales que no cuadran"
        description="El total es menor que la suma de conceptos: descuento o ajuste no registrado."
        empty="No hay diferencias entre el total y los conceptos."
      >
        {report.discounts.length > 0 ? (
          <Table
            head={["Ticket", "Esperado", "Total", "Diferencia", "Fecha"]}
            rows={report.discounts.map((row) => [
              row.ticketNumber ? `#${row.ticketNumber}` : "—",
              `$${row.expected.toFixed(2)}`,
              `$${row.total.toFixed(2)}`,
              `$${row.difference.toFixed(2)}`,
              new Date(row.createdAt).toLocaleDateString("es-MX"),
            ])}
          />
        ) : null}
      </Section>
    </div>
  )
}

function Metric({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string
  value: string
  detail?: string
  tone?: "neutral" | "good" | "warn" | "bad"
}) {
  const color =
    tone === "bad"
      ? "text-destructive"
      : tone === "good"
        ? "text-emerald-600 dark:text-emerald-400"
        : tone === "warn"
          ? "text-amber-600 dark:text-amber-400"
          : ""

  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className={`text-2xl tabular-nums ${color}`}>
          {value}
        </CardTitle>
        {detail ? (
          <p className="text-xs text-muted-foreground">{detail}</p>
        ) : null}
      </CardHeader>
    </Card>
  )
}

function Section({
  title,
  description,
  empty,
  children,
}: {
  title: string
  description: string
  empty: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children ?? (
        <div className="rounded-lg border p-4 text-sm text-muted-foreground">
          {empty}
        </div>
      )}
    </div>
  )
}

function Table({
  head,
  rows,
  badgeLast = false,
}: {
  head: string[]
  rows: string[][]
  badgeLast?: boolean
}) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {head.map((cell) => (
              <th key={cell} className="px-4 py-2 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-t">
              {row.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className={`px-4 py-2 ${cellIndex === 0 ? "font-medium" : "tabular-nums"}`}
                >
                  {badgeLast && cellIndex === row.length - 1 ? (
                    <Badge variant="outline">{cell}</Badge>
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
