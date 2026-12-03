"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  Building2Icon,
  CheckCircle2Icon,
  ClockIcon,
  CoinsIcon,
  CopyIcon,
  GlobeIcon,
  Loader2Icon,
} from "lucide-react"
import { toast } from "sonner"

import {
  changeOrganizationSlug,
  connectCustomDomain,
  removeCustomDomain,
  removeOrganizationLogo,
  renameOrganization,
  setOrganizationCurrency,
  setPracticeMode,
  verifyCustomDomain,
} from "@/app/(app)/settings/actions"
import { ImageDropzone } from "@/components/catalog/image-dropzone"
import { InfoHint } from "@/components/info-hint"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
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
import { Switch } from "@/components/ui/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useAutoSave } from "@/hooks/use-auto-save"
import {
  CURRENCY_OPTIONS,
  isSupportedCurrency,
} from "@/lib/currency-config"
import { sameText } from "@/lib/diff"
import { uploadOrganizationLogo } from "@/lib/uploads"

const TENANT_DOMAIN = process.env.NEXT_PUBLIC_TENANT_DOMAIN ?? "mishef.co"

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

export function BusinessCard({
  name,
  slug,
  slugChanges,
  canManage,
  customDomain,
  practice,
  logoUrl,
  currency,
}: {
  name: string
  slug: string
  slugChanges: number
  canManage: boolean
  customDomain: {
    domain: string | null
    domainToken: string | null
    domainVerifiedAt: string | null
    enabled: boolean
    cnameTarget: string
  }
  practice: {
    active: boolean
    expired: boolean
    until: string | null
  }
  logoUrl: string | null
  currency: string
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [nameValue, setNameValue] = React.useState(name)
  const [logoPreview, setLogoPreview] = React.useState(logoUrl ?? null)
  const [logoUploading, setLogoUploading] = React.useState(false)
  const [currencyValue, setCurrencyValue] = React.useState(
    isSupportedCurrency(currency) ? currency : "MXN"
  )
  const [addressOpen, setAddressOpen] = React.useState(false)
  const [slugValue, setSlugValue] = React.useState(slug)
  const [copied, setCopied] = React.useState(false)
  const [domainValue, setDomainValue] = React.useState("")
  const [connectedDomain, setConnectedDomain] = React.useState<string | null>(
    null
  )
  const [dnsOpen, setDnsOpen] = React.useState(false)
  const [checks, setChecks] = React.useState<{ txt: boolean; cname: boolean } | null>(null)
  const [domainPending, startDomainTransition] = React.useTransition()
  const [practicePending, startPracticeTransition] = React.useTransition()
  const copiedTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    }
  }, [])

  const address = `${slug}.${TENANT_DOMAIN}`
  const remaining = Math.max(0, 1 - slugChanges)
  const domain = customDomain.domain ?? connectedDomain
  const verified = Boolean(customDomain.domainVerifiedAt)

  function saveName() {
    const next = nameValue.trim()

    setNameValue(next)

    if (sameText(name, next)) return

    void auto
      .run(() => renameOrganization({ name: next }))
      .then((ok) => {
        if (ok) router.refresh()
      })
  }

  async function handleLogoSelect(file: File) {
    const previous = logoPreview
    const localPreview = URL.createObjectURL(file)

    setLogoPreview(localPreview)
    setLogoUploading(true)

    try {
      const result = await uploadOrganizationLogo(file)

      if (!result.ok || !result.data) {
        setLogoPreview(previous)
        toast.error(result.message ?? "No se pudo subir el logo.")
        return
      }

      setLogoPreview(result.data.logoUrl)
      toast.success("Logo actualizado")
      router.refresh()
    } finally {
      URL.revokeObjectURL(localPreview)
      setLogoUploading(false)
    }
  }

  async function handleLogoRemove() {
    if (!logoPreview) return

    setLogoUploading(true)

    try {
      const result = await removeOrganizationLogo()

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo quitar el logo.")
        return
      }

      setLogoPreview(null)
      toast.success("Logo eliminado")
      router.refresh()
    } finally {
      setLogoUploading(false)
    }
  }

  function changeCurrency(next: string | null) {
    if (!isSupportedCurrency(next)) return

    setCurrencyValue(next)

    if (sameText(currency, next)) return

    void auto.run(() => setOrganizationCurrency(next)).then((ok) => {
      if (ok) router.refresh()
    })
  }

  function copyAddress() {
    void navigator.clipboard
      ?.writeText(`https://${address}`)
      .then(() => {
        setCopied(true)
        if (copiedTimer.current) clearTimeout(copiedTimer.current)
        copiedTimer.current = setTimeout(() => setCopied(false), 1600)
      })
      .catch(() => toast.error("No se pudo copiar la dirección"))
  }

  function changeAddress() {
    startDomainTransition(async () => {
      const result = await changeOrganizationSlug(slugValue.trim())

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos cambiar la dirección")
        return
      }

      toast.success(
        `Ahora tu dirección es ${result.data?.slug ?? slugValue}.${TENANT_DOMAIN}`
      )
      setAddressOpen(false)
      router.refresh()
    })
  }

  function connectDomain() {
    startDomainTransition(async () => {
      const result = await connectCustomDomain(domainValue)

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos conectar el dominio")
        return
      }

      toast.success("Dominio guardado. Ahora publica los registros DNS.")
      setConnectedDomain(domainValue.trim().toLowerCase())
      setDomainValue("")
      setChecks(null)
      setDnsOpen(true)
      router.refresh()
    })
  }

  function verifyDomain() {
    startDomainTransition(async () => {
      const result = await verifyCustomDomain()

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos verificar el dominio")
        return
      }

      setChecks(result.data?.checks ?? null)

      if (result.data?.verified) {
        toast.success("Dominio verificado")
        router.refresh()
      } else {
        toast.error("El DNS todavía no coincide. Revisa los registros.")
      }
    })
  }

  function disconnectDomain() {
    startDomainTransition(async () => {
      const result = await removeCustomDomain()

      if (!result.ok) {
        toast.error(result.message ?? "No pudimos desconectar el dominio")
        return
      }

      toast.success("Dominio desconectado")
      setConnectedDomain(null)
      setChecks(null)
      router.refresh()
    })
  }

  function updatePractice(next: boolean) {
    startPracticeTransition(async () => {
      const result = await setPracticeMode(next)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo actualizar el modo práctica")
        return
      }

      toast.success(
        next ? "Modo práctica activado" : "Modo práctica desactivado"
      )
      router.refresh()
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2Icon className="size-4" />
          Negocio
        </CardTitle>
        <CardDescription>
          Nombre, dirección y presencia de tu negocio.
        </CardDescription>
        <CardAction>
          <AutoSaveIndicator status={auto.status} />
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4 text-sm">
        <Field>
          <FieldLabel>Logo del negocio</FieldLabel>
          <div className="max-w-xs">
            <ImageDropzone
              url={logoPreview}
              onSelect={(file) => void handleLogoSelect(file)}
              onRemove={() => void handleLogoRemove()}
              disabled={!canManage || logoUploading}
              title="Arrastra el logo o haz clic"
              description={
                "JPG, PNG o WebP · máx. 5 MB\nSe recomienda horizontal (2:1)"
              }
              hint="Se usa en el panel y los correos."
              alt="Logo del negocio"
              fit="contain"
            />
          </div>
          {logoUploading ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2Icon className="size-3 animate-spin" />
              Subiendo y procesando…
            </p>
          ) : null}
        </Field>

        <Field>
          <FieldLabel htmlFor="business-name">Nombre del negocio</FieldLabel>
          <Input
            id="business-name"
            value={nameValue}
            maxLength={80}
            onChange={(event) => setNameValue(event.target.value)}
            onBlur={saveName}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur()
            }}
            disabled={!canManage}
          />
          <FieldDescription>
            Es el nombre que ven tus clientes en el menú y en los correos.
          </FieldDescription>
          {auto.error ? <FieldError>{auto.error}</FieldError> : null}
        </Field>

        <div className="flex flex-col gap-4 border-t pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <div className="flex min-w-0 gap-3 sm:max-w-md">
              <GlobeIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="flex flex-col gap-1">
                <p className="text-muted-foreground">Tu dirección</p>
                <p className="text-xs text-muted-foreground">
                  Es la dirección con la que tu equipo y tus clientes entran a
                  Mishef.
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col items-start gap-2 sm:items-end">
              <div className="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
                <span className="break-all font-medium">{address}</span>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Copiar dirección"
                        onClick={copyAddress}
                      />
                    }
                  >
                    <CopyIcon />
                  </TooltipTrigger>
                  <TooltipContent>
                    {copied ? "Copiado" : "Copiar"}
                  </TooltipContent>
                </Tooltip>
              </div>

              {remaining > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAddressOpen(true)}
                  disabled={!canManage}
                >
                  Cambiar dirección
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Ya usaste tu cambio de dirección. Esta es la definitiva.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:pl-7">
            <div className="min-w-0 sm:max-w-md">
              <p className="text-muted-foreground">Dominio propio</p>
              <p className="text-xs text-muted-foreground">
                Usa tu propio dominio, por ejemplo{" "}
                <code>app.micafeteria.com</code>, en lugar de un subdominio de
                Mishef.
              </p>
            </div>

            <div className="flex w-full flex-col gap-2 sm:max-w-sm sm:items-end">
              {!customDomain.enabled ? (
                <p className="text-xs text-muted-foreground sm:text-right">
                  Tu plan actual no incluye dominio propio.
                </p>
              ) : !domain ? (
                <div className="flex w-full flex-col gap-2">
                  <Input
                    aria-label="Dominio propio"
                    placeholder="app.micafeteria.com"
                    value={domainValue}
                    onChange={(event) => setDomainValue(event.target.value)}
                    autoCapitalize="none"
                    spellCheck={false}
                    disabled={!canManage || domainPending}
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="self-end"
                    onClick={connectDomain}
                    disabled={
                      !canManage || domainPending || !domainValue.trim()
                    }
                  >
                    {domainPending ? (
                      <Loader2Icon className="animate-spin" />
                    ) : null}
                    Conectar
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <span className="break-all font-medium">{domain}</span>
                    {verified ? (
                      <Badge variant="success">
                        <CheckCircle2Icon data-icon="inline-start" />
                        Verificado
                      </Badge>
                    ) : (
                      <Badge variant="outline">Pendiente de DNS</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setDnsOpen(true)}
                    >
                      Ver registros DNS
                    </Button>
                    {!verified ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={verifyDomain}
                        disabled={!canManage || domainPending}
                      >
                        {domainPending ? (
                          <Loader2Icon className="animate-spin" />
                        ) : null}
                        Verificar
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={disconnectDomain}
                      disabled={!canManage || domainPending}
                    >
                      Desconectar
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex min-w-0 gap-3 sm:max-w-md">
            <ClockIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="flex flex-col gap-1">
              <p className="text-muted-foreground">Modo práctica</p>
              <p className="text-xs text-muted-foreground">
                {practice.active
                  ? practice.until
                    ? `Se desactiva automáticamente el ${formatDate(practice.until)}.`
                    : "Activo hasta que lo desactives."
                  : practice.expired && practice.until
                    ? `Terminó el ${formatDate(practice.until)}.`
                    : "Capacita al equipo sin que las pruebas cuenten en los reportes."}
              </p>
            </div>
          </div>
          <Switch
            checked={practice.active}
            onCheckedChange={updatePractice}
            disabled={!canManage || practicePending}
            aria-label="Activar modo práctica"
          />
        </div>

        <div className="flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <div className="flex min-w-0 items-center gap-2">
            <CoinsIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="text-muted-foreground">Moneda</span>
            <InfoHint text="Los importes se muestran como MXN 500.00. No se convierten los importes ya registrados." />
          </div>
          <Select
            value={currencyValue}
            onValueChange={changeCurrency}
            items={CURRENCY_OPTIONS}
            disabled={!canManage}
          >
            <SelectTrigger
              className="w-full sm:w-56"
              aria-label="Moneda del negocio"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCY_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>

      <Dialog open={addressOpen} onOpenChange={setAddressOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Cambiar tu dirección</DialogTitle>
            <DialogDescription>
              Vas a usar tu único cambio. Los enlaces anteriores seguirán
              funcionando, pero{" "}
              <strong>
                {slugValue || slug}.{TENANT_DOMAIN}
              </strong>{" "}
              será la definitiva.
            </DialogDescription>
          </DialogHeader>

          <Field>
            <FieldLabel htmlFor="new-slug">Nueva dirección</FieldLabel>
            <div className="flex items-stretch overflow-hidden rounded-md border border-input focus-within:ring-2 focus-within:ring-ring/50">
              <Input
                id="new-slug"
                value={slugValue}
                onChange={(event) =>
                  setSlugValue(
                    event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9-]/g, "-")
                      .replace(/-+/g, "-")
                      .replace(/^-+/, "")
                      .slice(0, 32)
                  )
                }
                className="rounded-none border-0 shadow-none focus-visible:ring-0"
              />
              <span className="flex items-center border-l border-input bg-muted px-3 text-sm text-muted-foreground">
                .{TENANT_DOMAIN}
              </span>
            </div>
            <FieldDescription>
              Se comprueba al guardar: si está ocupada o reservada, te lo
              diremos.
            </FieldDescription>
          </Field>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddressOpen(false)}
              disabled={domainPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={changeAddress}
              disabled={
                domainPending || !slugValue.trim() || slugValue.trim() === slug
              }
            >
              {domainPending ? <Loader2Icon className="animate-spin" /> : null}
              Usar mi cambio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dnsOpen} onOpenChange={setDnsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registros DNS de {domain ?? "tu dominio"}</DialogTitle>
            <DialogDescription>
              Publica ambos registros en tu proveedor de DNS. La propagación
              puede tardar unos minutos.
            </DialogDescription>
          </DialogHeader>

          <dl className="grid gap-3 text-sm">
            <div className="grid gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                CNAME → {domain ?? "tu dominio"}
              </dt>
              <dd className="flex flex-wrap items-center gap-2">
                <code className="break-all rounded bg-muted px-2 py-1">
                  {customDomain.cnameTarget}
                </code>
                {checks ? (
                  <span
                    className={
                      checks.cname
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-destructive"
                    }
                  >
                    {checks.cname ? "OK" : "Falta"}
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="grid gap-1">
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                TXT → _mishef.{domain ?? "tu dominio"}
              </dt>
              <dd className="break-all">
                <code className="rounded bg-muted px-2 py-1">
                  {customDomain.domainToken ?? "—"}
                </code>
                {checks ? (
                  <span
                    className={
                      checks.txt
                        ? "ml-2 text-emerald-600 dark:text-emerald-400"
                        : "ml-2 text-destructive"
                    }
                  >
                    {checks.txt ? "OK" : "Falta"}
                  </span>
                ) : null}
              </dd>
            </div>
          </dl>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDnsOpen(false)}
            >
              Cerrar
            </Button>
            {!verified ? (
              <Button
                type="button"
                onClick={verifyDomain}
                disabled={!canManage || domainPending}
              >
                {domainPending ? <Loader2Icon className="animate-spin" /> : null}
                Verificar DNS
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
