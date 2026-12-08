"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CameraIcon, FileTextIcon, Loader2Icon, UploadIcon } from "lucide-react"
import { toast } from "sonner"

import {
  approveFinanceReceipt,
  createFinanceReceipt,
  extractFinanceReceipt,
  presignFinanceReceipt,
} from "@/app/(app)/finance/actions"
import { createTicket } from "@/app/(app)/purchases/actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceReceipt,
  FinanceReceiptExtraction,
  FinanceReceiptMapping,
} from "@/lib/finance"
import type { Supplier } from "@/lib/purchases"

type Phase = "pick" | "uploading" | "reading" | "review" | "saving"

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function FinanceReceiptDialog({
  open,
  onOpenChange,
  categories,
  accounts,
  suppliers,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  suppliers: Supplier[]
}) {
  const router = useRouter()
  const [phase, setPhase] = React.useState<Phase>("pick")
  const [file, setFile] = React.useState<File | null>(null)
  const [inventoryPurchase, setInventoryPurchase] = React.useState(false)
  const [receipt, setReceipt] = React.useState<FinanceReceipt | null>(null)
  const [extraction, setExtraction] =
    React.useState<FinanceReceiptExtraction | null>(null)
  const [mapping, setMapping] = React.useState<FinanceReceiptMapping | null>(null)
  const cameraRef = React.useRef<HTMLInputElement>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const categoryItems = [
    { value: "none", label: "Sin categoría" },
    ...categories
      .filter((category) => category.isActive)
      .map((category) => ({ value: category.id, label: category.name })),
  ]
  const accountItems = [
    { value: "none", label: "Sin cuenta" },
    ...accounts.map((account) => ({ value: account.id, label: account.name })),
  ]
  const supplierItems = [
    { value: "none", label: "Sin proveedor" },
    ...suppliers.map((supplier) => ({
      value: supplier.id,
      label: supplier.name,
    })),
  ]

  function handleOpenChange(next: boolean) {
    if (!next) {
      setPhase("pick")
      setFile(null)
      setInventoryPurchase(false)
      setReceipt(null)
      setExtraction(null)
      setMapping(null)
      if (cameraRef.current) cameraRef.current.value = ""
      if (fileRef.current) fileRef.current.value = ""
    }

    onOpenChange(next)
  }

  async function read() {
    if (!file) {
      toast.error("Elige una foto o un PDF del ticket")
      return
    }

    setPhase("uploading")

    const presign = await presignFinanceReceipt(file.type, file.size)

    if (!presign.ok || !presign.data) {
      toast.error(presign.message ?? "No se pudo preparar el archivo")
      setPhase("pick")
      return
    }

    const upload = await fetch(presign.data.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    }).catch(() => null)

    if (!upload?.ok) {
      toast.error("No se pudo subir el archivo a R2")
      setPhase("pick")
      return
    }

    if (inventoryPurchase) {
      const ticket = await createTicket({
        documentKey: presign.data.key,
        documentMime: file.type,
      })

      if (!ticket.ok || !ticket.data) {
        toast.error(ticket.message ?? "No se pudo registrar la compra")
        setPhase("pick")
        return
      }

      toast.info("Ticket enviado a Compras para revisar el inventario")
      onOpenChange(false)
      router.push(`/purchases/${ticket.data.id}`)
      return
    }

    const created = await createFinanceReceipt({
      documentKey: presign.data.key,
      mimeType: file.type,
    })

    if (!created.ok || !created.data) {
      toast.error(created.message ?? "No se pudo registrar el ticket")
      setPhase("pick")
      return
    }

    setReceipt(created.data)
    setPhase("reading")

    const extracted = await extractFinanceReceipt(created.data.id)

    if (extracted.ok && extracted.data) {
      setReceipt(extracted.data)
      setExtraction(extracted.data.extraction ?? null)
      setMapping(extracted.data.mapping ?? null)
      toast.success("Ticket leído. Revisa los datos antes de guardar.")
    } else {
      setExtraction({})
      setMapping(null)
      toast.error(
        extracted.message ??
          "La IA no pudo leer el ticket. Completa los datos a mano."
      )
    }

    setPhase("review")
  }

  function approve(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!receipt) return

    const form = new FormData(event.currentTarget)
    setPhase("saving")

    void (async () => {
      const result = await approveFinanceReceipt(receipt.id, form)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar el gasto")
        setPhase("review")
        return
      }

      toast.success("Gasto creado desde el ticket")
      onOpenChange(false)
      router.refresh()
    })()
  }

  const busy = phase === "uploading" || phase === "reading" || phase === "saving"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0! sm:max-w-3xl"
        mobile="full"
      >
        <div className="scroll-fade-y no-scrollbar min-h-0 flex-1 overflow-y-auto p-6">
          <div className="grid gap-6">
        <DialogHeader>
          <DialogTitle>Capturar ticket de gasto</DialogTitle>
          <DialogDescription>
            La IA lee la foto o el PDF; tú revisas los datos antes de crear el
            gasto.
          </DialogDescription>
        </DialogHeader>

        {phase === "pick" || phase === "uploading" || phase === "reading" ? (
          <div className="flex flex-col gap-4">
            <input
              ref={cameraRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="hidden"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />

            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-muted">
                <FileTextIcon className="size-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-medium">
                  {file ? file.name : "Toma una foto o sube un PDF"}
                </p>
                <p className="text-sm text-muted-foreground">
                  JPG, PNG, WebP o PDF · máximo 10 MB
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={inventoryPurchase}
                  onCheckedChange={(checked) =>
                    setInventoryPurchase(Boolean(checked))
                  }
                />
                Es compra de inventario (se revisa en Compras)
              </label>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => cameraRef.current?.click()}
                >
                  <CameraIcon data-icon="inline-start" />
                  Tomar foto
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                >
                  <UploadIcon data-icon="inline-start" />
                  Subir archivo
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <form
            id="finance-receipt-form"
            onSubmit={approve}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={extraction?.total ? "success" : "secondary"}>
                {extraction?.total ? "Lectura lista" : "Captura manual"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {receipt?.mimeType === "application/pdf"
                  ? "PDF · IA"
                  : "Imagen · IA"}
              </span>
              {receipt?.documentUrl ? (
                <a
                  href={receipt.documentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto text-xs underline underline-offset-4"
                >
                  Ver ticket
                </a>
              ) : null}
            </div>

            {receipt?.documentUrl ? (
              <div className="overflow-hidden rounded-xl border bg-muted/20 p-2">
                {receipt.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={receipt.documentUrl}
                    alt="Ticket capturado"
                    className="mx-auto max-h-72 w-auto rounded-lg object-contain"
                  />
                ) : (
                  <a
                    href={receipt.documentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block px-3 py-4 text-center text-sm underline underline-offset-4"
                  >
                    Abrir PDF del ticket
                  </a>
                )}
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-date">Fecha</Label>
                <Input
                  id="receipt-date"
                  name="issueDate"
                  type="date"
                  defaultValue={extraction?.issuedAt ?? today()}
                  required
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-total">Total</Label>
                <Input
                  id="receipt-total"
                  name="total"
                  type="number"
                  min="0.01"
                  step="0.01"
                  defaultValue={extraction?.total ?? ""}
                  required
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receipt-description">Descripción</Label>
              <Input
                id="receipt-description"
                name="description"
                defaultValue={
                  extraction?.merchantName ??
                  (extraction?.folio ? `Ticket ${extraction.folio}` : "Gasto con ticket")
                }
                maxLength={300}
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-category">Categoría</Label>
                <Select
                  name="categoryId"
                  items={categoryItems}
                  defaultValue={mapping?.categoryId ?? "none"}
                >
                  <SelectTrigger id="receipt-category">
                    <SelectValue placeholder="Sin categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin categoría</SelectItem>
                    {categories
                      .filter((category) => category.isActive)
                      .map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {mapping?.categoryName ? (
                  <p className="text-[11px] text-muted-foreground">
                    Sugerido: {mapping.categoryName}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-account">Cuenta</Label>
                <Select
                  name="accountId"
                  items={accountItems}
                  defaultValue={accounts[0]?.id ?? "none"}
                >
                  <SelectTrigger id="receipt-account">
                    <SelectValue placeholder="Sin cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cuenta</SelectItem>
                    {accounts.map((account) => (
                      <SelectItem key={account.id} value={account.id}>
                        {account.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receipt-supplier">Proveedor</Label>
              <Select
                name="supplierId"
                items={supplierItems}
                defaultValue={mapping?.supplierId ?? "none"}
              >
                <SelectTrigger id="receipt-supplier">
                  <SelectValue placeholder="Sin proveedor" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin proveedor</SelectItem>
                  {suppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.id}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {mapping?.supplierName ? (
                <p className="text-[11px] text-muted-foreground">
                  Coincide con {mapping.supplierName}
                </p>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-subtotal">Subtotal</Label>
                <Input
                  id="receipt-subtotal"
                  name="subtotal"
                  type="number"
                  step="0.01"
                  defaultValue={extraction?.subtotal ?? ""}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-tax">IVA</Label>
                <Input
                  id="receipt-tax"
                  name="tax"
                  type="number"
                  step="0.01"
                  defaultValue={extraction?.tax ?? ""}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-ieps">IEPS</Label>
                <Input
                  id="receipt-ieps"
                  name="ieps"
                  type="number"
                  step="0.01"
                  defaultValue={extraction?.iepsPrinted ?? ""}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-reference">Folio</Label>
                <Input
                  id="receipt-reference"
                  name="reference"
                  defaultValue={extraction?.folio ?? ""}
                  maxLength={120}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-rfc">RFC</Label>
                <Input
                  id="receipt-rfc"
                  name="rfc"
                  defaultValue={extraction?.rfc ?? ""}
                  maxLength={20}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="receipt-cfdi">UUID CFDI</Label>
                <Input
                  id="receipt-cfdi"
                  name="cfdiUuid"
                  placeholder="Opcional"
                  maxLength={80}
                />
              </div>
            </div>

            {extraction?.lines?.length ? (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/40 text-left uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Línea</th>
                      <th className="px-3 py-2 text-right">Cant.</th>
                      <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {extraction.lines.map((line, index) => (
                      <tr key={`${line.description}-${index}`} className="border-t">
                        <td className="px-3 py-2">{line.description}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {line.quantity ?? 1}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          ${Number(line.lineTotal).toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="receipt-notes">Notas</Label>
              <Textarea
                id="receipt-notes"
                name="notes"
                rows={2}
                defaultValue={
                  extraction?.documentType
                    ? `Documento: ${extraction.documentType}`
                    : ""
                }
              />
            </div>
          </form>
        )}
          </div>
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 rounded-none">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancelar
          </Button>
          {phase === "pick" || phase === "uploading" || phase === "reading" ? (
            <Button type="button" onClick={read} disabled={busy || !file}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              {phase === "uploading"
                ? "Subiendo…"
                : phase === "reading"
                  ? "Leyendo ticket…"
                  : "Leer ticket"}
            </Button>
          ) : (
            <Button
              type="submit"
              form="finance-receipt-form"
              disabled={busy}
            >
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Crear gasto
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
