"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  NotebookTextIcon,
  PowerIcon,
  QrCodeIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"

import {
  activateMenu,
  deactivateMenu,
  deleteMenu,
  duplicateMenu,
} from "@/app/(app)/menus/actions"
import { setMenuPublication } from "@/lib/digital-menu-actions"
import { MenuDialog } from "@/components/menus/menu-dialog"
import { MenusTable } from "@/components/menus/menus-table"
import { UnassignedItemsSheet } from "@/components/menus/unassigned-items-sheet"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useActionForm } from "@/hooks/use-action-form"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import type { ArticleListItem } from "@/lib/catalog"
import type { Menu } from "@/lib/menus"
import type { MenuRowActions } from "@/components/menus/menus-columns"

const MENUS_TABS = ["menus", "digital"] as const
type MenusTab = (typeof MENUS_TABS)[number]

type ConfirmAction = {
  kind: "deactivate" | "delete"
  menu: Menu
}

export function MenusClient({
  menus,
  items,
  canManage,
  digital,
  initialTab,
}: {
  menus: Menu[]
  items: ArticleListItem[]
  canManage: boolean
  /** Contenido de la pestaña Digital; se omite si el usuario no es ADMIN. */
  digital?: ReactNode
  initialTab?: MenusTab
}) {
  const router = useRouter()
  const rowForm = useActionForm(() => router.refresh())

  const visibleTabs = useMemo<readonly MenusTab[]>(
    () => (digital ? MENUS_TABS : ["menus"]),
    [digital]
  )
  const [tab, setTab] = usePersistentTab(
    "menus-tab",
    visibleTabs,
    "menus"
  )
  const [now, setNow] = useState<Date | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Menu | null>(null)
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null)
  const [unassignedOpen, setUnassignedOpen] = useState(false)
  const [pendingMenuId, setPendingMenuId] = useState<string | null>(null)
  const [digitalMenuId, setDigitalMenuId] = useState(
    () => menus.find((menu) => menu.isPublic)?.id ?? ""
  )

  useEffect(() => {
    if (initialTab) setTab(initialTab)
  }, [initialTab, setTab])

  useEffect(() => {
    const tick = () => setNow(new Date())
    tick()

    const interval = window.setInterval(tick, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  const imageById = useMemo(
    () =>
      new Map(
        items.map((item) => [
          item.id,
          { url: item.imageUrl, assets: item.imageVariants },
        ])
      ),
    [items]
  )

  const unassignedItems = useMemo(() => {
    const assigned = new Set(
      menus
        .filter((menu) => menu.isActive)
        .flatMap((menu) => menu.items.map((entry) => entry.itemId))
    )

    return items.filter(
      (item) => item.isActive && !item.isArchived && !assigned.has(item.id)
    )
  }, [menus, items])

  function openNew() {
    if (!canManage) return
    setEditing(null)
    setDialogOpen(true)
  }

  function openEdit(menu: Menu) {
    if (!canManage) return
    setEditing(menu)
    setDialogOpen(true)
  }

  function runFor(
    menu: Menu,
    action: () => Promise<{ ok: boolean; message?: string }>
  ) {
    setPendingMenuId(menu.id)

    return rowForm.run(action).finally(() => {
      setPendingMenuId(null)
    })
  }

  function handleActivate(menu: Menu) {
    void runFor(menu, () =>
      activateMenu(menu.id).then((result) => {
        if (result.ok) toast.success("Menú activado")
        return result
      })
    )
  }

  function handleDuplicate(menu: Menu) {
    void runFor(menu, () =>
      duplicateMenu(menu.id).then((result) => {
        if (result.ok) {
          toast.success("Menú duplicado como borrador inactivo")
          setTab("menus")
        }
        return result
      })
    )
  }

  function handleSelectDigital(menu: Menu) {
    const previous = digitalMenuId
    setDigitalMenuId(menu.id)

    void runFor(menu, () =>
      setMenuPublication(menu.id, true).then((result) => {
        if (result.ok) {
          toast.success(`“${menu.name}” será la carta digital`)
        } else {
          setDigitalMenuId(previous)
        }
        return result
      })
    )
  }

  function handleDeactivate(menu: Menu) {
    setConfirm({ kind: "deactivate", menu })
  }

  function handleDelete(menu: Menu) {
    setConfirm({ kind: "delete", menu })
  }

  function confirmAction() {
    const pending = confirm
    if (!pending) return

    setConfirm(null)

    void runFor(pending.menu, () =>
      (pending.kind === "delete"
        ? deleteMenu(pending.menu.id)
        : deactivateMenu(pending.menu.id)
      ).then((result) => {
        if (result.ok) {
          toast.success(
            pending.kind === "delete"
              ? "Menú eliminado"
              : "Menú desactivado"
          )
        }
        return result
      })
    )
  }

  const actions: MenuRowActions = {
    onEdit: openEdit,
    onDuplicate: handleDuplicate,
    onActivate: handleActivate,
    onDeactivate: handleDeactivate,
    onDelete: handleDelete,
    onSelectDigital: handleSelectDigital,
    canManage,
    isPending: (menu) => rowForm.pending && pendingMenuId === menu.id,
  }

  const selectedDigitalId = menus.some(
    (menu) => menu.id === digitalMenuId
  )
    ? digitalMenuId
    : ""
  const digitalSelector = canManage ? (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">Carta digital</span>
      <select
        value={selectedDigitalId}
        onChange={(event) => {
          const next = menus.find((menu) => menu.id === event.target.value)
          if (next && next.id !== digitalMenuId) handleSelectDigital(next)
        }}
        disabled={rowForm.pending}
        aria-label="Menú de la carta digital"
        className="h-8 rounded-md border border-input bg-background px-2 text-sm"
      >
        <option value="" disabled>
          Elige un menú
        </option>
        {menus.map((menu) => (
          <option key={menu.id} value={menu.id}>
            {menu.name}
            {menu.isActive ? "" : " (inactivo)"}
          </option>
        ))}
      </select>
    </label>
  ) : null

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <TabsList>
          <TabsTrigger type="button" value="menus">
            <NotebookTextIcon className="size-4" />
            Menús
          </TabsTrigger>
          {digital ? (
            <TabsTrigger type="button" value="digital">
              <QrCodeIcon className="size-4" />
              Digital
            </TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="menus" keepMounted>
          <div className="flex flex-col gap-4">
            {rowForm.error ? (
              <p role="alert" className="text-sm text-destructive">
                {rowForm.error}
              </p>
            ) : null}

            <MenusTable
              menus={menus}
              imageById={imageById}
              actions={actions}
              canManage={canManage}
              now={now}
              onCreate={openNew}
              onOpenUnassigned={() => setUnassignedOpen(true)}
              unassignedCount={unassignedItems.length}
              digitalSelector={digitalSelector}
            />
          </div>
        </TabsContent>

        {digital ? (
          <TabsContent value="digital" keepMounted>
            {digital}
          </TabsContent>
        ) : null}
      </Tabs>

      {dialogOpen && canManage ? (
        <MenuDialog
          menu={editing}
          items={items}
          onClose={() => setDialogOpen(false)}
        />
      ) : null}

      <UnassignedItemsSheet
        open={unassignedOpen}
        onOpenChange={setUnassignedOpen}
        items={unassignedItems}
      />

      <AlertDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia
              className={
                confirm?.kind === "delete" ? "text-destructive" : undefined
              }
            >
              {confirm?.kind === "delete" ? (
                <Trash2Icon />
              ) : (
                <PowerIcon />
              )}
            </AlertDialogMedia>
            <AlertDialogTitle>
              {confirm?.kind === "delete"
                ? "Eliminar menú"
                : "Desactivar menú"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "delete" ? (
                <>
                  Se eliminará «{confirm.menu.name}» y sus asignaciones de
                  artículos. Los artículos seguirán disponibles en el catálogo.
                  Esta acción no se puede deshacer.
                </>
              ) : (
                <>
                  El menú «{confirm?.menu.name ?? ""}» dejará de aparecer como
                  filtro en el punto de venta. Los artículos seguirán
                  disponibles en «Todos los menús».
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm?.kind === "delete" ? "destructive" : "default"}
              onClick={confirmAction}
              disabled={rowForm.pending}
            >
              {confirm?.kind === "delete" ? "Eliminar" : "Desactivar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
