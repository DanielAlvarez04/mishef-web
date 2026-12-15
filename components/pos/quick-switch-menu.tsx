"use client"

import * as React from "react"
import { Loader2Icon, UserRoundIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { API_BASE_URL } from "@/lib/api-base"
import { apiErrorMessage } from "@/lib/http-error"
import { clearOfflineShells } from "@/lib/offline/clear"
import { clearOfflineCache } from "@/lib/offline/db"
import type {
  QuickSwitchMember,
  QuickSwitchOptions,
} from "@/lib/quick-switch"
import {
  hasPushSubscription,
  syncPushSubscription,
  unsubscribeFromPush,
} from "@/lib/push"
import { roleLabel } from "@/lib/roles"

/**
 * Cambio rápido de usuario con PIN.
 *
 * Es general para cualquier dispositivo y cuenta dentro del panel autenticado;
 * no depende de que el navegador esté vinculado como caja. El PIN nunca se pide
 * desde /login: este flujo vive dentro de la sesión actual.
 */
export function QuickSwitchMenu({
  currentUserId,
  enabled = true,
}: {
  currentUserId: string
  enabled?: boolean
}) {
  const [options, setOptions] = React.useState<QuickSwitchOptions | null>(null)
  const [target, setTarget] = React.useState<QuickSwitchMember | null>(null)
  const [pin, setPin] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  React.useEffect(() => {
    if (!enabled) return

    let cancelled = false

    void fetch(`${API_BASE_URL}/auth/quick-switch/options`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) return null
        return (await response
          .json()
          .catch(() => null)) as QuickSwitchOptions | null
      })
      .then((data) => {
        if (cancelled) return
        if (data && Array.isArray(data.members)) {
          setOptions(data)
        }
      })
      .catch(() => {
        if (!cancelled) setOptions(null)
      })

    return () => {
      cancelled = true
    }
  }, [enabled])

  if (!enabled || !options) return null

  const candidates = options.members.filter(
    (member) => member.id !== currentUserId
  )
  const currentMember =
    options.members.find((member) => member.id === currentUserId) ?? null

  const close = () => {
    if (pending) return
    setTarget(null)
    setPin("")
    setError(null)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!target) return

    if (!/^\d{4,8}$/.test(pin)) {
      setError("Escribe tu PIN de 4 a 8 dígitos")
      return
    }

    setPending(true)
    setError(null)

    let hadPush = false
    let restoredPush = false

    const restorePush = async () => {
      if (!hadPush || restoredPush) return
      restoredPush = true
      await syncPushSubscription(true).catch(() => false)
    }

    try {
      // La suscripción push pertenece al usuario saliente: se elimina antes
      // de emitir la sesión nueva para que la API la borre con la sesión
      // anterior. Si el swap falla, se intenta restaurar.
      hadPush = await hasPushSubscription().catch(() => false)
      await unsubscribeFromPush().catch(() => undefined)

      let response: Response

      try {
        response = await fetch(`${API_BASE_URL}/auth/quick-switch`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: target.id, pin }),
        })
      } catch {
        await restorePush()
        setError("No se pudo contactar con el servidor")
        return
      }

      const data = await response.json().catch(() => null)

      if (!response.ok) {
        await restorePush()
        setError(apiErrorMessage(data, "No se pudo cambiar de usuario"))
        setPin("")
        return
      }

      // El dispositivo es compartido: no debe conservar copias offline del
      // usuario anterior. Después se recarga todo con la sesión nueva.
      await clearOfflineShells().catch(() => undefined)
      await clearOfflineCache().catch(() => undefined)
      window.location.reload()
    } catch {
      await restorePush()
      setError("No se pudo cambiar de usuario")
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="icon"
              title="Cambiar usuario"
              aria-label="Cambiar usuario"
            />
          }
        >
          <UserRoundIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="flex flex-col gap-0.5">
              <span>Cambiar usuario</span>
              {currentMember ? (
                <span className="text-xs font-normal text-muted-foreground">
                  Sesión actual:{" "}
                  {currentMember.name ??
                    currentMember.username ??
                    "Sin nombre"}
                </span>
              ) : null}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {candidates.length === 0 ? (
            <p className="px-2 py-2 text-xs text-muted-foreground">
              No hay otros usuarios con PIN en este negocio.
            </p>
          ) : (
            <DropdownMenuGroup>
              {candidates.map((member) => (
                <DropdownMenuItem
                  key={member.id}
                  disabled={!member.hasPin}
                  onClick={() => {
                    setTarget(member)
                    setPin("")
                    setError(null)
                  }}
                >
                  <UserRoundIcon />
                  <span className="min-w-0 flex-1 truncate">
                    {member.name ?? member.username ?? "Sin nombre"}
                  </span>
                  {member.hasPin ? (
                    member.roles[0] ? (
                      <span className="text-xs text-muted-foreground">
                        {roleLabel(member.roles[0])}
                      </span>
                    ) : null
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Sin PIN
                    </span>
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) close()
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Cambiar usuario</DialogTitle>
            <DialogDescription>
              {target
                ? `Escribe el PIN de ${
                    target.name ?? target.username ?? "este usuario"
                  } para continuar.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="quick-switch-pin">PIN (4-8 dígitos)</Label>
              <Input
                id="quick-switch-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                autoFocus
                value={pin}
                onChange={(event) => {
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 8))
                  setError(null)
                }}
                disabled={pending}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={close}
                disabled={pending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={pending || pin.length < 4}>
                {pending ? <Loader2Icon className="animate-spin" /> : null}
                Cambiar usuario
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
