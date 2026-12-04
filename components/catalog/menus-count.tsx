import { NotebookTextIcon } from "lucide-react"

import { Badge, badgeVariants } from "@/components/ui/badge"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { cn } from "cn"

export interface MenuUsage {
  id: string
  name: string
  isActive: boolean
}

/**
 * Número de menús donde se usa un artículo, una receta o un combo. Al pasar el
 * cursor muestra los nombres y marca los que están inactivos.
 */
export function MenusCountBadge({ menus }: { menus: MenuUsage[] }) {
  const count = menus.length

  return (
    <HoverCard>
      <HoverCardTrigger
        render={<button type="button" />}
        className={cn(
          badgeVariants({ variant: "outline", size: "sm" }),
          "cursor-default tabular-nums"
        )}
        aria-label={`${count} ${count === 1 ? "menú" : "menús"}. Ver detalle`}
      >
        <NotebookTextIcon data-icon="inline-start" />
        {count}
      </HoverCardTrigger>
      <HoverCardContent align="end" size="sm" className="w-64">
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">
          {count === 1 ? "Menú" : "Menús"}
        </p>
        {count === 0 ? (
          <p className="px-2 py-1 text-muted-foreground">
            No está en ningún menú.
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {menus.map((menu) => (
              <div
                key={menu.id}
                className="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-xs"
              >
                <span className="min-w-0 truncate" title={menu.name}>
                  {menu.name}
                </span>
                {menu.isActive ? null : (
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    Inactivo
                  </Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </HoverCardContent>
    </HoverCard>
  )
}
