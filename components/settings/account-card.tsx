"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  CheckIcon,
  LinkIcon,
  Loader2Icon,
  ShieldCheckIcon,
  UserRoundIcon,
} from "lucide-react"
import { toast } from "sonner"

import { updateOwnProfile } from "@/app/(app)/settings/profile-actions"
import { resendVerification } from "@/app/(app)/settings/security-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { TwoFactorSection } from "@/components/settings/two-factor-section"
import { useUsernameStatus } from "@/components/users/username-field"
import { API_BASE_URL } from "@/lib/api-base"
import { sameText } from "@/lib/diff"
import { roleLabel } from "@/lib/roles"
import { normalizeUsername } from "@/lib/username"
import { cn } from "@/lib/utils"

type SaveStatus = "idle" | "saving" | "saved"

interface ProfilePatch {
  name?: string
  username?: string
  email?: string
}

function AccountRow({
  label,
  description,
  children,
}: {
  label: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/60 pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="text-muted-foreground">{label}</p>
        {description ? (
          <p className="text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="min-w-0 sm:flex sm:justify-end">{children}</div>
    </div>
  )
}

function looksLikeEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export function AccountCard({
  name,
  username,
  email,
  emailVerified,
  googleLinked,
  roles,
  organizationName,
  twoFactorEnabled,
  twoFactorTotpEnabled,
}: {
  name: string | null
  username: string | null
  email: string | null
  emailVerified: boolean
  googleLinked: boolean
  roles: string[]
  organizationName: string | null
  twoFactorEnabled: boolean
  twoFactorTotpEnabled: boolean
}) {
  const router = useRouter()
  const [nameValue, setNameValue] = React.useState(name ?? "")
  const [usernameValue, setUsernameValue] = React.useState(username ?? "")
  const [emailValue, setEmailValue] = React.useState(email ?? "")
  const [status, setStatus] = React.useState<SaveStatus>("idle")
  const [resending, setResending] = React.useState(false)
  const pendingSaves = React.useRef(0)
  const savedTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const usernameStatus = useUsernameStatus(usernameValue, {
    currentUsername: username,
  })

  React.useEffect(() => {
    return () => {
      if (savedTimer.current) clearTimeout(savedTimer.current)
    }
  }, [])

  async function persist(patch: ProfilePatch) {
    if (Object.keys(patch).length === 0) return

    if (pendingSaves.current === 0 && savedTimer.current) {
      clearTimeout(savedTimer.current)
      savedTimer.current = null
    }

    pendingSaves.current += 1
    setStatus("saving")

    const result = await updateOwnProfile(patch)

    pendingSaves.current -= 1

    if (!result.ok) {
      if (pendingSaves.current === 0) setStatus("idle")
      toast.error(result.message ?? "No pudimos guardar los cambios")
      return
    }

    if (pendingSaves.current === 0) {
      setStatus("saved")
      savedTimer.current = setTimeout(() => setStatus("idle"), 2500)
    }

    if (patch.email !== undefined) {
      toast.info("Te enviamos un correo para verificar la nueva dirección")
    }

    router.refresh()
  }

  function handleEnter(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") event.currentTarget.blur()
  }

  function handleNameBlur() {
    const next = nameValue.trim()
    setNameValue(next)

    if (sameText(name, next)) return

    void persist({ name: next })
  }

  function handleUsernameBlur() {
    const next = normalizeUsername(usernameValue)
    setUsernameValue(next)

    if (sameText(username, next)) return

    if (!next) {
      setUsernameValue(username ?? "")
      toast.error("El usuario no puede quedar vacío")
      return
    }

    if (
      usernameStatus.state === "invalid" ||
      usernameStatus.state === "taken" ||
      usernameStatus.state === "error"
    ) {
      toast.error(
        usernameStatus.message ?? "Ese nombre de usuario no está disponible"
      )
      return
    }

    void persist({ username: next })
  }

  function handleEmailBlur() {
    const next = emailValue.trim().toLowerCase()
    setEmailValue(next)

    if (sameText((email ?? "").toLowerCase(), next)) return

    if (!next) {
      if (email) {
        setEmailValue(email)
        toast.error("El correo no puede quedar vacío")
      }

      return
    }

    if (!looksLikeEmail(next)) {
      toast.error("Escribe un correo válido")
      return
    }

    void persist({ email: next })
  }

  async function handleResend() {
    setResending(true)

    try {
      const result = await resendVerification()

      if (result.ok) {
        toast.success("Te enviamos un nuevo correo de verificación")
      } else {
        toast.error(result.message ?? "No pudimos enviar el correo")
      }
    } finally {
      setResending(false)
    }
  }

  const emailPending = !sameText(
    (email ?? "").toLowerCase(),
    emailValue.toLowerCase()
  )
  const canResend = Boolean(email) && !emailVerified && !emailPending
  const usernameTone =
    usernameStatus.state === "ok"
      ? "text-emerald-600 dark:text-emerald-400"
      : usernameStatus.state === "invalid" ||
          usernameStatus.state === "taken" ||
          usernameStatus.state === "error"
        ? "text-destructive"
        : "text-muted-foreground"

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserRoundIcon className="size-4" />
          Cuenta
        </CardTitle>
        <CardDescription>
          Tus datos personales, de acceso y seguridad en{" "}
          {organizationName ?? "Mishef"}.
        </CardDescription>
        <CardAction>
          <span
            aria-live="polite"
            className="flex items-center gap-1 text-xs text-muted-foreground"
          >
            {status === "saving" ? (
              <>
                <Loader2Icon className="size-3 animate-spin" />
                Guardando…
              </>
            ) : status === "saved" ? (
              <>
                <CheckIcon className="size-3 text-emerald-600 dark:text-emerald-400" />
                Guardado
              </>
            ) : null}
          </span>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="account-name">Nombre</FieldLabel>
            <Input
              id="account-name"
              value={nameValue}
              maxLength={80}
              autoComplete="name"
              onChange={(event) => setNameValue(event.target.value)}
              onBlur={handleNameBlur}
              onKeyDown={handleEnter}
            />
          </Field>

          <Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel htmlFor="account-username">Usuario</FieldLabel>
              {usernameStatus.state !== "idle" && usernameStatus.message ? (
                <span className={cn("text-xs", usernameTone)}>
                  {usernameStatus.message}
                </span>
              ) : null}
            </div>
            <Input
              id="account-username"
              value={usernameValue}
              maxLength={32}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setUsernameValue(event.target.value)}
              onBlur={handleUsernameBlur}
              onKeyDown={handleEnter}
            />
          </Field>

          <Field>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel htmlFor="account-email">Correo</FieldLabel>
              {emailValue ? (
                emailPending ? (
                  <Badge variant="outline">Por guardar</Badge>
                ) : emailVerified ? (
                  <Badge variant="success">
                    <ShieldCheckIcon data-icon="inline-start" />
                    Verificado
                  </Badge>
                ) : (
                  <Badge variant="outline">Sin verificar</Badge>
                )
              ) : null}
            </div>
            <Input
              id="account-email"
              type="email"
              value={emailValue}
              maxLength={120}
              autoComplete="email"
              onChange={(event) => setEmailValue(event.target.value)}
              onBlur={handleEmailBlur}
              onKeyDown={handleEnter}
            />
            {canResend ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                onClick={handleResend}
                disabled={resending}
              >
                {resending ? <Loader2Icon className="animate-spin" /> : null}
                Reenviar verificación
              </Button>
            ) : null}
          </Field>
        </div>

        <TwoFactorSection
          enabled={twoFactorEnabled}
          totpEnabled={twoFactorTotpEnabled}
          email={email}
          emailVerified={emailVerified}
        />

        <AccountRow label="Roles">
          <span className="font-medium">
            {roles.length > 0
              ? roles.map((role) => roleLabel(role) ?? role).join(", ")
              : "Sin roles"}
          </span>
        </AccountRow>

        <AccountRow label="Organización">
          <span className="font-medium">
            {organizationName ?? "Sin organización activa"}
          </span>
        </AccountRow>

        <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <p className="text-muted-foreground">Acceso con Google</p>
            <p className="text-xs text-muted-foreground">
              {googleLinked
                ? "Ya puedes entrar con Google. Para usar otra identidad, pide a un administrador que restablezca el vínculo."
                : "Vincula la cuenta de Google que prefieras. Guardamos su identificador, no tu contraseña."}
            </p>
          </div>
          {googleLinked ? (
            <Badge variant="secondary">Vinculado</Badge>
          ) : (
            <Button
              nativeButton={false}
              render={<a href={`${API_BASE_URL}/auth/google/link`} />}
              variant="outline"
              size="sm"
              className="w-fit"
            >
              <LinkIcon data-icon="inline-start" />
              Vincular Google
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
