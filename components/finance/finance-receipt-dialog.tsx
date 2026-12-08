"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CameraIcon,
  FileTextIcon,
  Loader2Icon,
  ShoppingBasketIcon,
  UploadIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  approveFinanceReceipt,
  classifyFinanceReceipt,
  createFinanceReceipt,
  extractFinanceReceipt,
  presignFinanceReceipt,
} from "@/app/(app)/finance/actions"
import { createTicket } from "@/app/(app)/purchases/actions"
import { waitForPurchaseReady } from "@/lib/purchase-polling"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import { DatePicker } from "@/components/ui/date-picker"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { todayISO } from "@/lib/date"
import type {
  FinanceAccount,
  FinanceCategory,
  FinanceReceipt,
  FinanceReceiptExtraction,
  FinanceReceiptMapping,
} from "@/lib/finance"
import type { Supplier } from "@/lib/purchases"

type Phase =
  | "pick"
  | "uploading"
  | "classifying"
  | "classify"
  | "reading"
  | "review"
  | "saving"

export function FinanceReceiptDialog({
  open,
  onOpenChange,
  categories,
  accounts,
  suppliers,
  canManagePurchases,
  onPurchaseCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: FinanceCategory[]
  accounts: FinanceAccount[]
  suppliers: Supplier[]
  canManagePurchases: boolean
  onPurchaseCreated?: (purchaseId: string) => void
}) {
  const router = useRouter()
  const [phase, setPhase] = React.useState<Phase>("pick")
  const [file, setFile] = React.useState<File | null>(null)
  const [receipt, setReceipt] = React.useState<FinanceReceipt | null>(null)
  const [extraction, setExtraction] =
    React.useState<FinanceReceiptExtraction | null>(null)
  const [mapping, setMapping] = React.useState<FinanceReceiptMapping | null>(null)
  const [supplierId, setSupplierId] = React.useState("")
  const [documentKey, setDocumentKey] = React.useState<string | null>(null)
  const [documentMime, setDocumentMime] = React.useState<string>("image/jpeg")
  const [detectedKind, setDetectedKind] = React.useState<
    "purchase" | "expense"
  >("expense")
  const [detectedConfidence, setDetectedConfidence] = React.useState(0)
  const [detectedReason, setDetectedReason] = React.useState<string | null>(
    null
  )
  const cameraRef = React.useRef<HTMLInputElement>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const selectableCategories = categories.filter(
    (category) => category.isActive && category.group !== "REVENUE"
  )
  const categoryItems = [
    { value: "none", label: "Sin categoría" },
    ...selectableCategories.map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ]
  const accountItems = [
    { value: "none", label: "Sin cuenta" },
    ...accounts.map((account) => ({ value: account.id, label: account.name })),
  ]
  const supplierItems = suppliers.map((supplier) => ({
    value: supplier.id,
    label: supplier.name,
  }))
  const selectedSupplier =
    supplierItems.find((supplier) => supplier.value === supplierId) ?? null

  function handleOpenChange(next: boolean) {
    if (!next) {
      setPhase("pick")
      setFile(null)
      setReceipt(null)
      setExtraction(null)
      setMapping(null)
      setSupplierId("")
      setDocumentKey(null)
      setDocumentMime("image/jpeg")
      setDetectedKind("expense")
      setDetectedConfidence(0)
      setDetectedReason(null)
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
    setSupplierId("")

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

    setDocumentKey(presign.data.key)
    setDocumentMime(file.type || "image/jpeg")
    setPhase("classifying")

    const classification = await classifyFinanceReceipt(
      presign.data.key,
      file.type || "image/jpeg"
    )
    const kind =
      classification.ok && classification.data?.kind === "purchase"
        ? "purchase"
        : "expense"

    setDetectedKind(kind)
    setDetectedConfidence(
      classification.ok ? (classification.data?.confidence ?? 0) : 0
    )
    setDetectedReason(
      classification.ok
        ? (classification.data?.reason ?? null)
        : "No se pudo clasificar; se tratará como gasto"
    )

    if (!classification.ok) {
      toast.info("No se pudo clasificar el ticket. Elige el tipo.")
    }

    setPhase("classify")
  }

  async function processExpense(key: string, mimeType: string) {
    const created = await createFinanceReceipt({
      documentKey: key,
      mimeType,
    })

    if (!created.ok || !created.data) {
      toast.error(created.message ?? "No se pudo registrar el ticket")
      setPhase("classify")
      return
    }

    setReceipt(created.data)
    setPhase("reading")

    const extracted = await extractFinanceReceipt(created.data.id)

    if (extracted.ok && extracted.data) {
      setReceipt(extracted.data)
      setExtraction(extracted.data.extraction ?? null)
      setMapping(extracted.data.mapping ?? null)
      setSupplierId(extracted.data.mapping?.supplierId ?? "")
      toast.success("Ticket leído. Revisa los datos antes de guardar.")
    } else {
      setExtraction({})
      setMapping(null)
      setSupplierId("")
      toast.error(
        extracted.message ??
          "La IA no pudo leer el ticket. Completa los datos a mano."
      )
    }

    setPhase("review")
  }

  function continueAs(kind: "purchase" | "expense") {
    if (!documentKey) return

    if (kind === "purchase") {
      if (!canManagePurchases) {
        toast.error(
          "No tienes permisos para registrar compras. Pide a un administrador o inventario."
        )
        return
      }

      if (documentMime === "application/pdf") {
        toast.error(
          "Las compras de inventario se capturan con foto. Los PDF se registran como gasto."
        )
        return
      }

      setPhase("saving")

      void (async () => {
        const ticket = await createTicket({
          documentKey,
          documentMime,
        })

        if (!ticket.ok || !ticket.data) {
          toast.error(
            ticket.message ?? "No se pudo registrar la compra desde el ticket"
          )
          setPhase("classify")
          return
        }

        const purchaseId = ticket.data.id
        setPhase("reading")

        const ready = waitForPurchaseReady(purchaseId)

        toast.promise(ready, {
          loading: "Leyendo el ticket con IA…",
          success: "Ticket listo para revisar",
          error: (error) =>
            error instanceof Error
              ? error.message
              : "No se pudo leer el ticket",
        })

        await ready.catch(() => null)

        onOpenChange(false)

        if (onPurchaseCreated) {
          onPurchaseCreated(purchaseId)
          return
        }

        router.push(`/finance?tab=gastos&purchase=${purchaseId}`)
      })()

      return
    }

    setPhase("reading")
    void processExpense(documentKey, documentMime)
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

  const busy =
    phase === "uploading" ||
    phase === "classifying" ||
    phase === "reading" ||
    phase === "saving"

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
                La IA lee la foto o el PDF; tú revisas los datos antes de crear
                el gasto.
              </DialogDescription>
            </DialogHeader>

            {phase === "pick" ||
            phase === "uploading" ||
            phase === "classifying" ||
            phase === "reading" ? (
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
            ) : phase === "classify" ? (
              <div className="flex flex-col items-center gap-3 rounded-xl border bg-muted/10 p-6 text-center">
                <Badge
                  variant={detectedKind === "purchase" ? "default" : "secondary"}
                >
                  {detectedKind === "purchase"
                    ? "Compra de inventario"
                    : "Gasto"}
                </Badge>
                <p className="text-sm">
                  La IA detectó{" "}
                  <span className="font-medium">
                    {detectedKind === "purchase"
                      ? "una compra de inventario"
                      : "un gasto"}
                  </span>
                  {detectedConfidence > 0
                    ? ` (${Math.round(detectedConfidence * 100)}% de confianza)`
                    : ""}
                  .
                </p>
                {detectedReason ? (
                  <p className="max-w-md text-xs text-muted-foreground">
                    {detectedReason}
                  </p>
                ) : null}
                {!canManagePurchases ? (
                  <p className="text-xs text-muted-foreground">
                    No tienes permisos para registrar compras; pide a un
                    administrador o a inventario.
                  </p>
                ) : null}
                {documentMime === "application/pdf" ? (
                  <p className="text-xs text-muted-foreground">
                    Los PDF se registran como gasto. Para una compra,
                    captura una foto del ticket.
                  </p>
                ) : null}
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    type="button"
                    variant={detectedKind === "expense" ? "default" : "outline"}
                    onClick={() => continueAs("expense")}
                    disabled={busy}
                  >
                    <FileTextIcon data-icon="inline-start" />
                    Es un gasto
                  </Button>
                  {canManagePurchases && documentMime !== "application/pdf" ? (
                    <Button
                      type="button"
                      variant={
                        detectedKind === "purchase" ? "default" : "outline"
                      }
                      onClick={() => continueAs("purchase")}
                      disabled={busy}
                    >
                      <ShoppingBasketIcon data-icon="inline-start" />
                      Es una compra
                    </Button>
                  ) : null}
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
                  <Field>
                    <FieldLabel htmlFor="receipt-date" required>
                      Fecha
                    </FieldLabel>
                    <DatePicker
                      id="receipt-date"
                      name="issueDate"
                      defaultValue={extraction?.issuedAt ?? todayISO()}
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-total" required>
                      Total
                    </FieldLabel>
                    <Input
                      id="receipt-total"
                      name="total"
                      type="number"
                      min="0.01"
                      step="0.01"
                      defaultValue={extraction?.total ?? ""}
                      required
                    />
                    <FieldDescription>
                      El total ya incluye IVA e IEPS.
                    </FieldDescription>
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="receipt-description" required>
                    Descripción
                  </FieldLabel>
                  <Input
                    id="receipt-description"
                    name="description"
                    defaultValue={
                      extraction?.merchantName ??
                      (extraction?.folio
                        ? `Ticket ${extraction.folio}`
                        : "Gasto con ticket")
                    }
                    maxLength={300}
                    required
                  />
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="receipt-category">
                      Categoría
                    </FieldLabel>
                    <Select
                      name="categoryId"
                      items={categoryItems}
                      defaultValue={
                        selectableCategories.some(
                          (category) => category.id === mapping?.categoryId
                        )
                          ? mapping?.categoryId
                          : "none"
                      }
                    >
                      <SelectTrigger id="receipt-category">
                        <SelectValue placeholder="Sin categoría" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sin categoría</SelectItem>
                        {selectableCategories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {mapping?.categoryName ? (
                      <FieldDescription>
                        Sugerido: {mapping.categoryName}
                      </FieldDescription>
                    ) : null}
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-account">Cuenta</FieldLabel>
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
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="receipt-supplier">Proveedor</FieldLabel>
                  <input
                    type="hidden"
                    name="supplierId"
                    value={supplierId || "none"}
                  />
                  <Combobox
                    items={supplierItems}
                    value={selectedSupplier}
                    onValueChange={(next) => setSupplierId(next?.value ?? "")}
                    isItemEqualToValue={(item, current) =>
                      item.value === current.value
                    }
                  >
                    <ComboboxInput
                      id="receipt-supplier"
                      aria-label="Proveedor"
                      placeholder="Buscar proveedor…"
                      showClear={Boolean(supplierId)}
                      className="w-full"
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>Sin proveedores</ComboboxEmpty>
                      <ComboboxList>
                        {(item: { value: string; label: string }) => (
                          <ComboboxItem key={item.value} value={item}>
                            {item.label}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                  {mapping?.supplierName ? (
                    <FieldDescription>
                      Coincide con {mapping.supplierName}
                    </FieldDescription>
                  ) : null}
                </Field>

                <div className="grid gap-3 sm:grid-cols-4">
                  <Field>
                    <FieldLabel htmlFor="receipt-subtotal">Subtotal</FieldLabel>
                    <Input
                      id="receipt-subtotal"
                      name="subtotal"
                      type="number"
                      step="0.01"
                      defaultValue={extraction?.subtotal ?? ""}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-tax">IVA</FieldLabel>
                    <Input
                      id="receipt-tax"
                      name="tax"
                      type="number"
                      step="0.01"
                      defaultValue={extraction?.tax ?? ""}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-ieps">IEPS</FieldLabel>
                    <Input
                      id="receipt-ieps"
                      name="ieps"
                      type="number"
                      step="0.01"
                      defaultValue={extraction?.iepsPrinted ?? ""}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-reference">Folio</FieldLabel>
                    <Input
                      id="receipt-reference"
                      name="reference"
                      defaultValue={extraction?.folio ?? ""}
                      maxLength={120}
                    />
                  </Field>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="receipt-rfc">RFC</FieldLabel>
                    <Input
                      id="receipt-rfc"
                      name="rfc"
                      defaultValue={extraction?.rfc ?? ""}
                      maxLength={20}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="receipt-cfdi">UUID CFDI</FieldLabel>
                    <Input
                      id="receipt-cfdi"
                      name="cfdiUuid"
                      placeholder="Opcional"
                      maxLength={80}
                    />
                  </Field>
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
                          <tr
                            key={`${line.description}-${index}`}
                            className="border-t"
                          >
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

                <Field>
                  <FieldLabel htmlFor="receipt-notes">Notas</FieldLabel>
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
                </Field>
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
          {phase === "pick" ||
          phase === "uploading" ||
          phase === "classifying" ||
          phase === "reading" ? (
            <Button type="button" onClick={read} disabled={busy || !file}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              {phase === "uploading"
                ? "Subiendo…"
                : phase === "classifying"
                  ? "Clasificando…"
                  : phase === "reading"
                    ? "Leyendo ticket…"
                    : "Leer ticket"}
            </Button>
          ) : phase === "classify" ? null : (
            <Button type="submit" form="finance-receipt-form" disabled={busy}>
              {busy ? <Loader2Icon className="animate-spin" /> : null}
              Crear gasto
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
