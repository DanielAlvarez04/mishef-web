"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import {
  ChevronDownIcon,
  ClockIcon,
  GalleryVerticalEndIcon,
  MinusIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

import {
  checkOnboardingSlug,
  finishOnboarding,
  updateOnboardingBusiness,
  updateOnboardingBusinessType,
  updateOnboardingCurrency,
  updateOnboardingGoals,
  updateOnboardingProfile,
  updateOnboardingSalon,
  updateOnboardingServiceTypes,
} from "@/app/onboarding/actions"
import { AvailabilityLabel } from "@/components/availability-field"
import { InfoHint } from "@/components/info-hint"
import {
  useSuggestedUsername,
  useUsernameStatus,
} from "@/components/users/username-field"
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { ButtonGroup } from "@/components/ui/button-group"
import { useActionForm } from "@/hooks/use-action-form"
import { CURRENCY_OPTIONS } from "@/lib/currency-config"
import { sameText } from "@/lib/diff"
import { normalizeUsername } from "@/lib/username"
import { cn } from "@/lib/utils"
import {
  Questionnaire,
  QuestionnaireItem,
  QuestionnaireTitle,
  QuestionnaireChoices,
  QuestionnaireChoice,
  QuestionnaireActions,
  QuestionnairePrevious,
  QuestionnaireSkip,
  QuestionnaireNext,
  QuestionnaireSubmit,
  QuestionnaireError,
} from "@/components/ui/questionnaire"
import { Confetti } from "./confetti"

interface BusinessTypeGroup {
  label: string
  options: readonly string[]
}

const BUSINESS_TYPE_GROUPS: readonly BusinessTypeGroup[] = [
  {
    label: "Restaurantes y establecimientos de servicio",
    options: [
      "Restaurante",
      "Taquería",
      "Fonda",
      "Cocina económica",
      "Comida rápida",
      "Pizzería",
      "Marisquería",
      "Antojería",
      "Hamburguesería",
      "Restaurante de comida para llevar",
      "Restaurante de especialidad",
    ],
  },
  {
    label: "Cafés, bebidas y bares",
    options: [
      "Cafetería",
      "Bar",
      "Cervecería",
      "Cantina",
      "Heladería",
      "Nevería",
      "Juguería",
      "Crepería",
    ],
  },
  {
    label: "Panadería y repostería",
    options: [
      "Panadería",
      "Pastelería",
      "Repostería",
      "Chocolatería",
      "Donutería",
    ],
  },
  {
    label: "Producción y servicios de alimentos",
    options: [
      "Cocina oculta (Dark Kitchen)",
      "Servicio de catering",
      "Banquetes y eventos",
      "Comedor industrial o institucional",
      "Servicio de comida preparada",
    ],
  },
  {
    label: "Comercio de alimentos",
    options: [
      "Tienda de alimentos y bebidas",
      "Tienda de productos gourmet",
      "Tienda de productos especializados",
    ],
  },
  {
    label: "Otros",
    options: ["Otro"],
  },
] as const

const BUSINESS_TYPE_ALIASES: Record<string, string> = {
  "negocio de catering": "servicio de catering",
  "negocio de alimentos por encargo": "servicio de comida preparada",
}

function normalizeBusinessType(value: string) {
  const normalized = value.trim().toLocaleLowerCase("es")
  return BUSINESS_TYPE_ALIASES[normalized] ?? normalized
}

function businessTypeValue(label: string) {
  return label.toLocaleLowerCase("es")
}

const SERVICE_TYPES = [
  "servicio en mesa",
  "mostrador",
  "para llevar",
  "entrega a domicilio propia",
  "entrega mediante plataformas",
  "venta en línea",
] as const

const GOALS = [
  "control de inventario",
  "cálculo de costos y rentabilidad",
  "compras y proveedores",
  "control de ventas y caja",
  "control de gastos",
  "administración de recetas y producción",
  "reducción de mermas y desperdicios",
  "administración de sucursales",
  "organización del personal",
  "reportes y análisis del negocio",
  "otro",
] as const

const ONBOARDING_ITEMS = [
  { name: "businessType", required: true },
  { name: "business", required: true },
  { name: "salon", required: true },
  { name: "profile", required: true },
  { name: "operation", required: false },
  { name: "welcome", required: false },
] as const

/** Pasos que cuentan en la barra de progreso (la bienvenida no suma). */
const PROGRESS_STEPS: readonly string[] = [
  "businessType",
  "business",
  "salon",
  "profile",
  "operation",
]

/** `Naranja Pimienta` → `naranja-pimienta`. */
function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "mi-negocio"
  )
}

type SlugStatus =
  | { state: "idle" | "checking" }
  | { state: "available" | "taken" | "invalid" | "current"; message: string }
  | { state: "error"; message: string }

/** `daniel@pimientanaranja.com` → `daniel`. */
function localPart(value: string): string {
  return value.split("@")[0]?.trim() ?? ""
}

/**
 * Separa el nombre de la cuenta en nombre de pila y apellidos.
 *
 * Conserva mayúsculas y acentos porque se muestra en los campos editables.
 */
function splitDisplayName(name: string): { first: string; surname: string } {
  const words = name.trim().split(/\s+/).filter(Boolean)

  return { first: words[0] ?? "", surname: words.slice(1).join(" ") }
}

export function OnboardingFlow({
  initialBusinessName,
  initialBusinessType,
  initialName,
  initialUsername,
  initialSlug,
  initialOnboarded,
  initialBranchName,
  initialCurrency,
  initialServiceTypes,
  initialGoals,
  initialZones,
  currentUsername,
  tenantDomain,
}: {
  initialBusinessName: string
  initialBusinessType: string
  initialName: string
  initialUsername: string
  initialSlug: string
  /** `true` si el asistente ya se completó antes (se repite como ajustes). */
  initialOnboarded: boolean
  /** Nombre de la sucursal existente; vacío en el primer alta. */
  initialBranchName: string
  /** Moneda configurada; MXN si la organización aún no eligió otra. */
  initialCurrency: string
  initialServiceTypes: string[]
  initialGoals: string[]
  /** Zonas existentes, si el asistente se repite. */
  initialZones: Array<{ id: string; name: string; tables: number }>
  currentUsername: string | null
  tenantDomain: string
}) {
  const router = useRouter()
  const questionnaireRef = React.useRef<HTMLFormElement>(null)

  // State
  const [businessType, setBusinessType] = useState(() =>
    normalizeBusinessType(initialBusinessType)
  )
  const [openBusinessGroup, setOpenBusinessGroup] = useState(() => {
    const current = normalizeBusinessType(initialBusinessType)
    const match = BUSINESS_TYPE_GROUPS.find((group) =>
      group.options.some((option) => businessTypeValue(option) === current)
    )

    return match?.label ?? BUSINESS_TYPE_GROUPS[0]?.label ?? ""
  })
  const [businessName, setBusinessName] = useState(initialBusinessName)
  // La dirección se sugiere con el nombre real del negocio. El slug aleatorio
  // del registro (`pending-…` o `nombre-abcdef`) es solo un placeholder.
  const generatedSlug =
    !initialSlug ||
    /^pending-[0-9a-f]{16}$/.test(initialSlug) ||
    /-[0-9a-f]{6}$/.test(initialSlug)
  const autoSlug = !initialOnboarded && generatedSlug
  const [slugOverride, setSlugOverride] = useState<string | null>(null)
  const slug =
    slugOverride ?? (autoSlug ? slugify(businessName) : initialSlug)
  const savedSlug = initialSlug
  const [remoteSlug, setRemoteSlug] = useState<{
    slug: string
    status: SlugStatus
  } | null>(null)
  const [branchName, setBranchName] = useState(initialBranchName)

  const [zones, setZones] = useState<
    Array<{ id?: string; name: string; tables: string }>
  >(() =>
    initialZones.length > 0
      ? initialZones.map((zone) => ({
          id: zone.id,
          name: zone.name,
          tables: String(zone.tables),
        }))
      : [{ name: "Salón", tables: "4" }]
  )

  const accountName = splitDisplayName(initialName)
  const [firstName, setFirstName] = useState(accountName.first)
  const [lastName, setLastName] = useState(accountName.surname)
  // El username es local al negocio: no lleva dominio. Mientras no se edite a
  // mano, se recalcula con el nombre y apellido, igual que en /users.
  const [manualLocal, setManualLocal] = useState<string | null>(null)
  const initialLocal = localPart(initialUsername)
  const suggestion = useSuggestedUsername(`${firstName} ${lastName}`, {
    enabled: manualLocal === null,
    resetKey: businessName,
  })
  const suggestedLocal = suggestion ? localPart(suggestion) : ""
  const local = manualLocal ?? (suggestedLocal || initialLocal)
  // El usuario ya no incluye dominio: el correo es el identificador y el
  // subdominio resuelve el negocio.
  const username = local
  const usernameStatus = useUsernameStatus(username, { currentUsername })

  const [serviceTypes, setServiceTypes] = useState<string[]>(
    initialServiceTypes
  )
  const [goals, setGoals] = useState<string[]>(initialGoals)
  const [currency, setCurrency] = useState(initialCurrency || "MXN")
  /** Última moneda confirmada por la API (evita repeticiones al avanzar). */
  const [savedCurrency, setSavedCurrency] = useState(initialCurrency || "MXN")
  const [currentStep, setCurrentStep] = useState("businessType")
  const progressIndex = PROGRESS_STEPS.indexOf(currentStep)
  const inProgress = progressIndex >= 0

  // Disponibilidad del subdominio con debounce. El estado inmediato se deriva
  // en el render; el efecto solo guarda el resultado remoto.
  const slugImmediate: SlugStatus = !slug
    ? { state: "idle" }
    : slug === savedSlug
      ? { state: "current", message: "Es la dirección actual" }
      : slug.length < 3 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
        ? {
            state: "invalid",
            message: "Solo minúsculas, números y guiones (3–32).",
          }
        : { state: "checking" }

  React.useEffect(() => {
    if (slugImmediate.state !== "checking") return

    let cancelled = false

    const timer = setTimeout(async () => {
      const result = await checkOnboardingSlug(slug)
      if (cancelled) return

      const status: SlugStatus =
        !result.ok || !result.data
          ? { state: "error", message: "No pudimos verificar la dirección." }
          : result.data.available
            ? { state: "available", message: "Disponible" }
            : result.data.reason === "taken"
              ? { state: "taken", message: "Ya está en uso" }
              : {
                  state: "invalid",
                  message: "Dirección no válida o reservada",
                }

      setRemoteSlug({ slug, status })
    }, 400)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [slug, slugImmediate.state])

  const slugStatus: SlugStatus =
    slugImmediate.state === "checking"
      ? remoteSlug?.slug === slug
        ? remoteSlug.status
        : { state: "checking" }
      : slugImmediate

  // Forms
  const businessTypeForm = useActionForm(() => {})
  const businessForm = useActionForm(() => {})
  const salonForm = useActionForm<{
    zones: Array<{ id: string; name: string; tables: number }>
  }>((result) => {
    if (result.data?.zones) {
      setZones(
        result.data.zones.map((zone) => ({
          id: zone.id,
          name: zone.name,
          tables: String(zone.tables),
        }))
      )
    }
  })
  const currencyForm = useActionForm(() => {})
  const profileForm = useActionForm(() => {})
  const serviceTypesForm = useActionForm(() => {})
  const goalsForm = useActionForm(() => {})
  const finishForm = useActionForm<{ redirectTo: string }>((result) => {
    const target = result.data?.redirectTo
    if (target) {
      window.location.assign(target)
      return
    }
    router.push("/dashboard?tour=primer-articulo")
    router.refresh()
  })

  const handleBusinessTypeSubmit = () => {
    const fd = new FormData()
    fd.append("businessType", businessType)
    return businessTypeForm.run(() => updateOnboardingBusinessType(fd))
  }

  const handleBusinessSubmit = async () => {
    if (
      !slug ||
      (slugStatus.state !== "available" && slugStatus.state !== "current")
    ) {
      return false
    }

    const fd = new FormData()
    fd.append("name", businessName)
    fd.append("branchName", branchName)

    const saved = await businessForm.run(() => updateOnboardingBusiness(fd))
    if (!saved) return false

    if (sameText(savedCurrency, currency)) return true

    const currencyFd = new FormData()
    currencyFd.append("currency", currency)

    return currencyForm.run(async () => {
      const result = await updateOnboardingCurrency(currencyFd)
      if (result.ok) setSavedCurrency(currency)
      return result
    })
  }

  const zonesValid =
    zones.length > 0 &&
    zones.every((zone) => {
      const tables = Number(zone.tables)

      return (
        zone.name.trim().length > 0 &&
        Number.isInteger(tables) &&
        tables >= 1 &&
        tables <= 100
      )
    })

  const addZone = () => {
    setZones((previous) =>
      previous.length >= 10
        ? previous
        : [
            ...previous,
            {
              name:
                previous.length === 0 ? "Salón" : `Piso ${previous.length + 1}`,
              tables: "4",
            },
          ]
    )
  }

  const removeZone = (index: number) => {
    setZones((previous) =>
      previous.length <= 1
        ? previous
        : previous.filter((_, position) => position !== index)
    )
  }

  const updateZone = (
    index: number,
    field: "name" | "tables",
    value: string
  ) => {
    setZones((previous) =>
      previous.map((zone, position) =>
        position === index ? { ...zone, [field]: value } : zone
      )
    )
  }

  const stepZoneTables = (index: number, delta: number) => {
    setZones((previous) =>
      previous.map((zone, position) => {
        if (position !== index) return zone

        const parsed = Number(zone.tables)
        const current = Number.isFinite(parsed) ? Math.round(parsed) : 1

        return {
          ...zone,
          tables: String(Math.min(100, Math.max(1, current + delta))),
        }
      })
    )
  }

  const handleSalonSubmit = () => {
    return salonForm.run(() =>
      updateOnboardingSalon(
        zones.map((zone) => ({
          id: zone.id,
          name: zone.name.trim(),
          tables: Number(zone.tables),
        }))
      )
    )
  }

  const handleProfileSubmit = () => {
    const fd = new FormData()
    fd.append("firstName", firstName)
    fd.append("lastName", lastName)
    fd.append("username", username)
    return profileForm.run(() => updateOnboardingProfile(fd))
  }

  const handleOperationSubmit = async () => {
    const serviceFd = new FormData()
    serviceFd.append("serviceTypes", serviceTypes.join(","))

    const savedServices = await serviceTypesForm.run(() =>
      updateOnboardingServiceTypes(serviceFd)
    )
    if (!savedServices) return false

    const goalsFd = new FormData()
    goalsFd.append("goals", goals.join(","))

    return goalsForm.run(() => updateOnboardingGoals(goalsFd))
  }

  const handleFinishSubmit = () => {
    return finishForm.run(() =>
      finishOnboarding(slug, branchName)
    )
  }

  const toggleServiceType = (value: string) => {
    setServiceTypes((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    )
  }

  const allServiceTypesSelected = SERVICE_TYPES.every((type) =>
    serviceTypes.includes(type)
  )
  const toggleAllServiceTypes = () => {
    setServiceTypes(allServiceTypesSelected ? [] : [...SERVICE_TYPES])
  }

  const toggleGoal = (value: string) => {
    setGoals((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    )
  }

  const allGoalsSelected = GOALS.every((goal) => goals.includes(goal))
  const toggleAllGoals = () => {
    setGoals(allGoalsSelected ? [] : [...GOALS])
  }

  return (
    <>
      {currentStep === "welcome" ? <Confetti /> : null}
      <Questionnaire
        ref={questionnaireRef}
        defaultItem="businessType"
        items={ONBOARDING_ITEMS}
        onItemChange={setCurrentStep}
        className="relative h-svh overflow-y-auto bg-gradient-to-br from-primary/10 via-background to-secondary/25"
      >
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,var(--primary),transparent_45%)] opacity-10" />

      <Link
        href="/"
        className="absolute top-6 left-6 flex items-center gap-2 text-sm font-medium"
        aria-label="Mishef"
      >
        <span className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <GalleryVerticalEndIcon className="size-4" />
        </span>
        Mishef
      </Link>

      <div className="flex min-h-full items-center justify-center p-4 md:p-8">
        <div className="w-full max-w-3xl">
        {inProgress ? (
          <div className="mb-8 w-full">
            <div className="mb-2 flex gap-1.5" aria-hidden="true">
              {PROGRESS_STEPS.map((step, index) => (
                <span
                  key={step}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    index < progressIndex ? "bg-primary" : "bg-muted"
                  )}
                />
              ))}
            </div>
            <span>
              Paso {progressIndex + 1} de {PROGRESS_STEPS.length}
            </span>
          </div>
        ) : null}

        {/* Paso 1: Tipo de negocio */}
        <QuestionnaireItem name="businessType" required>
          <div className="flex flex-col gap-6">
            <QuestionnaireTitle>¿Cuál es el tipo de tu negocio?</QuestionnaireTitle>
            <div className="flex flex-col gap-3">
              {BUSINESS_TYPE_GROUPS.map((group, groupIndex) => {
                const open = openBusinessGroup === group.label
                const selected = group.options.find(
                  (option) => businessTypeValue(option) === businessType
                )

                return (
                  <section
                    key={group.label}
                    className="overflow-hidden rounded-lg border"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenBusinessGroup(open ? "" : group.label)
                      }
                      aria-expanded={open}
                      aria-controls={`business-group-${groupIndex}`}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 px-3 py-3 text-left transition-colors hover:bg-accent",
                        open && "bg-accent/60"
                      )}
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-sm font-semibold">
                          {group.label}
                        </span>
                        {!open && selected ? (
                          <span className="truncate text-xs font-medium text-primary">
                            {selected}
                          </span>
                        ) : null}
                      </span>
                      <ChevronDownIcon
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground transition-transform",
                          open && "rotate-180"
                        )}
                      />
                    </button>

                    {open ? (
                      <div
                        id={`business-group-${groupIndex}`}
                        className="border-t p-3"
                      >
                        <QuestionnaireChoices>
                          {group.options.map((option) => {
                            const value = businessTypeValue(option)

                            return (
                              <QuestionnaireChoice
                                key={value}
                                value={value}
                                name="businessType"
                                checked={businessType === value}
                                onChange={setBusinessType}
                              >
                                {option}
                              </QuestionnaireChoice>
                            )
                          })}
                        </QuestionnaireChoices>
                      </div>
                    ) : null}
                  </section>
                )
              })}
            </div>
            <QuestionnaireError>{businessTypeForm.error}</QuestionnaireError>
            <QuestionnaireActions>
              <QuestionnaireNext onClick={handleBusinessTypeSubmit}>Continuar</QuestionnaireNext>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>

        {/* Paso 2: Datos del negocio */}
        <QuestionnaireItem name="business" required>
          <div className="flex flex-col gap-6">
            <QuestionnaireTitle>Datos de tu negocio</QuestionnaireTitle>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="business-name">
                  Nombre del negocio <span className="text-destructive">*</span>
                  <InfoHint text="Puedes cambiarlo después desde Configuración → Negocio." />
                </FieldLabel>
                <Input
                  id="business-name"
                  name="name"
                  autoComplete="organization"
                  maxLength={80}
                  placeholder="Café Central"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  autoFocus
                  required
                  className="text-base py-2.5"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="branch-name">
                  Nombre de tu primera sucursal{" "}
                  <span className="text-destructive">*</span>
                  <InfoHint text="Se usa en reportes y configuración. Si solo tienes una sucursal, no aparece en el menú lateral." />
                </FieldLabel>
                <Input
                  id="branch-name"
                  name="branchName"
                  maxLength={80}
                  placeholder="Centro"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  required
                  className="text-base py-2.5"
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="business-slug">
                Dirección
                <InfoHint text="Después de guardarla, solo podrás cambiar la dirección una vez desde Configuración." />
              </FieldLabel>
              <div className="flex items-center gap-2">
                <Input
                  id="business-slug"
                  name="slug"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={32}
                  placeholder="mi-cafeteria"
                  value={slug}
                  onChange={(event) => {
                    setSlugOverride(
                      event.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]+/g, "-")
                        .replace(/-+/g, "-")
                        .replace(/^-+/, "")
                        .slice(0, 32)
                    )
                  }}
                  className="text-base py-2.5"
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  .{tenantDomain}
                </span>
              </div>
              <FieldDescription>
                Solo minúsculas, números y guiones.
              </FieldDescription>
              {slugStatus.state === "checking" ? (
                <p className="text-xs text-muted-foreground">Verificando…</p>
              ) : slugStatus.state === "available" ||
                slugStatus.state === "current" ? (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {slugStatus.message}
                </p>
              ) : slugStatus.state === "taken" ||
                slugStatus.state === "invalid" ||
                slugStatus.state === "error" ? (
                <p className="text-xs text-destructive">
                  {slugStatus.message}
                </p>
              ) : null}
            </Field>

            <Field>
              <FieldLabel>Moneda</FieldLabel>
              <div
                role="radiogroup"
                aria-label="Moneda"
                className="grid grid-cols-2 gap-2"
              >
                {CURRENCY_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={currency === option.value}
                    onClick={() => setCurrency(option.value)}
                    className={cn(
                      "flex min-h-11 items-center justify-center rounded-lg border px-3 py-2 text-center text-sm font-medium transition-colors",
                      currency === option.value
                        ? "border-primary bg-primary/5 text-primary"
                        : "border-border hover:bg-accent"
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <FieldDescription>
                La usarás en precios, cobros y reportes.
              </FieldDescription>
            </Field>

            <QuestionnaireError>
              {businessForm.error ?? currencyForm.error}
            </QuestionnaireError>
            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireNext
                onClick={handleBusinessSubmit}
                disabled={
                  businessName.trim().length < 2 ||
                  branchName.trim().length < 2 ||
                  !slug ||
                  (slugStatus.state !== "available" &&
                    slugStatus.state !== "current")
                }
              >
                Continuar
              </QuestionnaireNext>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>

        {/* Paso 3: Salón y mesas */}
        <QuestionnaireItem name="salon" required>
          <div className="flex flex-col gap-6">
            <QuestionnaireTitle>
              ¿Cómo está organizado tu salón?
            </QuestionnaireTitle>
            <p className="text-center text-base text-muted-foreground">
              Dinos cuántas zonas o pisos tienes y cuántas mesas hay en cada uno.
              <br />
              Podrás ajustar el plano después.
            </p>

            <div className="flex flex-col gap-3">
              {zones.map((zone, index) => (
                <div
                  key={index}
                  className="grid grid-cols-[minmax(0,1fr)_7rem_auto] items-end gap-2"
                >
                  <Field>
                    <FieldLabel htmlFor={`salon-zone-${index}`}>
                      Zona {index + 1}
                    </FieldLabel>
                    <Input
                      id={`salon-zone-${index}`}
                      value={zone.name}
                      onChange={(event) =>
                        updateZone(index, "name", event.target.value)
                      }
                      placeholder={index === 0 ? "Salón" : "Terraza"}
                      maxLength={40}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`salon-tables-${index}`}>
                      Mesas
                    </FieldLabel>
                    <ButtonGroup
                      aria-label={`Mesas de la zona ${index + 1}`}
                      className="w-full"
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Quitar una mesa a la zona ${index + 1}`}
                        disabled={Number(zone.tables) <= 1}
                        onClick={() => stepZoneTables(index, -1)}
                      >
                        <MinusIcon />
                      </Button>
                      <Input
                        id={`salon-tables-${index}`}
                        type="number"
                        min={1}
                        max={100}
                        value={zone.tables}
                        onChange={(event) =>
                          updateZone(index, "tables", event.target.value)
                        }
                        className="h-8 min-w-0 flex-1 text-center tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Agregar una mesa a la zona ${index + 1}`}
                        disabled={Number(zone.tables) >= 100}
                        onClick={() => stepZoneTables(index, 1)}
                      >
                        <PlusIcon />
                      </Button>
                    </ButtonGroup>
                  </Field>
                  {zones.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeZone(index)}
                      aria-label={`Quitar zona ${index + 1}`}
                    >
                      <Trash2Icon />
                    </Button>
                  ) : (
                    <span className="hidden sm:block" />
                  )}
                </div>
              ))}

              {zones.length < 10 ? (
                <Button
                  type="button"
                  variant="outline"
                  className="w-fit"
                  onClick={addZone}
                >
                  <PlusIcon />
                  Agregar zona
                </Button>
              ) : null}
            </div>

            {!zonesValid ? (
              <p className="text-sm text-destructive">
                Cada zona necesita un nombre y al menos una mesa (máximo 100).
              </p>
            ) : null}
            <QuestionnaireError>{salonForm.error}</QuestionnaireError>

            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireNext
                onClick={handleSalonSubmit}
                disabled={!zonesValid}
              >
                Continuar
              </QuestionnaireNext>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>

        {/* Paso 4: Datos del usuario */}
        <QuestionnaireItem name="profile" required>
          <div className="flex flex-col gap-6">
            <QuestionnaireTitle>Cuéntanos de ti</QuestionnaireTitle>

            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="owner-firstname">Nombre</FieldLabel>
                <Input
                  id="owner-firstname"
                  name="firstName"
                  autoComplete="given-name"
                  maxLength={80}
                  placeholder="Ana"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoFocus
                  required
                  className="text-lg py-3"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="owner-lastname">Apellido</FieldLabel>
                <Input
                  id="owner-lastname"
                  name="lastName"
                  autoComplete="family-name"
                  maxLength={80}
                  placeholder="Pérez"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                  className="text-lg py-3"
                />
              </Field>
              <Field>
                <AvailabilityLabel
                  htmlFor="owner-username"
                  label="Usuario"
                  status={usernameStatus}
                />
                <Input
                  id="owner-username"
                  name="username"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={32}
                  placeholder="daniel"
                  value={local}
                  onChange={(e) =>
                    setManualLocal(
                      normalizeUsername(localPart(e.target.value))
                    )
                  }
                  required
                  className="text-lg py-3"
                />
              </Field>
            </div>
            <p className="text-sm text-muted-foreground">
              Tu usuario es un identificador interno. Para entrar siempre usarás
              tu correo.
            </p>

            <QuestionnaireError>{profileForm.error}</QuestionnaireError>
            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireNext onClick={handleProfileSubmit}>Continuar</QuestionnaireNext>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>

        {/* Paso 5: Cómo trabajas */}
        <QuestionnaireItem name="operation" required={false}>
          <div className="flex flex-col gap-6">
            <QuestionnaireTitle>¿Cómo trabajas?</QuestionnaireTitle>
            <p className="text-base text-muted-foreground text-center">
              Selecciona todo lo que aplique. Puedes omitir este paso por
              ahora.
            </p>

            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold">Tipo de servicio</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={toggleAllServiceTypes}
                >
                  {allServiceTypesSelected
                    ? "Quitar selección"
                    : "Seleccionar todo"}
                </Button>
              </div>
              <QuestionnaireChoices multiple>
                {SERVICE_TYPES.map((type) => (
                  <QuestionnaireChoice
                    key={type}
                    value={type}
                    name="serviceTypes"
                    type="checkbox"
                    checked={serviceTypes.includes(type)}
                    onChange={toggleServiceType}
                  >
                    {type}
                  </QuestionnaireChoice>
                ))}
              </QuestionnaireChoices>
            </section>

            <section className="flex flex-col gap-3 border-t pt-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold">Objetivos</h3>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={toggleAllGoals}
                >
                  {allGoalsSelected ? "Quitar selección" : "Seleccionar todo"}
                </Button>
              </div>
              <QuestionnaireChoices multiple>
                {GOALS.map((goal) => (
                  <QuestionnaireChoice
                    key={goal}
                    value={goal}
                    name="goals"
                    type="checkbox"
                    checked={goals.includes(goal)}
                    onChange={toggleGoal}
                  >
                    {goal}
                  </QuestionnaireChoice>
                ))}
              </QuestionnaireChoices>
            </section>

            <QuestionnaireError>
              {serviceTypesForm.error ?? goalsForm.error}
            </QuestionnaireError>

            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireSkip />
              <QuestionnaireNext onClick={handleOperationSubmit}>
                Continuar
              </QuestionnaireNext>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>

        {/* Paso 6: Bienvenida */}
        <QuestionnaireItem name="welcome" required={false}>
          <div className="flex flex-col gap-6 text-center">
            <QuestionnaireTitle>¡Todo listo!</QuestionnaireTitle>

            <div className="flex items-center justify-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-6 py-4 text-base text-emerald-800 dark:text-emerald-300">
              <SparklesIcon className="size-5 shrink-0" />
              <p>
                Te damos la bienvenida a{" "}
                <span className="font-medium">
                  {businessName.trim() || "tu negocio"}
                </span>
                .
              </p>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-sky-500/40 bg-sky-500/10 px-5 py-4 text-left text-sm">
              <ClockIcon className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400" />
              <div className="flex flex-col gap-1">
                <p className="font-medium">Modo práctica activo por 48 horas</p>
                <p className="text-muted-foreground">
                  Durante las próximas 48 horas tus pruebas no contarán en los
                  reportes de operación. Puedes desactivarlo antes en
                  Configuración → Negocio.
                </p>
              </div>
            </div>

            <QuestionnaireError>{finishForm.error}</QuestionnaireError>
            <QuestionnaireActions>
              <QuestionnairePrevious />
              <QuestionnaireSubmit
                onClick={handleFinishSubmit}
                disabled={finishForm.pending}
              >
                Ir al panel
              </QuestionnaireSubmit>
            </QuestionnaireActions>
          </div>
        </QuestionnaireItem>
        </div>
      </div>
      </Questionnaire>
    </>
  )
}