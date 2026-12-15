"use client"

import * as React from "react"
import Script from "next/script"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { GoogleLoginButton } from "@/components/google-login-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LEGAL } from "@/lib/legal"

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

interface CustomerAuthFormProps {
  mode: "login" | "register"
  /** Slug del negocio para el flujo de Google en el subdominio. */
  tenantSlug?: string
}

export function CustomerAuthForm({
  mode,
  tenantSlug,
}: CustomerAuthFormProps) {
  const router = useRouter()
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [form, setForm] = React.useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    birthday: "",
    marketingOptIn: false,
    acceptPrivacy: false,
  })

  const isRegister = mode === "register"

  const update = (key: keyof typeof form, value: string | boolean) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)

    const formData = new FormData(event.currentTarget)
    const token = formData.get("cf-turnstile-response")
    const turnstileToken =
      TURNSTILE_SITE_KEY && typeof token === "string" ? token : undefined

    try {
      const response = await fetch(`/api/customer-auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(isRegister
            ? {
                name: form.name.trim(),
                phone: form.phone.trim() || undefined,
                birthday: form.birthday || undefined,
                marketingOptIn: form.marketingOptIn,
                acceptPrivacy: form.acceptPrivacy,
                consentVersion: LEGAL.privacyVersion,
              }
            : {}),
          email: form.email.trim(),
          password: form.password,
          turnstileToken,
        }),
      })

      const data = (await response.json().catch(() => null)) as {
        message?: string
      } | null

      if (!response.ok) {
        setError(data?.message ?? "No pudimos completar la operación")
        return
      }

      toast.success(isRegister ? "Cuenta creada" : "Sesión iniciada")
      router.push("/mi")
      router.refresh()
    } catch {
      setError("No pudimos contactar con el negocio. Inténtalo de nuevo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {isRegister ? (
        <>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customer-name">Nombre</Label>
            <Input
              id="customer-name"
              value={form.name}
              onChange={(event) => update("name", event.target.value)}
              autoComplete="name"
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-phone">Teléfono (opcional)</Label>
              <Input
                id="customer-phone"
                value={form.phone}
                onChange={(event) => update("phone", event.target.value)}
                autoComplete="tel"
                inputMode="tel"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer-birthday">Cumpleaños (opcional)</Label>
              <Input
                id="customer-birthday"
                type="date"
                value={form.birthday}
                onChange={(event) => update("birthday", event.target.value)}
              />
            </div>
          </div>
        </>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="customer-email">Correo</Label>
        <Input
          id="customer-email"
          type="email"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
          autoComplete="email"
          required
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="customer-password">Contraseña</Label>
        <Input
          id="customer-password"
          type="password"
          value={form.password}
          onChange={(event) => update("password", event.target.value)}
          autoComplete={isRegister ? "new-password" : "current-password"}
          minLength={8}
          required
        />
        {isRegister ? (
          <span className="text-xs text-muted-foreground">
            Al menos 8 caracteres.
          </span>
        ) : null}
      </div>

      {isRegister ? (
        <>
          <label className="flex items-start gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={form.acceptPrivacy}
              onChange={(event) =>
                update("acceptPrivacy", event.target.checked)
              }
              required
            />
            <span>
              He leído y acepto el{" "}
              <Link
                href="/privacy"
                className="text-foreground underline underline-offset-4"
              >
                aviso de privacidad
              </Link>{" "}
              y los{" "}
              <Link
                href="/terms"
                className="text-foreground underline underline-offset-4"
              >
                términos
              </Link>
              .
            </span>
          </label>

          <label className="flex items-start gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4"
              checked={form.marketingOptIn}
              onChange={(event) =>
                update("marketingOptIn", event.target.checked)
              }
            />
            Quiero recibir promociones y novedades del negocio.
          </label>
        </>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {TURNSTILE_SITE_KEY ? (
        <>
          <Script
            src="https://challenges.cloudflare.com/turnstile/v0/api.js"
            strategy="afterInteractive"
          />
          <div
            className="cf-turnstile"
            data-sitekey={TURNSTILE_SITE_KEY}
            data-language="es"
            data-theme="auto"
          />
        </>
      ) : null}

      <Button type="submit" disabled={loading}>
        {loading
          ? "Procesando…"
          : isRegister
            ? "Crear mi cuenta"
            : "Entrar"}
      </Button>

      {!isRegister && tenantSlug ? (
        <>
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              o
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <GoogleLoginButton tenant={tenantSlug} />
        </>
      ) : null}

      <p className="text-center text-sm text-muted-foreground">
        {isRegister ? (
          <>
            ¿Ya tienes cuenta?{" "}
            <Link href="/mi/login" className="text-foreground underline">
              Inicia sesión
            </Link>
          </>
        ) : (
          <>
            ¿Primera vez aquí?{" "}
            <Link href="/mi/register" className="text-foreground underline">
              Crea tu cuenta
            </Link>
          </>
        )}
      </p>
    </form>
  )
}
