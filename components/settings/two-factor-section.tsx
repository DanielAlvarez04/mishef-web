"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CopyIcon, Loader2Icon, ShieldCheckIcon } from "lucide-react"
import { toast } from "sonner"

import {
  confirmTwoFactor,
  disableTwoFactor,
  startTwoFactor,
} from "@/app/(app)/settings/security-actions"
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
import { Input } from "@/components/ui/input"

export function TwoFactorSection({
  enabled,
  totpEnabled,
  email,
  emailVerified,
}: {
  enabled: boolean
  totpEnabled: boolean
  email: string | null
  emailVerified: boolean
}) {
  const router = useRouter()
  const [challengeId, setChallengeId] = React.useState<string | null>(null)
  const [code, setCode] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[]>([])
  const [confirmingDisable, setConfirmingDisable] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  const canActivateEmail = Boolean(email) && emailVerified

  function handleStart() {
    startTransition(async () => {
      const result = await startTwoFactor()

      if (!result.ok || !result.data?.challengeId) {
        toast.error(result.message ?? "No pudimos iniciar la activación")
        return
      }

      setChallengeId(result.data.challengeId)
      setCode("")
      setRecoveryCodes([])
      toast.success("Te enviamos un código a tu correo")
    })
  }

  function handleConfirm() {
    if (!challengeId) return

    startTransition(async () => {
      const result = await confirmTwoFactor(challengeId, code)

      if (!result.ok) {
        toast.error(result.message ?? "El código no es válido")
        return
      }

      setChallengeId(null)
      setCode("")
      setRecoveryCodes(result.data?.recoveryCodes ?? [])
      toast.success("Verificación en dos pasos activada")
      router.refresh()
    })
  }

  function handleDisable() {
    startTransition(async () => {
      const result = await disableTwoFactor(password)

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos desactivar 2FA")
        return
      }

      setConfirmingDisable(false)
      setPassword("")
      setRecoveryCodes([])
      toast.success("Verificación en dos pasos desactivada")
      router.refresh()
    })
  }

  async function copyRecoveryCodes() {
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"))
      toast.success("Códigos de recuperación copiados")
    } catch {
      toast.error("No pudimos copiar los códigos")
    }
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-col gap-2 border-b border-border/60 pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="text-muted-foreground">Verificación en dos pasos</p>
          {totpEnabled ? (
            <p className="text-xs text-muted-foreground">
              Cada inicio de sesión pide un código de tu app autenticadora.
            </p>
          ) : enabled ? (
            <p className="text-xs text-muted-foreground">
              Cada inicio de sesión pide un código enviado a tu correo.
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {enabled ? (
            <Badge variant="success">
              <ShieldCheckIcon data-icon="inline-start" />
              {totpEnabled ? "2FA app" : "2FA correo"}
            </Badge>
          ) : null}

          {!enabled && canActivateEmail ? (
            <Button
              type="button"
              size="sm"
              onClick={handleStart}
              disabled={pending}
            >
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Activar por correo
            </Button>
          ) : null}

          {enabled ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => setConfirmingDisable(true)}
              disabled={pending}
            >
              Desactivar
            </Button>
          ) : null}
        </div>
      </div>

      {!enabled && !email ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Sin correo no puedes activar la verificación en dos pasos. Un
          administrador puede agregar uno.
        </p>
      ) : !enabled && !emailVerified ? (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Verifica tu correo <strong>{email}</strong> desde el aviso superior
          para activar 2FA por correo.
        </p>
      ) : null}

      {challengeId ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border/60 p-3">
          <p className="text-sm">
            Escribe el código de 6 dígitos que enviamos a{" "}
            <strong>{email}</strong>.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="123456"
              className="w-36 text-center text-lg tracking-[0.3em]"
            />
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={pending || code.length !== 6}
            >
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Confirmar correo
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setChallengeId(null)
                setCode("")
              }}
              disabled={pending}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : null}

      {recoveryCodes.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3">
          <p className="text-sm font-medium text-amber-900 dark:text-amber-200">
            Guarda estos códigos de recuperación
          </p>
          <p className="text-xs text-amber-800 dark:text-amber-300">
            Cada uno sirve una sola vez si pierdes acceso a tu correo. No
            volverán a mostrarse.
          </p>
          <div className="grid grid-cols-2 gap-2 font-mono text-sm">
            {recoveryCodes.map((recoveryCode) => (
              <code
                key={recoveryCode}
                className="rounded bg-background/60 px-2 py-1"
              >
                {recoveryCode}
              </code>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={copyRecoveryCodes}
          >
            <CopyIcon data-icon="inline-start" />
            Copiar códigos
          </Button>
        </div>
      ) : null}

      <AlertDialog
        open={confirmingDisable}
        onOpenChange={setConfirmingDisable}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
              <ShieldCheckIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>
              ¿Desactivar la verificación en dos pasos?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Tu cuenta quedará protegida solo con contraseña. Escribe tu
              contraseña actual para confirmar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input
            type="password"
            autoComplete="current-password"
            placeholder="Contraseña actual"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleDisable}
              disabled={pending || !password}
            >
              {pending ? <Loader2Icon className="animate-spin" /> : null}
              Desactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
