"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { toast } from "sonner"

import {
  extractTicket,
  getPurchase,
  getPurchaseIngredients,
  getPurchaseSuppliers,
} from "@/app/(app)/purchases/actions"
import { PurchaseProcessingWatcher } from "@/components/purchases/purchase-processing-watcher"
import { PurchaseReview } from "@/components/purchases/purchase-review"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import type {
  PurchaseDetail,
  PurchaseIngredient,
  Supplier,
} from "@/lib/purchases"

export function PurchaseReviewDialog({
  open,
  purchaseId,
  canManage,
  onOpenChange,
  onFinished,
  onDirtyChange,
}: {
  open: boolean
  purchaseId: string | null
  canManage: boolean
  onOpenChange: (open: boolean) => void
  onFinished: () => void
  onDirtyChange?: (dirty: boolean) => void
}) {
  const [purchase, setPurchase] = React.useState<PurchaseDetail | null>(null)
  const [suppliers, setSuppliers] = React.useState<Supplier[]>([])
  const [ingredients, setIngredients] = React.useState<PurchaseIngredient[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [refreshKey, setRefreshKey] = React.useState(0)
  const [retrying, startRetry] = React.useTransition()

  React.useEffect(() => {
    if (!purchaseId) return

    let cancelled = false

    void (async () => {
      const [purchaseResult, suppliersResult, ingredientsResult] =
        await Promise.all([
          getPurchase(purchaseId),
          getPurchaseSuppliers(),
          getPurchaseIngredients(),
        ])

      if (cancelled) return

      if (!purchaseResult.ok || !purchaseResult.data) {
        setError(purchaseResult.message ?? "No se pudo cargar la compra")
        setLoading(false)
        return
      }

      setPurchase(purchaseResult.data)
      setSuppliers(
        suppliersResult.ok
          ? (suppliersResult.data ?? []).filter(
              (supplier) => supplier.isActive
            )
          : []
      )
      setIngredients(
        ingredientsResult.ok ? (ingredientsResult.data ?? []) : []
      )
      setError(null)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [purchaseId, refreshKey])

  function finish() {
    onOpenChange(false)
    onFinished()
  }

  function refresh() {
    setRefreshKey((current) => current + 1)
  }

  function retryExtraction() {
    if (!purchaseId) return

    startRetry(async () => {
      const result = await extractTicket(purchaseId)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo leer el ticket")
        return
      }

      toast.success("Ticket leído")
      refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-7xl"
        mobile="full"
        keepMounted
      >
        <DialogTitle className="sr-only">Revisar compra</DialogTitle>
        <DialogDescription className="sr-only">
          Revisa las líneas del ticket, mapea los insumos y aprueba o rechaza la
          compra.
        </DialogDescription>

        <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex flex-col items-center gap-3 py-16 text-sm text-muted-foreground">
              <span className="size-6 animate-spin rounded-full border-2 border-muted border-t-foreground" />
              Cargando compra…
            </div>
          ) : error ? (
            <div className="rounded-xl border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
              {error}
            </div>
          ) : purchase ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <PurchaseProcessingWatcher
                  status={purchase.status}
                  onRefresh={refresh}
                />
                {purchase.status === "PROCESSING" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={retryExtraction}
                    disabled={retrying}
                  >
                    {retrying ? (
                      <Loader2Icon className="animate-spin" />
                    ) : null}
                    Reintentar lectura
                  </Button>
                ) : null}
              </div>
              <PurchaseReview
                purchase={purchase}
                suppliers={suppliers}
                ingredients={ingredients}
                canManage={canManage}
                onDone={finish}
                onRefresh={refresh}
                onDirtyChange={onDirtyChange}
              />
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
