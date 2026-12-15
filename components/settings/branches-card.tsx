"use client"

import { useRouter } from "next/navigation"
import { useState, type FormEvent } from "react"
import {
  Building2Icon,
  Loader2Icon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  RotateCcwIcon,
  ShoppingCartIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import {
  createBranch,
  setBranchActive,
  updateBranch,
  type BranchUpdateInput,
} from "@/app/(app)/settings/actions"
import type { Subscription } from "@/lib/billing"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useActionForm } from "@/hooks/use-action-form"
import { useAutoSave } from "@/hooks/use-auto-save"
import {
  MAX_ACTIVE_BRANCHES,
  RECOMMENDED_USERS_PER_BRANCH,
  type Branch,
} from "@/lib/branches"
import { isEmptyPatch, sameText } from "@/lib/diff"

function formatDate(value: string | null): string {
  if (!value) return "sin fecha"
  return new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" }).format(
    new Date(value)
  )
}

/**
 * Sucursales del negocio.
 *
 * Por ahora agrupan al personal; el inventario y los pedidos se vincularán por
 * sucursal en una fase posterior para no mezclar existencias entre locales.
 */
export function BranchesCard({
  branches,
  canManage,
  subscription,
  createRequested = false,
}: {
  branches: Branch[]
  canManage: boolean
  subscription: Subscription | null
  createRequested?: boolean
}) {
  const router = useRouter()
  const form = useActionForm(() => {
    resetForm()
    router.refresh()
  })
  const auto = useAutoSave()

  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [busyId, setBusyId] = useState<string | null>(null)

  const activeCount = branches.filter((branch) => branch.isActive).length
  const paidSlots = subscription?.quantity ?? MAX_ACTIVE_BRANCHES
  const availableCredits = subscription?.branchCredits.length ?? 0
  const availableSlots = Math.max(0, paidSlots - activeCount)
  const isLegacy = subscription?.isLegacy ?? false
  const perBranch = subscription?.plan.perBranch ?? false
  const maxBranches = subscription
    ? subscription.plan.maxBranches
    : MAX_ACTIVE_BRANCHES
  const atPlanLimit =
    Boolean(subscription) &&
    !isLegacy &&
    (perBranch
      ? activeCount >= paidSlots
      : maxBranches !== null && activeCount >= maxBranches)
  const needsPurchase =
    Boolean(subscription) &&
    !isLegacy &&
    availableCredits === 0 &&
    atPlanLimit
  const canCreate = canManage && !needsPurchase
  const editing = branches.find((branch) => branch.id === editingId) ?? null
  const showForm = canManage && (editing !== null || canCreate)
  const credit = subscription?.branchCredits[0] ?? null

  function resetForm() {
    setEditingId(null)
    setName("")
    setPhone("")
  }

  function startEditing(branch: Branch) {
    setEditingId(branch.id)
    setName(branch.name)
    setPhone(branch.phone ?? "")
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (editing) {
      const changes: Partial<BranchUpdateInput> = {
        ...(sameText(editing.name, name) ? {} : { name: name.trim() }),
        ...(sameText(editing.phone, phone) ? {} : { phone: phone.trim() }),
      }

      if (isEmptyPatch(changes)) {
        toast.info("Sin cambios")
        resetForm()
        return
      }

      form.run(() => updateBranch(editing.id, changes))
      return
    }

    const formData = new FormData()
    formData.append("name", name)
    formData.append("phone", phone)

    form.run(() => createBranch(formData))
  }

  function saveEditField(field: "name" | "phone") {
    if (!editing) return

    const patch: Partial<BranchUpdateInput> = {}

    if (field === "name" && !sameText(editing.name, name)) {
      patch.name = name.trim()
    }
    if (field === "phone" && !sameText(editing.phone, phone)) {
      patch.phone = phone.trim()
    }

    if (isEmptyPatch(patch)) return

    void auto.run(() => updateBranch(editing.id, patch)).then((ok) => {
      if (ok) router.refresh()
    })
  }

  async function toggleActive(branch: Branch) {
    if (branch.isActive && activeCount <= 1) {
      toast.error("Debe quedar al menos una sucursal activa")
      return
    }

    if (!branch.isActive && needsPurchase) {
      toast.error(
        perBranch
          ? "Compra una sucursal adicional desde Facturación"
          : `Tu plan permite hasta ${maxBranches} sucursal(es) activa(s)`
      )
      return
    }

    setBusyId(branch.id)
    try {
      const formData = new FormData()
      formData.append("id", branch.id)
      formData.append("isActive", String(!branch.isActive))
      const result = await setBranchActive(formData)

      if (result.ok) {
        toast.success(
          branch.isActive ? "Sucursal desactivada" : "Sucursal activada"
        )
        router.refresh()
      } else {
        toast.error(result.message ?? "No se pudo actualizar la sucursal")
      }
    } catch {
      toast.error("No se pudo actualizar la sucursal")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sucursales</CardTitle>
        <CardDescription>
          {perBranch
            ? "Cada sucursal activa se cobra según tu plan. Compra cupos y créalos aquí."
            : maxBranches === 1
              ? "Tu plan incluye una sucursal. Aquí puedes editar sus datos."
              : "Crea tus locales y asigna a cada empleado su sucursal principal."}
        </CardDescription>
        <Badge variant="outline" className="w-fit">
          {activeCount} activa(s) ·{" "}
          {isLegacy
            ? "sin límite"
            : subscription
              ? `${paidSlots} pagada(s)`
              : `${maxBranches ?? MAX_ACTIVE_BRANCHES} disponibles`}
        </Badge>
      </CardHeader>

      <CardContent className="gap-4">
        {createRequested && (credit || availableSlots > 0) ? (
          <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
            <p className="font-medium">Pago confirmado</p>
            <p className="text-muted-foreground">
              Completa los datos de tu nueva sucursal para terminar.
            </p>
          </div>
        ) : null}

        {credit ? (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
            <p className="font-medium">Sucursal pagada pendiente de crear</p>
            <p className="text-muted-foreground">
              Ya pagaste este cupo. Créalo antes de {formatDate(credit.expiresAt)}.
            </p>
          </div>
        ) : null}

        {branches.length === 0 ? (
          <div className="flex items-start gap-3 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            <Building2Icon className="mt-0.5 size-4 shrink-0" />
            <p>
              Aún no hay sucursales. Crea la primera para separar al personal por
              local.
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {branches.map((branch) => (
              <li
                key={branch.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">
                      {branch.name}
                    </span>
                    <Badge variant={branch.isActive ? "secondary" : "outline"}>
                      {branch.isActive ? "Activa" : "Inactiva"}
                    </Badge>
                    <Badge variant="outline">
                      {branch.cashMode === "PER_CASHIER"
                        ? "Caja por cajero"
                        : "Caja compartida"}
                    </Badge>
                  </div>
                  {branch.address || branch.phone ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {[branch.address, branch.phone].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {branch.userCount ?? 0} usuario(s) asignado(s)
                  </span>
                </div>

                {canManage ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => startEditing(branch)}
                      aria-label={`Editar ${branch.name}`}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toggleActive(branch)}
                      disabled={
                        busyId === branch.id ||
                        (branch.isActive && activeCount <= 1) ||
                        (!branch.isActive && needsPurchase)
                      }
                      title={
                        branch.isActive && activeCount <= 1
                          ? "Debe quedar al menos una sucursal activa"
                          : !branch.isActive && needsPurchase
                            ? perBranch
                              ? "Compra una sucursal adicional desde Facturación"
                              : "Límite de sucursales activas del plan alcanzado"
                            : undefined
                      }
                      aria-label={
                        branch.isActive
                          ? `Desactivar ${branch.name}`
                          : `Activar ${branch.name}`
                      }
                    >
                      {busyId === branch.id ? (
                        <Loader2Icon className="animate-spin" />
                      ) : branch.isActive ? (
                        <PowerIcon />
                      ) : (
                        <RotateCcwIcon />
                      )}
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {!canManage ? (
          <p className="text-xs text-muted-foreground">
            Solo administración puede crear o cambiar sucursales.
          </p>
        ) : null}

        {canManage && needsPurchase && !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed p-3">
            <p className="text-sm text-muted-foreground">
              {perBranch
                ? "Necesitas comprar otra sucursal antes de crearla."
                : maxBranches === 1
                  ? "Tu plan incluye una sola sucursal activa. Compra una adicional para continuar."
                  : `Llegaste al límite de ${maxBranches} sucursales activas. Compra una adicional o desactiva una.`}
            </p>
            <Button
              type="button"
              onClick={() => router.push("/billing?intent=add-branch")}
            >
              <ShoppingCartIcon />
              Añadir sucursal
            </Button>
          </div>
        ) : null}

        {activeCount <= 1 ? (
          <p className="text-xs text-muted-foreground">
            Debe quedar al menos una sucursal activa.
          </p>
        ) : null}

        {showForm ? (
          <form
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">
                  {editing ? `Editar ${editing.name}` : "Nueva sucursal"}
                </span>
                {editing ? <AutoSaveIndicator status={auto.status} /> : null}
              </div>
              {editing ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={resetForm}
                  aria-label="Cerrar edición"
                >
                  <XIcon />
                </Button>
              ) : null}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="branch-name">Nombre</FieldLabel>
                <Input
                  id="branch-name"
                  name="name"
                  maxLength={80}
                  placeholder="Sucursal Centro"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onBlur={() => saveEditField("name")}
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="branch-phone">Teléfono (opcional)</FieldLabel>
                <Input
                  id="branch-phone"
                  name="phone"
                  maxLength={40}
                  placeholder="555 123 4567"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  onBlur={() => saveEditField("phone")}
                />
              </Field>
            </div>

            <FieldDescription>
              {credit
                ? "Usarás el cupo de sucursal que ya pagaste."
                : perBranch
                  ? `Tienes ${availableSlots} cupo(s) pagado(s) disponible(s) y ${RECOMMENDED_USERS_PER_BRANCH} usuarios sugeridos por sucursal.`
                  : maxBranches === null
                    ? `Sucursales sin límite en tu plan. ${RECOMMENDED_USERS_PER_BRANCH} usuarios sugeridos por sucursal.`
                    : `Tu plan permite hasta ${maxBranches} sucursal(es) activa(s) y ${RECOMMENDED_USERS_PER_BRANCH} usuarios sugeridos por sucursal.`}
            </FieldDescription>

            <div className="flex justify-end gap-2">
              {editing ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  disabled={form.pending}
                >
                  Cerrar
                </Button>
              ) : null}
              <Button type="submit" disabled={form.pending}>
                {form.pending ? (
                  <Loader2Icon className="animate-spin" />
                ) : editing ? (
                  <PencilIcon />
                ) : (
                  <PlusIcon />
                )}
                {editing ? "Listo" : credit ? "Crear sucursal pagada" : "Crear sucursal"}
              </Button>
            </div>

            {form.error ? <FieldError>{form.error}</FieldError> : null}
            {auto.error ? <FieldError>{auto.error}</FieldError> : null}
          </form>
        ) : null}
      </CardContent>
    </Card>
  )
}
