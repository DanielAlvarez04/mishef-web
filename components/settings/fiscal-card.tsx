"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { FileTextIcon } from "lucide-react"

import { saveFiscalProfile } from "@/lib/fiscal-actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardAction,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useAutoSave } from "@/hooks/use-auto-save"
import { sameText } from "@/lib/diff"
import {
  CFDI_USE_OPTIONS,
  RFC_PATTERN,
  TAX_REGIME_OPTIONS,
  normalizeRfc,
  type FiscalProfile,
} from "@/lib/fiscal"

interface FormState {
  rfc: string
  legalName: string
  taxRegime: string
  zipCode: string
  cfdiUse: string
  email: string
}

function initialState(profile: FiscalProfile | null): FormState {
  return {
    rfc: profile?.rfc ?? "",
    legalName: profile?.legalName ?? "",
    taxRegime: profile?.taxRegime ?? "601",
    zipCode: profile?.zipCode ?? "",
    cfdiUse: profile?.cfdiUse ?? "G03",
    email: profile?.email ?? "",
  }
}

/**
 * Datos fiscales del negocio.
 *
 * Fase 0 de CFDI: solo se capturan y validan. No se timbra ni se envía nada al
 * SAT; el XML/PDF se activa cuando se conecte el PAC.
 */
export function FiscalCard({
  profile,
  canManage,
}: {
  profile: FiscalProfile | null
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [form, setForm] = useState<FormState>(() => initialState(profile))
  const [validation, setValidation] = useState<string | null>(null)

  const current = initialState(profile)
  const pending = auto.status === "saving"

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }))
  }

  function updateAndSave<K extends keyof FormState>(
    key: K,
    value: FormState[K]
  ) {
    const next = { ...form, [key]: value }
    setForm(next)
    save(next)
  }

  function save(next: FormState = form) {
    const rfc = normalizeRfc(next.rfc)
    const legalName = next.legalName.trim()
    const zipCode = next.zipCode.trim()
    const email = next.email.trim()

    if (!RFC_PATTERN.test(rfc)) {
      setValidation(
        "Revisa el RFC: debe tener 12 o 13 caracteres con el formato del SAT."
      )
      return
    }

    if (legalName.length < 2) {
      setValidation(
        "Escribe la razón social tal como aparece en la constancia fiscal."
      )
      return
    }

    if (!/^\d{5}$/.test(zipCode)) {
      setValidation("El código postal debe tener 5 dígitos.")
      return
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setValidation("El correo para facturas no es válido.")
      return
    }

    setValidation(null)

    const changed =
      !sameText(current.rfc, rfc) ||
      !sameText(current.legalName, legalName) ||
      !sameText(current.taxRegime, next.taxRegime) ||
      !sameText(current.zipCode, zipCode) ||
      !sameText(current.cfdiUse, next.cfdiUse) ||
      !sameText(current.email.trim(), email)

    if (!changed) return

    void auto
      .run(() =>
        saveFiscalProfile({
          rfc,
          legalName,
          taxRegime: next.taxRegime,
          zipCode,
          cfdiUse: next.cfdiUse,
          email: email || undefined,
        })
      )
      .then((ok) => {
        if (ok) router.refresh()
      })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <FileTextIcon className="size-4" />
          Datos fiscales
          {profile ? (
            <Badge variant="secondary" className="px-1.5 text-[10px]">
              Capturados
            </Badge>
          ) : null}
        </CardTitle>
        <CardDescription>
          Se usarán para emitir el CFDI de tu suscripción. Por ahora solo se
          guardan y validan; la emisión se activa en la fase 2.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="fiscal-rfc">
                RFC <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="fiscal-rfc"
                value={form.rfc}
                onChange={(event) => update("rfc", event.target.value)}
                onBlur={() => save()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                placeholder="XAXX010101000"
                maxLength={13}
                autoCapitalize="characters"
                spellCheck={false}
                disabled={!canManage || pending}
              />
              <FieldDescription>
                Como aparece en tu constancia de situación fiscal.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="fiscal-legal-name">
                Razón social <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="fiscal-legal-name"
                value={form.legalName}
                onChange={(event) => update("legalName", event.target.value)}
                onBlur={() => save()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                placeholder="Mi Negocio S.A. de C.V."
                maxLength={200}
                disabled={!canManage || pending}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="fiscal-regime">
                Régimen fiscal <span className="text-destructive">*</span>
              </FieldLabel>
              <Select
                value={form.taxRegime}
                onValueChange={(next) => {
                  if (next) updateAndSave("taxRegime", next)
                }}
                items={[...TAX_REGIME_OPTIONS]}
                disabled={!canManage || pending}
              >
                <SelectTrigger
                  id="fiscal-regime"
                  className="w-full"
                  aria-label="Régimen fiscal"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TAX_REGIME_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="fiscal-zip">
                Código postal <span className="text-destructive">*</span>
              </FieldLabel>
              <Input
                id="fiscal-zip"
                value={form.zipCode}
                onChange={(event) => update("zipCode", event.target.value)}
                onBlur={() => save()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                placeholder="06700"
                inputMode="numeric"
                maxLength={5}
                disabled={!canManage || pending}
              />
              <FieldDescription>
                Domicilio fiscal registrado ante el SAT.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="fiscal-use">Uso del CFDI</FieldLabel>
              <Select
                value={form.cfdiUse}
                onValueChange={(next) => {
                  if (next) updateAndSave("cfdiUse", next)
                }}
                items={[...CFDI_USE_OPTIONS]}
                disabled={!canManage || pending}
              >
                <SelectTrigger
                  id="fiscal-use"
                  className="w-full"
                  aria-label="Uso del CFDI"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CFDI_USE_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="fiscal-email">Correo para facturas</FieldLabel>
              <Input
                id="fiscal-email"
                type="email"
                value={form.email}
                onChange={(event) => update("email", event.target.value)}
                onBlur={() => save()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                placeholder="facturacion@minegocio.com"
                maxLength={200}
                disabled={!canManage || pending}
              />
              <FieldDescription>
                Ahí se enviarán el XML y el PDF cuando se active la emisión.
              </FieldDescription>
            </Field>
          </div>

          {!canManage ? (
            <p className="text-xs text-muted-foreground">
              Solo administración puede editar los datos fiscales.
            </p>
          ) : null}

          {validation ? <FieldError>{validation}</FieldError> : null}
          {auto.error ? <FieldError>{auto.error}</FieldError> : null}
        </div>
      </CardContent>
    </Card>
  )
}
