import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { InfoHint } from "@/components/info-hint"
import { Card, CardHeader } from "@/components/ui/card"

/**
 * KPI compacto en tres columnas: icono, información y ayuda. La columna de
 * información se centra verticalmente; el detalle vive en el icono de ayuda
 * para que todas las cards conserven la misma altura.
 */
export function KpiCard({
  icon: Icon,
  value,
  valueNote,
  title,
  hint,
}: {
  icon?: LucideIcon
  value: ReactNode
  /** Dato secundario sobre el valor, alineado a su derecha (p. ej. el %). */
  valueNote?: ReactNode
  title: string
  hint: string
}) {
  return (
    <Card size="sm" className="justify-center">
      <CardHeader>
        <div className="grid min-h-20 grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2">
          <span className="flex size-4 shrink-0 items-center justify-center">
            {Icon ? (
              <Icon className="size-4 text-muted-foreground" />
            ) : null}
          </span>

          <div className="flex flex-col items-center justify-center gap-0.5 self-center text-center">
            <span className="flex flex-col items-stretch">
              {valueNote ? (
                <span className="self-end text-xs font-medium text-muted-foreground tabular-nums">
                  {valueNote}
                </span>
              ) : null}
              <span className="text-lg leading-tight font-semibold tabular-nums sm:text-3xl">
                {value}
              </span>
            </span>
            <span className="text-sm font-medium text-muted-foreground">
              {title}
            </span>
          </div>

          <InfoHint text={hint} />
        </div>
      </CardHeader>
    </Card>
  )
}
