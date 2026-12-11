"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { UserXIcon } from "lucide-react"
import { toast } from "sonner"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  anonymizeCustomerAction,
  updateCustomerAction,
} from "@/lib/customer-actions"
import type { CustomerDetail } from "@/lib/customers"

interface CustomerDetailViewProps {
  customer: CustomerDetail
  canManage: boolean
}

export function CustomerDetailView({
  customer,
  canManage,
}: CustomerDetailViewProps) {
  const [name, setName] = React.useState(customer.name)
  const [phone, setPhone] = React.useState(customer.phone ?? "")
  const [birthday, setBirthday] = React.useState(
    customer.birthday?.slice(0, 10) ?? ""
  )
  const [marketingOptIn, setMarketingOptIn] = React.useState(
    customer.marketingOptIn
  )
  const [active, setActive] = React.useState(customer.status === "ACTIVE")
  const [pending, startTransition] = React.useTransition()
  const [confirmingAnonymize, setConfirmingAnonymize] = React.useState(false)
  const router = useRouter()
  const anonymized = Boolean(customer.anonymizedAt)

  const save = () => {
    if (anonymized) return

    const patch: Parameters<typeof updateCustomerAction>[1] = {}

    if (name.trim() !== customer.name) patch.name = name.trim()
    if ((phone.trim() || null) !== customer.phone) {
      patch.phone = phone.trim() || null
    }
    const currentBirthday = customer.birthday?.slice(0, 10) || null
    const nextBirthday = birthday || null
    if (currentBirthday !== nextBirthday) patch.birthday = nextBirthday
    if (marketingOptIn !== customer.marketingOptIn) {
      patch.marketingOptIn = marketingOptIn
    }
    const nextStatus = active ? "ACTIVE" : "BLOCKED"
    if (nextStatus !== customer.status) patch.status = nextStatus

    if (Object.keys(patch).length === 0) {
      toast.info("Sin cambios")
      return
    }

    startTransition(async () => {
      const result = await updateCustomerAction(customer.id, patch)
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar")
        return
      }
      toast.success("Cliente actualizado")
    })
  }

  const anonymize = () => {
    startTransition(async () => {
      const result = await anonymizeCustomerAction(customer.id)
      if (!result.ok) {
        toast.error(result.message ?? "No se pudo anonimizar")
        return
      }
      setConfirmingAnonymize(false)
      toast.success("Cliente anonimizado")
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-1">
              <CardTitle>{customer.name}</CardTitle>
              <CardDescription>
                {anonymized ? "Datos personales eliminados" : customer.email} ·
                Alta {new Date(customer.createdAt).toLocaleDateString("es-MX")}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={customer.emailVerified ? "secondary" : "outline"}>
                {customer.emailVerified ? "Correo verificado" : "Sin verificar"}
              </Badge>
              <Badge variant={customer.status === "ACTIVE" ? "secondary" : "destructive"}>
                {customer.status === "ACTIVE" ? "Activo" : "Bloqueado"}
              </Badge>
              <Badge variant="outline">
                Cashback ${customer.loyaltyBalance.toFixed(2)}
              </Badge>
              {anonymized ? (
                <Badge variant="destructive">Anonimizado</Badge>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-name">Nombre</Label>
            <Input
              id="customer-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={!canManage || anonymized}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-phone">Teléfono</Label>
            <Input
              id="customer-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              disabled={!canManage || anonymized}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-birthday">Cumpleaños</Label>
            <Input
              id="customer-birthday"
              type="date"
              value={birthday}
              onChange={(event) => setBirthday(event.target.value)}
              disabled={!canManage || anonymized}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-marketing">Acepta marketing</Label>
            <div className="flex h-8 items-center gap-3">
              <Switch
                id="customer-marketing"
                checked={marketingOptIn}
                onCheckedChange={setMarketingOptIn}
                disabled={!canManage || anonymized}
              />
              <span className="text-sm text-muted-foreground">
                {marketingOptIn ? "Sí" : "No"}
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-active">Cuenta activa</Label>
            <div className="flex h-8 items-center gap-3">
              <Switch
                id="customer-active"
                checked={active}
                onCheckedChange={setActive}
                disabled={!canManage || anonymized}
              />
              <span className="text-sm text-muted-foreground">
                {active ? "Puede iniciar sesión" : "No puede iniciar sesión"}
              </span>
            </div>
          </div>
          {canManage && !anonymized ? (
            <div className="flex items-end justify-end">
              <Button onClick={save} disabled={pending}>
                Guardar cambios
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pedidos</CardTitle>
          <CardDescription>
            Últimos pedidos vinculados a esta cuenta.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {customer.orders.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Este cliente todavía no tiene pedidos.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b text-left text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Folio</th>
                    <th className="py-2 pr-4 font-medium">Fecha</th>
                    <th className="py-2 pr-4 font-medium">Estado</th>
                    <th className="py-2 pr-4 font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {customer.orders.map((order) => (
                    <tr key={order.id}>
                      <td className="py-2 pr-4">
                        {order.ticketUid ?? order.id.slice(0, 8)}
                      </td>
                      <td className="py-2 pr-4">
                        {new Date(order.createdAt).toLocaleDateString("es-MX")}
                      </td>
                      <td className="py-2 pr-4">{order.status}</td>
                      <td className="py-2 pr-4 tabular-nums">
                        ${Number(order.total).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {anonymized ? (
        <Card>
          <CardHeader>
            <CardTitle>Datos anonimizados</CardTitle>
            <CardDescription>
              Este cliente fue anonimizado el{" "}
              {new Date(customer.anonymizedAt!).toLocaleDateString("es-MX")}.
              Sus pedidos se conservan por obligaciones fiscales y contables.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Privacidad y datos personales</CardTitle>
            <CardDescription>
              Para atender un derecho de cancelación o aplicar la política de
              retención. Conserva los pedidos, pero elimina la identidad.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-2">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setConfirmingAnonymize(true)}
              disabled={pending || customer.loyaltyBalance > 0}
            >
              <UserXIcon />
              Anonimizar cliente
            </Button>
            {customer.loyaltyBalance > 0 ? (
              <p className="text-sm text-muted-foreground">
                Tiene ${customer.loyaltyBalance.toFixed(2)} de cashback.
                Resuélvelo antes de anonimizar.
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <AlertDialog
        open={confirmingAnonymize}
        onOpenChange={setConfirmingAnonymize}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <UserXIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>¿Anonimizar este cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán nombre, correo, teléfono y cumpleaños; se revocarán
              sus sesiones y se desactivará su tarjeta. Los pedidos se conservan
              por obligaciones fiscales. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={anonymize}
              disabled={pending || customer.loyaltyBalance > 0}
            >
              Anonimizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
