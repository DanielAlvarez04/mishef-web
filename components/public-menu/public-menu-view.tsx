"use client"

import * as React from "react"
import Script from "next/script"
import { useRouter } from "next/navigation"
import {
  ArrowLeftIcon,
  BanknoteIcon,
  BikeIcon,
  CheckIcon,
  LandmarkIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  Loader2Icon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  StoreIcon,
  TagIcon,
  Trash2Icon,
  UtensilsIcon,
  XIcon,
} from "lucide-react"
import { toast } from "sonner"

import { MishefLogo } from "@/components/brand/mishef-logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { LEGAL } from "@/lib/legal"
import type {
  PublicMenuItem,
  PublicMenuItemDetail,
  PublicMenuResponse,
} from "@/lib/public-menu"

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

/** Badge de descuento: rojo pleno y padding vertical pequeño. */
const DISCOUNT_BADGE_CLASS =
  "h-auto border-transparent bg-red-600 px-1.5 py-0.5 text-[10px] text-white hover:bg-red-600 dark:bg-red-600 dark:text-white"

interface CartLine {
  key: string
  itemId: string
  name: string
  imageUrl: string | null
  unitPrice: number
  quantity: number
  variantId?: string
  options?: Array<{ itemOptionValueId: string; comboComponentId?: string }>
  extras?: Array<{ extraId: string; quantity?: number }>
  notes?: string
}

type OrderMode = "PICKUP" | "DELIVERY"
type PaymentMethod = "STORE" | "ONLINE" | "TRANSFER"

/** Clave estable de una tarjeta: artículo + presentación. */
function menuCardKey(item: Pick<PublicMenuItem, "id" | "variantId">) {
  return `${item.id}:${item.variantId ?? ""}`
}

interface PublicMenuViewProps {
  data: PublicMenuResponse
  tableNumber?: string | null
  tableToken?: string | null
  orderingEnabled?: boolean
}

export function PublicMenuView({
  data,
  tableNumber,
  tableToken,
  orderingEnabled = false,
}: PublicMenuViewProps) {
  const router = useRouter()
  const [query, setQuery] = React.useState("")
  const [bannerFailed, setBannerFailed] = React.useState(false)
  const [activeSection, setActiveSection] = React.useState<string | null>(null)
  const [selected, setSelected] = React.useState<PublicMenuItem | null>(null)
  const [detail, setDetail] = React.useState<PublicMenuItemDetail | null>(null)
  const [detailLoading, setDetailLoading] = React.useState(false)
  const [quantity, setQuantity] = React.useState(1)
  const [variantId, setVariantId] = React.useState<string | null>(null)
  const [optionValues, setOptionValues] = React.useState<
    Record<string, string[]>
  >({})
  const [extraIds, setExtraIds] = React.useState<string[]>([])
  const [notes, setNotes] = React.useState("")
  const [cart, setCart] = React.useState<CartLine[]>([])
  const [cartOpen, setCartOpen] = React.useState(false)
  const [checkoutOpen, setCheckoutOpen] = React.useState(false)
  const [guestName, setGuestName] = React.useState("")
  const [orderMode, setOrderMode] = React.useState<OrderMode>(
    data.settings.pickupEnabled
      ? "PICKUP"
      : data.settings.deliveryEnabled
        ? "DELIVERY"
        : "PICKUP"
  )
  const [branchId, setBranchId] = React.useState(data.branches[0]?.id ?? "")
  const [deliveryAddress, setDeliveryAddress] = React.useState("")
  const [customerPhone, setCustomerPhone] = React.useState("")
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>(
    tableToken
      ? "STORE"
      : data.onlinePaymentEnabled
        ? "ONLINE"
        : data.settings.transferEnabled
          ? "TRANSFER"
          : "ONLINE"
  )
  const [submitting, setSubmitting] = React.useState(false)

  // Precios, disponibilidad y banner en tiempo real. Si el SSE se cae,
  // EventSource reconecta solo; además refrescamos al volver a la pestaña.
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return
    }

    const slug = data.organization.slug
    const refresh = () => router.refresh()
    const source = new EventSource(
      `/api/public-menu/stream?slug=${encodeURIComponent(slug)}`
    )

    source.onmessage = (message) => {
      try {
        const payload = JSON.parse(message.data) as { type?: string }
        if (payload.type === "menu.updated") refresh()
      } catch {
        refresh()
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh()
    }

    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      source.close()
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [data.organization.slug, router])

  const pickupEnabled = data.settings.pickupEnabled
  const deliveryEnabled = data.settings.deliveryEnabled
  const menuAvailableNow = data.menuAvailableNow ?? true
  const canOrder =
    orderingEnabled &&
    menuAvailableNow &&
    Boolean(tableToken || pickupEnabled || deliveryEnabled)
  const canChooseMode = !tableToken && pickupEnabled && deliveryEnabled
  const onlinePaymentEnabled =
    !tableToken && Boolean(data.onlinePaymentEnabled)

  const normalized = query.trim().toLowerCase()

  // La carta digital muestra un único menú. Si el API devolviera varios por
  // compatibilidad, se usa solo el primero.
  const menu = data.menus[0] ?? null

  const categorySections = React.useMemo(
    () =>
      (menu?.groups ?? []).map((section) => ({
        name: section.name,
        items: section.items,
      })),
    [menu]
  )

  const sections = React.useMemo(() => {
    if (!normalized) return categorySections

    return categorySections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.name.toLowerCase().includes(normalized) ||
            item.description?.toLowerCase().includes(normalized)
        ),
      }))
      .filter((section) => section.items.length > 0)
  }, [categorySections, normalized])

  const sectionRefs = React.useRef(new Map<string, HTMLElement>())
  const tabRefs = React.useRef(new Map<string, HTMLButtonElement>())
  const headerRef = React.useRef<HTMLElement>(null)
  const tabsRef = React.useRef<HTMLElement>(null)
  const scrollGuardRef = React.useRef(false)
  const scrollGuardTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    return () => {
      if (scrollGuardTimerRef.current) {
        window.clearTimeout(scrollGuardTimerRef.current)
      }
    }
  }, [])

  // Scrollspy: la sección visible en la franja superior marca la tab activa.
  React.useEffect(() => {
    if (sections.length === 0) return

    const root = document.querySelector<HTMLElement>("[data-public-scroll]")
    const stickyOffset =
      (headerRef.current?.offsetHeight ?? 56) +
      (tabsRef.current?.offsetHeight ?? 56)
    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const name = (entry.target as HTMLElement).dataset.section
          if (!name) continue
          if (entry.isIntersecting) visible.add(name)
          else visible.delete(name)
        }

        // Mientras un click hace scroll a una categoría, no se marca el paso
        // por las categorías intermedias: solo cuenta el destino elegido.
        if (scrollGuardRef.current) return

        const next = sections.find((section) => visible.has(section.name))
        setActiveSection(next?.name ?? null)
      },
      {
        root,
        rootMargin: `-${stickyOffset}px 0px -55% 0px`,
        threshold: 0,
      }
    )

    for (const section of sections) {
      const element = sectionRefs.current.get(section.name)
      if (element) observer.observe(element)
    }

    return () => observer.disconnect()
  }, [sections])

  // Si la búsqueda deja fuera la sección activa, se resalta la primera que
  // siga visible sin necesidad de sincronizar estado desde un efecto.
  const visibleActiveSection = React.useMemo(() => {
    if (
      activeSection &&
      sections.some((section) => section.name === activeSection)
    ) {
      return activeSection
    }

    return sections[0]?.name ?? null
  }, [activeSection, sections])

  // La tab activa se mantiene visible dentro del carrusel horizontal. Se
  // mueve solo el contenedor de tabs: `scrollIntoView` también desplazaría la
  // página y competiría con el scroll a la sección.
  React.useEffect(() => {
    if (!visibleActiveSection) return

    const tab = tabRefs.current.get(visibleActiveSection)
    const list = tab?.parentElement
    if (!tab || !list) return

    const target =
      tab.getBoundingClientRect().left -
      list.getBoundingClientRect().left +
      list.scrollLeft -
      (list.clientWidth - tab.clientWidth) / 2

    list.scrollTo({ left: Math.max(0, target), behavior: "smooth" })
  }, [visibleActiveSection])

  const scrollToSection = (name: string) => {
    // Se marca primero la tab para que responda aunque el ref aún no exista.
    scrollGuardRef.current = true
    if (scrollGuardTimerRef.current) {
      window.clearTimeout(scrollGuardTimerRef.current)
    }
    scrollGuardTimerRef.current = window.setTimeout(() => {
      scrollGuardRef.current = false
      scrollGuardTimerRef.current = null
    }, 1200)

    setActiveSection(name)

    const element =
      sectionRefs.current.get(name) ??
      document.getElementById(sectionId(name))
    if (!element) return

    const scroller = element.closest<HTMLElement>("[data-public-scroll]")
    const stickyOffset =
      (headerRef.current?.offsetHeight ?? 56) +
      (tabsRef.current?.offsetHeight ?? 56)

    if (scroller) {
      const top =
        element.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        stickyOffset

      scroller.scrollTo({ top, behavior: "smooth" })
    } else {
      element.scrollIntoView({ behavior: "smooth", block: "start" })
    }

    setActiveSection(name)
  }

  const empty = menu === null
  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0)
  const cartTotal = cart.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0
  )
  const quantityByItem = React.useMemo(() => {
    const map = new Map<string, number>()

    for (const line of cart) {
      const key = `${line.itemId}:${line.variantId ?? ""}`
      map.set(key, (map.get(key) ?? 0) + line.quantity)
    }

    return map
  }, [cart])
  const deliveryFee =
    !tableToken && orderMode === "DELIVERY" ? data.settings.deliveryFee : 0
  const checkoutTotal = cartTotal + deliveryFee
  const minOrder = data.settings.minOrder
  const belowMinimum = minOrder > 0 && cartTotal < minOrder
  const featured = data.featured ?? []
  const offers = data.offers ?? []

  const openItem = async (item: PublicMenuItem) => {
    setSelected(item)
    setDetail(null)
    setQuantity(1)
    setVariantId(item.variantId ?? null)
    setOptionValues({})
    setExtraIds([])
    setNotes("")

    if (!item.hasOptions) return

    setDetailLoading(true)
    try {
      const response = await fetch(
        `/api/public-menu/item?itemId=${encodeURIComponent(item.id)}`
      )
      if (!response.ok) {
        toast.error("No se pudo cargar el detalle del artículo")
        return
      }
      const payload = (await response.json()) as {
        item: PublicMenuItemDetail
      }
      setDetail(payload.item)

      if (!item.variantId) {
        const primary =
          payload.item.variants.find((variant) => variant.isPrimary) ??
          payload.item.variants[0]
        setVariantId(primary?.id ?? null)
      }

      const defaults: Record<string, string[]> = {}
      for (const optionGroup of payload.item.optionGroups) {
        const preselected = optionGroup.values
          .filter((value) => value.isDefault)
          .map((value) => value.id)
        if (preselected.length > 0) defaults[optionGroup.id] = preselected
      }
      setOptionValues(defaults)
    } finally {
      setDetailLoading(false)
    }
  }

  const unitPrice = React.useMemo(() => {
    if (!selected) return 0
    if (!detail) return selected.price

    const optionsPrice = detail.optionGroups
      .flatMap((optionGroup) =>
        optionGroup.values.filter((value) =>
          (optionValues[optionGroup.id] ?? []).includes(value.id)
        )
      )
      .reduce((sum, value) => sum + value.priceDelta, 0)
    const extrasPrice = detail.extras
      .filter((extra) => extraIds.includes(extra.id))
      .reduce((sum, extra) => sum + extra.price, 0)

    return selected.price + optionsPrice + extrasPrice
  }, [detail, extraIds, optionValues, selected])

  const itemDescription = selected?.description ?? null
  const itemPrepMinutes = selected?.prepMinutes ?? null

  const validateOptions = () => {
    if (!detail) return true

    for (const optionGroup of detail.optionGroups) {
      const count = (optionValues[optionGroup.id] ?? []).length
      const minimum = optionGroup.isRequired
        ? Math.max(1, optionGroup.minSelect)
        : optionGroup.minSelect

      if (count < minimum) {
        toast.error(`Elige ${minimum} opción(es) en «${optionGroup.name}»`)
        return false
      }
      if (optionGroup.maxSelect && count > optionGroup.maxSelect) {
        toast.error(
          `Máximo ${optionGroup.maxSelect} opción(es) en «${optionGroup.name}»`
        )
        return false
      }
    }

    return true
  }

  const pushLine = (line: CartLine) => {
    setCart((current) => {
      const existing = current.find((row) => row.key === line.key)
      if (existing) {
        return current.map((row) =>
          row.key === line.key
            ? { ...row, quantity: row.quantity + line.quantity }
            : row
        )
      }
      return [...current, line]
    })
  }

  const addToCart = () => {
    if (!selected || !canOrder) return
    if (!validateOptions()) return

    const options = detail
      ? detail.optionGroups.flatMap((optionGroup) =>
          (optionValues[optionGroup.id] ?? []).map((valueId) => ({
            itemOptionValueId: valueId,
          }))
        )
      : []
    const extras = extraIds.map((extraId) => ({ extraId, quantity: 1 }))
    const key = JSON.stringify({
      itemId: selected.id,
      variantId,
      options,
      extras,
      notes: notes.trim(),
    })

    pushLine({
      key,
      itemId: selected.id,
      name: selected.name,
      imageUrl: selected.imageUrl,
      unitPrice,
      quantity,
      variantId: variantId ?? undefined,
      options: options.length > 0 ? options : undefined,
      extras: extras.length > 0 ? extras : undefined,
      notes: notes.trim() || undefined,
    })

    toast.success(`${selected.name} agregado`)
    setSelected(null)
  }

  const changeQuantity = (key: string, delta: number) => {
    setCart((current) =>
      current
        .map((line) =>
          line.key === key
            ? { ...line, quantity: line.quantity + delta }
            : line
        )
        .filter((line) => line.quantity > 0)
    )
  }

  const removeLine = (key: string) => {
    setCart((current) => current.filter((line) => line.key !== key))
  }

  const goToCheckout = () => {
    if (!canOrder) {
      toast.error("La carta no está disponible en este momento")
      return
    }
    if (belowMinimum) {
      toast.error(`El pedido mínimo es $${minOrder.toFixed(2)}`)
      return
    }
    setCartOpen(false)
    setCheckoutOpen(true)
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canOrder) {
      toast.error("La carta no está disponible en este momento")
      return
    }
    if (!tableToken && !branchId) {
      toast.error("Selecciona una sucursal para pedir")
      return
    }
    if (!tableToken && orderMode === "DELIVERY" && !deliveryAddress.trim()) {
      toast.error("Escribe la dirección de entrega")
      return
    }
    if (!customerPhone.trim()) {
      toast.error("Escribe un teléfono de contacto")
      return
    }
    if (!tableToken) {
      if (paymentMethod === "ONLINE" && !onlinePaymentEnabled) {
        toast.error("El pago con Mercado Pago no está disponible")
        return
      }
      if (paymentMethod === "TRANSFER" && !data.settings.transferEnabled) {
        toast.error("La transferencia bancaria no está disponible")
        return
      }
      if (!onlinePaymentEnabled && !data.settings.transferEnabled) {
        toast.error("Este negocio no tiene pagos en línea disponibles")
        return
      }
    }
    if (cart.length === 0 || belowMinimum) return

    const formData = new FormData(event.currentTarget)
    const token = formData.get("cf-turnstile-response")
    const turnstileToken =
      TURNSTILE_SITE_KEY && typeof token === "string" ? token : undefined

    setSubmitting(true)
    try {
      const response = await fetch("/api/public-orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(tableToken
            ? { tableToken }
            : {
                mode: orderMode,
                branchId,
                deliveryAddress:
                  orderMode === "DELIVERY" ? deliveryAddress.trim() : undefined,
                paymentMethod,
              }),
          customerName: guestName.trim() || undefined,
          customerPhone: customerPhone.trim(),
          idempotencyKey: crypto.randomUUID(),
          turnstileToken,
          items: cart.map((line) => ({
            itemId: line.itemId,
            variantId: line.variantId,
            quantity: line.quantity,
            notes: line.notes,
            extras: line.extras,
            options: line.options,
          })),
        }),
      })

      const payload = (await response.json().catch(() => null)) as {
        message?: string
        publicToken?: string
      } | null

      if (!response.ok || !payload?.publicToken) {
        toast.error(payload?.message ?? "No se pudo enviar la comanda")
        return
      }

      if (onlinePaymentEnabled && paymentMethod === "ONLINE") {
        const linkResponse = await fetch(
          `/api/public-orders/${encodeURIComponent(payload.publicToken)}/payment-link`,
          { method: "POST" }
        )
        const linkPayload = (await linkResponse.json().catch(() => null)) as {
          message?: string
          checkoutUrl?: string
        } | null

        if (linkResponse.ok && linkPayload?.checkoutUrl) {
          window.location.assign(linkPayload.checkoutUrl)
          return
        }

        toast.error(
          linkPayload?.message ??
            "El pedido se creó, pero no se pudo generar el link de pago"
        )
      }

      setCart([])
      setCheckoutOpen(false)
      router.push(`/mi/order/${payload.publicToken}`)
    } catch {
      toast.error("No se pudo enviar la comanda. Revisa tu conexión.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col px-4 pb-28">
      <header
        ref={headerRef}
        className="sticky top-0 z-40 -mx-4 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur"
      >
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">
          {data.organization.name}
        </p>
        <div className="relative w-40 shrink-0 sm:w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar producto"
            className="h-10 pl-8 text-base md:text-base"
            aria-label="Buscar producto"
          />
        </div>
      </header>

      <div data-banner className="relative -mx-4">
        <div className="aspect-[3/1] w-full bg-gradient-to-br from-primary/35 via-primary/10 to-card sm:aspect-[4/1]">
          {data.settings.bannerUrl && !bannerFailed ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={data.settings.bannerUrl}
              alt=""
              loading="eager"
              className="size-full object-cover"
              ref={(node) => {
                if (node?.complete && node.naturalWidth === 0) {
                  setBannerFailed(true)
                }
              }}
              onError={() => setBannerFailed(true)}
            />
          ) : null}
        </div>

        <div className="absolute -bottom-10 left-1/2 z-10 -translate-x-1/2">
          <ItemImage
            src={data.organization.logoUrl}
            className="size-20 rounded-full object-cover ring-4 ring-card"
            iconClassName="size-8"
          />
        </div>
      </div>

      <div className="digital-menu-content -mx-4 bg-card px-4 pt-14 pb-6">
        <h1 className="text-center text-xl font-semibold tracking-tight">
          {data.organization.name}
        </h1>

        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span>Envío ${data.settings.deliveryFee.toFixed(2)}</span>
          <span aria-hidden className="opacity-50">
            |
          </span>
          <span>
            {minOrder > 0
              ? `Pedido mínimo $${minOrder.toFixed(2)}`
              : "Sin mínimo"}
          </span>
        </div>

        {data.settings.showAddress && data.organization.address ? (
          <p className="mt-1 text-center text-xs leading-relaxed text-muted-foreground">
            {data.organization.address}
          </p>
        ) : null}

        <div className="mt-4 flex justify-center">
          {tableNumber ? (
            <Badge variant="secondary">Mesa {tableNumber}</Badge>
          ) : canChooseMode ? (
            <div className="grid w-full max-w-xs grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              <button
                type="button"
                onClick={() => setOrderMode("PICKUP")}
                className={
                  orderMode === "PICKUP"
                    ? "rounded-lg bg-background px-3 py-2 text-sm font-medium shadow-sm"
                    : "rounded-lg px-3 py-2 text-sm text-muted-foreground"
                }
              >
                Para llevar
              </button>
              <button
                type="button"
                onClick={() => setOrderMode("DELIVERY")}
                className={
                  orderMode === "DELIVERY"
                    ? "rounded-lg bg-background px-3 py-2 text-sm font-medium shadow-sm"
                    : "rounded-lg px-3 py-2 text-sm text-muted-foreground"
                }
              >
                A domicilio
              </button>
            </div>
          ) : pickupEnabled || deliveryEnabled ? (
            <Badge variant="secondary">
              {deliveryEnabled ? "Entrega a domicilio" : "Para llevar"}
            </Badge>
          ) : null}
        </div>

        {!empty && !menuAvailableNow ? (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-center text-sm text-amber-700 dark:text-amber-300">
            La carta está fuera de horario. No se pueden hacer pedidos en este
            momento.
          </div>
        ) : null}

        {empty ? (
          <div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {data.message ??
              "Este negocio todavía no publicó su menú digital."}
          </div>
        ) : (
          <>
            {sections.length > 0 ? (
              <nav
                ref={tabsRef}
                className="sticky top-14 z-30 -mx-4 mt-5 bg-card/95 backdrop-blur"
              >
                <div>
                  <div
                    role="tablist"
                    aria-label="Categorías"
                    className="no-scrollbar inline-flex w-full items-center justify-start gap-0.5 overflow-x-auto bg-muted p-1.5 text-muted-foreground"
                  >
                    {sections.map((section) => {
                      const active = visibleActiveSection === section.name

                      return (
                        <button
                          key={section.name}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          ref={(node) => {
                            if (node) tabRefs.current.set(section.name, node)
                            else tabRefs.current.delete(section.name)
                          }}
                          onClick={() => scrollToSection(section.name)}
                          className={
                            active
                              ? "h-8 shrink-0 rounded-md bg-background px-2 text-sm font-medium text-foreground shadow-sm"
                              : "h-8 shrink-0 rounded-md px-2 text-sm font-medium text-foreground/60 transition-colors hover:text-foreground"
                          }
                        >
                          {section.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </nav>
            ) : null}

            {featured.length > 0 ? (
              <section className="py-2">
                <SectionTitle title="Artículos destacados" />
                <div className="-mx-4 mt-3 overflow-x-auto pl-4 no-scrollbar">
                  <div className="flex gap-3 pb-2">
                    {featured.map((item) => (
                      <FeaturedCard
                        key={menuCardKey(item)}
                        item={item}
                        count={quantityByItem.get(menuCardKey(item)) ?? 0}
                        onOpen={openItem}
                        canOrder={canOrder}
                        disabled={!menuAvailableNow}
                      />
                    ))}
                  </div>
                </div>
              </section>
            ) : null}

            {offers.length > 0 ? (
              <>
                {featured.length > 0 ? (
                  <div className="-mx-4 my-2 h-1 bg-muted" />
                ) : null}
                <section className="py-2">
                  <SectionTitle
                    title="Ofertas"
                    icon={<TagIcon className="size-4 text-primary" />}
                  />
                  <div className="mt-3 flex flex-col gap-2">
                    {offers.map((item, index) => (
                      <React.Fragment key={menuCardKey(item)}>
                        <ArticleGeneralCard
                          item={item}
                          count={quantityByItem.get(menuCardKey(item)) ?? 0}
                          onOpen={openItem}
                          canOrder={canOrder}
                        />
                        {index < offers.length - 1 ? (
                          <Separator className="h-0.5! bg-muted" />
                        ) : null}
                      </React.Fragment>
                    ))}
                  </div>
                </section>
              </>
            ) : null}

            {normalized && sections.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                No encontramos artículos con esa búsqueda.
              </div>
            ) : null}

            {sections.map((section, index) => (
              <React.Fragment key={section.name}>
                {featured.length > 0 || offers.length > 0 || index > 0 ? (
                  <div className="-mx-4 my-2 h-1 bg-muted" />
                ) : null}
                <section
                  id={sectionId(section.name)}
                  data-section={section.name}
                  ref={(node) => {
                    if (node) sectionRefs.current.set(section.name, node)
                    else sectionRefs.current.delete(section.name)
                  }}
                  className="scroll-mt-28 py-2"
                >
                  <h2 className="text-xl font-bold tracking-tight">
                    {section.name}
                  </h2>
                  <div className="mt-3 flex flex-col gap-2.5">
                    {section.items.map((item, itemIndex) => (
                      <React.Fragment key={menuCardKey(item)}>
                        <ArticleGeneralCard
                          item={item}
                          count={quantityByItem.get(menuCardKey(item)) ?? 0}
                          onOpen={openItem}
                          canOrder={canOrder}
                        />
                        {itemIndex < section.items.length - 1 ? (
                          <Separator className="h-0.5! bg-muted" />
                        ) : null}
                      </React.Fragment>
                    ))}
                  </div>
                </section>
              </React.Fragment>
            ))}
          </>
        )}
      </div>

      <footer className="mt-8 flex flex-col items-center gap-3 px-4 pb-6 text-center text-xs text-muted-foreground">
        <a
          href="https://mishef.co"
          target="_blank"
          rel="noreferrer"
          aria-label="Mishef"
        >
          <MishefLogo className="h-6" />
        </a>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <a
            href="/privacy"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Aviso de privacidad
          </a>
          <a
            href="/terms"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            Términos y condiciones
          </a>
        </div>
        <div className="flex flex-col gap-1">
          <span>
            Precios en {data.organization.currency},{" "}
            {data.organization.pricesIncludeTax === false
              ? "sin impuesto; el impuesto se agrega al pagar."
              : "IVA incluido."}
          </span>
          {data.settings.footerMessage ? (
            <span>{data.settings.footerMessage}</span>
          ) : null}
          <span>
            © {new Date().getFullYear()} {LEGAL.company}
          </span>
        </div>
      </footer>

      {canOrder && cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-3xl items-center gap-3 border-t bg-background/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
          <Button
            type="button"
            size="lg"
            className="h-auto flex-1 justify-between py-4 text-lg font-semibold"
            onClick={() => setCartOpen(true)}
          >
            <span className="flex items-center gap-2">
              <ShoppingBagIcon />
              Ver pedido
            </span>
            <span className="tabular-nums">
              {cartCount} · ${checkoutTotal.toFixed(2)}
            </span>
          </Button>
        </div>
      ) : null}

      <Sheet
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null)
        }}
      >
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="no-scrollbar h-svh max-h-none overflow-y-auto p-0 data-[side=bottom]:h-svh"
        >
          {selected ? (
            <div className="relative mx-auto flex min-h-svh w-full max-w-3xl flex-col">
              <SheetTitle className="sr-only">{selected.name}</SheetTitle>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Cerrar"
                className="fixed left-4 top-4 z-20 flex size-9 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md backdrop-blur transition-colors hover:bg-background"
              >
                <XIcon className="size-5" />
              </button>

              {selected.imageUrl ? (
                <ItemImage
                  src={selected.imageUrl}
                  className="h-52 w-full object-cover"
                  iconClassName="size-8"
                />
              ) : (
                <div className="h-16" />
              )}

              <div className="flex flex-1 flex-col gap-5 p-5 pb-28">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-col gap-0">
                    <h2 className="text-2xl font-semibold tracking-tight">
                      {selected.name}
                    </h2>
                    <Price item={selected} large />
                  </div>

                  {itemDescription ? (
                    <p className="text-[13px] leading-[1.4] text-foreground">
                      {itemDescription}
                    </p>
                  ) : null}

                  {canOrder && !selected.isSoldOut ? (
                    <div className="flex w-fit items-center gap-1 rounded-full border p-1">
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        onClick={() =>
                          setQuantity((value) => Math.max(1, value - 1))
                        }
                        aria-label="Quitar una unidad"
                      >
                        <MinusIcon />
                      </Button>
                      <span className="w-6 text-center text-sm font-semibold tabular-nums">
                        {quantity}
                      </span>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        onClick={() =>
                          setQuantity((value) => Math.min(20, value + 1))
                        }
                        aria-label="Agregar una unidad"
                      >
                        <PlusIcon />
                      </Button>
                    </div>
                  ) : null}

                  {itemPrepMinutes || selected.allergens.length > 0 ? (
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                      {itemPrepMinutes ? (
                        <span className="flex items-center gap-1">
                          <ClockIcon className="size-3.5" />
                          {itemPrepMinutes} min
                        </span>
                      ) : null}
                      {selected.allergens.length > 0 ? (
                        <span>Alérgenos: {selected.allergens.join(", ")}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {detailLoading ||
                (detail?.optionGroups.length ?? 0) > 0 ||
                (detail?.extras.length ?? 0) > 0 ? (
                  <div className="-mx-5 h-1 bg-muted" />
                ) : null}

                {detailLoading ? (
                  <p className="text-sm text-muted-foreground">
                    Cargando opciones…
                  </p>
                ) : null}

                {detail?.optionGroups.map((optionGroup, index) => {
                  const selectedCount = (
                    optionValues[optionGroup.id] ?? []
                  ).length
                  const requiredDone =
                    optionGroup.isRequired &&
                    selectedCount >= Math.max(1, optionGroup.minSelect)

                  return (
                    <React.Fragment key={optionGroup.id}>
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-col">
                          <div className="flex items-center justify-between gap-2">
                            <Label className="min-w-0 flex-wrap text-xl font-bold">
                              {optionGroup.name}
                            </Label>
                            {optionGroup.isRequired ? (
                              <Badge
                                variant={requiredDone ? "success" : "secondary"}
                                size="sm"
                                className="shrink-0 px-1.5"
                              >
                                {requiredDone ? (
                                  <CheckIcon data-icon="inline-start" />
                                ) : null}
                                Obligatorio
                              </Badge>
                            ) : null}
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {optionGroup.maxSelect
                              ? `Hasta ${optionGroup.maxSelect}`
                              : optionGroup.selection === "SINGLE"
                                ? "Elige 1"
                                : "Opcional"}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          {optionGroup.values.map((value, valueIndex) => {
                            const checked = (
                              optionValues[optionGroup.id] ?? []
                            ).includes(value.id)
                            const single = optionGroup.selection === "SINGLE"

                            return (
                              <React.Fragment key={value.id}>
                                <label className="flex cursor-pointer items-center justify-between gap-3 py-3 text-sm">
                                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
                                    <span>{value.name}</span>
                                    {value.priceDelta !== 0 ? (
                                      <span className="text-xs text-muted-foreground tabular-nums">
                                        {value.priceDelta > 0 ? "+" : ""}$
                                        {value.priceDelta.toFixed(2)}
                                      </span>
                                    ) : null}
                                  </span>
                                  <input
                                    type={single ? "radio" : "checkbox"}
                                    name={
                                      single
                                        ? `option-${optionGroup.id}`
                                        : undefined
                                    }
                                    checked={checked}
                                    onChange={(event) => {
                                      setOptionValues((current) => {
                                        const selectedValues =
                                          current[optionGroup.id] ?? []
                                        if (single) {
                                          return {
                                            ...current,
                                            [optionGroup.id]: event.target
                                              .checked
                                              ? [value.id]
                                              : [],
                                          }
                                        }
                                        return {
                                          ...current,
                                          [optionGroup.id]: event.target.checked
                                            ? [...selectedValues, value.id]
                                            : selectedValues.filter(
                                                (id) => id !== value.id
                                              ),
                                        }
                                      })
                                    }}
                                    className="size-4 shrink-0 accent-primary"
                                  />
                                </label>
                                {valueIndex < optionGroup.values.length - 1 ? (
                                  <Separator />
                                ) : null}
                              </React.Fragment>
                            )
                          })}
                        </div>
                      </div>
                      {index < (detail?.optionGroups?.length ?? 0) - 1 ||
                      (detail?.extras?.length ?? 0) > 0 ? (
                        <div className="-mx-5 h-1 bg-muted" />
                      ) : null}
                    </React.Fragment>
                  )
                })}

                {detail?.extras.length ? (
                  <div className="flex flex-col gap-1">
                    <Label className="text-xl font-bold">Extras</Label>
                    <div className="flex flex-col">
                      {detail.extras.map((extra, index) => (
                        <React.Fragment key={extra.id}>
                          <label className="flex cursor-pointer items-center justify-between gap-3 py-3 text-sm">
                            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2">
                              <span>{extra.name}</span>
                              <span className="text-xs text-muted-foreground tabular-nums">
                                +${extra.price.toFixed(2)}
                              </span>
                            </span>
                            <input
                              type="checkbox"
                              checked={extraIds.includes(extra.id)}
                              onChange={(event) =>
                                setExtraIds((current) =>
                                  event.target.checked
                                    ? [...current, extra.id]
                                    : current.filter((id) => id !== extra.id)
                                )
                              }
                              className="size-4 shrink-0 accent-primary"
                            />
                          </label>
                          {index < detail.extras.length - 1 ? (
                            <Separator />
                          ) : null}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="item-notes">Instrucciones especiales</Label>
                  <Textarea
                    id="item-notes"
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Sin cebolla, término medio…"
                    maxLength={200}
                    rows={2}
                  />
                </div>

              </div>

              {canOrder ? (
                <div className="sticky bottom-0 z-10 flex items-center border-t bg-background/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
                  <Button
                    type="button"
                    size="lg"
                    className="h-auto w-full justify-center gap-2 py-4 text-lg font-semibold"
                    onClick={addToCart}
                    disabled={selected.isSoldOut}
                  >
                    <span>Agregar {quantity} al pedido</span>
                    <span className="opacity-60">|</span>
                    <span className="tabular-nums">
                      ${(unitPrice * quantity).toFixed(2)}
                    </span>
                  </Button>
                </div>
              ) : (
                <div className="sticky bottom-0 border-t bg-background/95 p-4 text-center text-sm text-muted-foreground backdrop-blur">
                  Solo consulta
                </div>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={cartOpen} onOpenChange={setCartOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="no-scrollbar h-svh max-h-none overflow-y-auto p-0 data-[side=bottom]:h-svh"
        >
          <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col">
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setCartOpen(false)}
                aria-label="Volver al menú"
              >
                <ArrowLeftIcon />
              </Button>
              <SheetTitle className="text-base">Tu pedido</SheetTitle>
            </div>

            <div className="flex flex-1 flex-col gap-4 p-5">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-16 text-center">
                  <ShoppingBagIcon className="size-8 text-muted-foreground" />
                  <p className="font-medium">Tu pedido está vacío</p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCartOpen(false)}
                  >
                    Ver menú
                  </Button>
                </div>
              ) : (
                <>
                  <div className="flex flex-col divide-y">
                    {cart.map((line) => (
                      <div key={line.key} className="flex gap-3 py-3">
                        {line.imageUrl ? (
                          <ItemImage
                            src={line.imageUrl}
                            className="aspect-[15/14] w-16 shrink-0 rounded-xl object-cover"
                          />
                        ) : null}
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="font-medium">{line.name}</span>
                          {line.notes ? (
                            <span className="text-xs text-muted-foreground">
                              {line.notes}
                            </span>
                          ) : null}
                          <div className="mt-auto flex items-center justify-between gap-2">
                            <span className="text-sm font-medium tabular-nums">
                              ${(line.unitPrice * line.quantity).toFixed(2)}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="outline"
                                onClick={() => changeQuantity(line.key, -1)}
                                aria-label="Quitar una unidad"
                              >
                                <MinusIcon />
                              </Button>
                              <span className="w-6 text-center text-sm tabular-nums">
                                {line.quantity}
                              </span>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="outline"
                                onClick={() => changeQuantity(line.key, 1)}
                                aria-label="Agregar una unidad"
                              >
                                <PlusIcon />
                              </Button>
                              <Button
                                type="button"
                                size="icon-xs"
                                variant="ghost"
                                onClick={() => removeLine(line.key)}
                                aria-label={`Quitar ${line.name}`}
                              >
                                <Trash2Icon />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCartOpen(false)}
                  >
                    <PlusIcon />
                    Agregar artículos
                  </Button>

                  <div className="flex flex-col gap-1 border-t pt-3">
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="tabular-nums">
                        ${cartTotal.toFixed(2)}
                      </span>
                    </div>
                    {deliveryFee > 0 ? (
                      <div className="flex items-center justify-between text-sm text-muted-foreground">
                        <span>Envío</span>
                        <span className="tabular-nums">
                          ${deliveryFee.toFixed(2)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between text-lg font-semibold">
                      <span>Total</span>
                      <span className="tabular-nums">
                        ${checkoutTotal.toFixed(2)}
                      </span>
                    </div>
                    {belowMinimum ? (
                      <p className="text-xs text-destructive">
                        El pedido mínimo es ${minOrder.toFixed(2)}.
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 ? (
              <div className="sticky bottom-0 border-t bg-background/95 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur">
                <Button
                  type="button"
                  size="lg"
                  className="h-auto w-full justify-between py-4 text-lg font-semibold"
                  onClick={goToCheckout}
                  disabled={belowMinimum}
                >
                  <span>Continuar</span>
                  <span className="tabular-nums">
                    ${checkoutTotal.toFixed(2)}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={checkoutOpen} onOpenChange={setCheckoutOpen}>
        <SheetContent
          side="bottom"
          showCloseButton={false}
          className="no-scrollbar h-svh max-h-none overflow-y-auto p-0 data-[side=bottom]:h-svh"
        >
          <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col">
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setCheckoutOpen(false)}
                disabled={submitting}
                aria-label="Volver al carrito"
              >
                <ArrowLeftIcon />
              </Button>
              <SheetTitle className="text-base">
                {submitting ? "Haciendo el pedido…" : "Terminar y pagar"}
              </SheetTitle>
            </div>

            {submitting ? (
              <div className="flex flex-1 flex-col gap-6 p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold">
                    Haciendo el pedido…
                  </h2>
                  <Loader2Icon className="size-6 animate-spin text-primary" />
                </div>
                <div className="flex flex-col gap-4">
                  <ProcessingStep
                    done
                    title={
                      tableToken
                        ? `Mesa ${tableNumber ?? ""}`.trim()
                        : orderMode === "DELIVERY"
                          ? "Entrega a domicilio"
                          : "Para llevar"
                    }
                    detail={
                      tableToken
                        ? "Comanda para el mesero"
                        : orderMode === "DELIVERY"
                          ? deliveryAddress
                          : "Recoger en el negocio"
                    }
                  />
                  <ProcessingStep
                    done
                    title={`Tu pedido${guestName ? `, ${guestName}` : ""}`}
                    detail={`${cartCount} artículo${cartCount === 1 ? "" : "s"}`}
                  />
                  <ProcessingStep
                    done={false}
                    title={
                      paymentMethod === "ONLINE"
                        ? "Pago en línea"
                        : "Pago al recoger/entregar"
                    }
                    detail="Esperando confirmación"
                  />
                </div>
                <p className="mt-auto text-center text-xs text-muted-foreground">
                  No cierres esta ventana.
                </p>
              </div>
            ) : (
              <form
                onSubmit={submit}
                className="flex flex-1 flex-col gap-5 p-5 pb-10"
              >
                {!tableToken ? (
                  <section className="flex flex-col gap-3 rounded-2xl border p-4">
                    <div className="flex items-center gap-2">
                      {orderMode === "DELIVERY" ? (
                        <BikeIcon className="size-4 text-primary" />
                      ) : (
                        <StoreIcon className="size-4 text-primary" />
                      )}
                      <span className="font-medium">
                        {orderMode === "DELIVERY"
                          ? "Entrega a domicilio"
                          : "Para llevar"}
                      </span>
                    </div>

                    {canChooseMode ? (
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
                        <button
                          type="button"
                          onClick={() => setOrderMode("PICKUP")}
                          className={
                            orderMode === "PICKUP"
                              ? "rounded-lg bg-background px-3 py-2 text-sm font-medium"
                              : "rounded-lg px-3 py-2 text-sm text-muted-foreground"
                          }
                        >
                          Para llevar
                        </button>
                        <button
                          type="button"
                          onClick={() => setOrderMode("DELIVERY")}
                          className={
                            orderMode === "DELIVERY"
                              ? "rounded-lg bg-background px-3 py-2 text-sm font-medium"
                              : "rounded-lg px-3 py-2 text-sm text-muted-foreground"
                          }
                        >
                          A domicilio
                        </button>
                      </div>
                    ) : null}

                    {data.branches.length > 1 ? (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="checkout-branch">Sucursal</Label>
                        <select
                          id="checkout-branch"
                          value={branchId}
                          onChange={(event) => setBranchId(event.target.value)}
                          className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
                        >
                          {data.branches.map((branch) => (
                            <option key={branch.id} value={branch.id}>
                              {branch.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}

                    {orderMode === "DELIVERY" ? (
                      <div className="flex flex-col gap-1.5">
                        <Label htmlFor="checkout-address">
                          Dirección de entrega
                        </Label>
                        <Input
                          id="checkout-address"
                          value={deliveryAddress}
                          onChange={(event) =>
                            setDeliveryAddress(event.target.value)
                          }
                          placeholder="Calle, número, colonia y referencias"
                          maxLength={240}
                        />
                      </div>
                    ) : null}

                    {orderMode === "PICKUP" && data.settings.pickupInstructions ? (
                      <p className="text-xs text-muted-foreground">
                        {data.settings.pickupInstructions}
                      </p>
                    ) : null}
                    {orderMode === "DELIVERY" &&
                    data.settings.deliveryInstructions ? (
                      <p className="text-xs text-muted-foreground">
                        {data.settings.deliveryInstructions}
                      </p>
                    ) : null}
                  </section>
                ) : (
                  <section className="flex items-center gap-3 rounded-2xl border p-4">
                    <UtensilsIcon className="size-5 text-primary" />
                    <div>
                      <p className="font-medium">Mesa {tableNumber}</p>
                      <p className="text-sm text-muted-foreground">
                        El mesero confirmará tu comanda.
                      </p>
                    </div>
                  </section>
                )}

                <section className="flex flex-col gap-1.5">
                  <Label htmlFor="checkout-phone">
                    Teléfono de contacto{" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="checkout-phone"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    placeholder="Para avisarte cuando esté listo"
                    inputMode="tel"
                    maxLength={30}
                    required
                    aria-required="true"
                  />
                </section>

                <section className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold">Pago</h3>
                  {tableToken ? (
                    <label className="flex items-center gap-3 rounded-2xl border p-4 text-sm">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={paymentMethod === "STORE"}
                        onChange={() => setPaymentMethod("STORE")}
                      />
                      <BanknoteIcon className="size-5 text-muted-foreground" />
                      <span className="flex flex-col">
                        <span className="font-medium">
                          Pagar al recoger/entregar
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Efectivo o tarjeta en el negocio.
                        </span>
                      </span>
                    </label>
                  ) : null}

                  {onlinePaymentEnabled ? (
                    <label className="flex items-center gap-3 rounded-2xl border p-4 text-sm">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={paymentMethod === "ONLINE"}
                        onChange={() => setPaymentMethod("ONLINE")}
                      />
                      <CreditCardIcon className="size-5 text-muted-foreground" />
                      <span className="flex flex-col">
                        <span className="font-medium">
                          Pagar en línea con Mercado Pago
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Te llevaremos a Mercado Pago para completar el pago.
                        </span>
                      </span>
                      <ExternalLinkIcon className="ml-auto size-4 text-muted-foreground" />
                    </label>
                  ) : null}

                  {!tableToken && data.settings.transferEnabled ? (
                    <label className="flex items-center gap-3 rounded-2xl border p-4 text-sm">
                      <input
                        type="radio"
                        name="payment-method"
                        checked={paymentMethod === "TRANSFER"}
                        onChange={() => setPaymentMethod("TRANSFER")}
                      />
                      <LandmarkIcon className="size-5 text-muted-foreground" />
                      <span className="flex flex-col">
                        <span className="font-medium">
                          Transferencia bancaria
                        </span>
                        <span className="text-xs text-muted-foreground">
                          CLABE {data.settings.transferClabe}
                          {data.settings.transferBank
                            ? ` · ${data.settings.transferBank}`
                            : ""}
                          {data.settings.transferAccountHolder
                            ? ` · ${data.settings.transferAccountHolder}`
                            : ""}
                        </span>
                      </span>
                    </label>
                  ) : null}

                  {!tableToken &&
                  !onlinePaymentEnabled &&
                  !data.settings.transferEnabled ? (
                    <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
                      Este negocio no tiene pagos en línea disponibles. No se
                      pueden hacer pedidos en este momento.
                    </div>
                  ) : null}
                </section>

                <section className="flex flex-col gap-1.5">
                  <Label htmlFor="guest-name">Tu nombre (opcional)</Label>
                  <Input
                    id="guest-name"
                    value={guestName}
                    onChange={(event) => setGuestName(event.target.value)}
                    placeholder="Para identificar tu pedido"
                    maxLength={120}
                  />
                </section>

                <div className="flex flex-col gap-1 border-t pt-3">
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="tabular-nums">
                      ${cartTotal.toFixed(2)}
                    </span>
                  </div>
                  {deliveryFee > 0 ? (
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Envío</span>
                      <span className="tabular-nums">
                        ${deliveryFee.toFixed(2)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between text-lg font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">
                      ${checkoutTotal.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Los precios se confirman al enviar el pedido.
                  </p>
                </div>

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

                <Button
                  type="submit"
                  size="lg"
                  className="h-auto w-full justify-between py-4 text-lg font-semibold"
                  disabled={
                    submitting ||
                    cart.length === 0 ||
                    belowMinimum ||
                    !canOrder ||
                    (!tableToken &&
                      !onlinePaymentEnabled &&
                      !data.settings.transferEnabled)
                  }
                >
                  <span>{tableToken ? "Enviar comanda" : "Hacer el pedido"}</span>
                  <span className="tabular-nums">
                    ${checkoutTotal.toFixed(2)}
                  </span>
                </Button>
              </form>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}

function SectionTitle({
  title,
  icon,
}: {
  title: string
  icon?: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2">
      {icon}
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
    </div>
  )
}

function Price({ item, large = false }: { item: PublicMenuItem; large?: boolean }) {
  const hasOffer =
    typeof item.originalPrice === "number" && item.originalPrice > item.price
  const percent = discountPercentFor(item)

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span
        className={
          large
            ? "text-lg font-semibold tracking-[-1px] text-muted-foreground tabular-nums"
            : "font-semibold tabular-nums"
        }
      >
        ${item.price.toFixed(2)}
      </span>
      {hasOffer ? (
        <span className="text-xs text-muted-foreground line-through tabular-nums">
          ${item.originalPrice!.toFixed(2)}
        </span>
      ) : null}
      {percent ? (
        <Badge variant="destructive" className={DISCOUNT_BADGE_CLASS}>
          -{percent}%
        </Badge>
      ) : null}
    </span>
  )
}

/**
 * Imagen de un artículo con fallback local.
 *
 * Algunas URLs del catálogo pueden estar rotas o vencidas. En ese caso se
 * muestra el mismo recuadro con el icono de utensilios en lugar del ícono de
 * imagen rota del navegador.
 */
function ItemImage({
  src,
  className,
  iconClassName = "size-6",
}: {
  src: string | null
  className?: string
  iconClassName?: string
}) {
  const [failed, setFailed] = React.useState(false)

  if (!src || failed) {
    return (
      <span
        className={`flex items-center justify-center bg-muted text-muted-foreground ${className ?? ""}`}
      >
        <UtensilsIcon className={iconClassName} />
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      loading="lazy"
      className={className}
      ref={(node) => {
        // La imagen pudo fallar antes de la hidratación; en ese caso el
        // evento `error` de React ya no llega y hay que revisar el DOM.
        if (node?.complete && node.naturalWidth === 0) setFailed(true)
      }}
      onError={() => setFailed(true)}
    />
  )
}

/** Identificador estable para anclar una sección de categoría. */
function sectionId(name: string) {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")

  return `categoria-${slug || "grupo"}`
}

/** Porcentaje de descuento visible para cualquier tipo de promoción. */
function discountPercentFor(item: PublicMenuItem) {
  if (typeof item.discountPercent === "number" && item.discountPercent > 0) {
    return Math.round(item.discountPercent)
  }

  if (
    typeof item.originalPrice === "number" &&
    item.originalPrice > item.price
  ) {
    return Math.round((1 - item.price / item.originalPrice) * 100)
  }

  return null
}

/**
 * Card de «Artículos destacados»: sin borde, radio ni padding.
 *
 * En móvil se muestran 2.8 cards por pantalla; el ancho se calcula contra el
 * carrusel para que la tercera asome y se entienda que hay scroll.
 */
function FeaturedCard({
  item,
  count,
  onOpen,
  canOrder,
  disabled = false,
}: {
  item: PublicMenuItem
  count: number
  onOpen: (item: PublicMenuItem) => void
  canOrder: boolean
  disabled?: boolean
}) {
  const hasOffer =
    typeof item.originalPrice === "number" && item.originalPrice > item.price
  const percent = discountPercentFor(item)

  return (
    <div
      aria-disabled={disabled || undefined}
      className={`flex w-[calc((100%-1.5rem)/2.6)] flex-none flex-col items-start sm:w-44 ${disabled ? "opacity-60" : ""}`}
    >
      <div className="relative aspect-[15/14] w-full overflow-hidden rounded-xl bg-muted">
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="size-full"
          aria-label={`Ver ${item.name}`}
        >
          <ItemImage
            src={item.imageUrl}
            className="size-full object-cover"
            iconClassName="size-7"
          />
        </button>
        {item.isSoldOut ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/70 text-xs font-medium">
            Agotado
          </span>
        ) : null}
        {canOrder && !item.isSoldOut ? (
          <button
            type="button"
            onClick={() => onOpen(item)}
            aria-label={`Elegir opciones de ${item.name}`}
            className="absolute right-1.5 bottom-1.5 flex size-8 items-center justify-center rounded-full border border-black/10 bg-white text-black shadow-md transition-colors hover:bg-white/90 dark:border-white/20"
          >
            {count > 0 ? (
              <span className="text-xs font-semibold tabular-nums">
                {count > 99 ? "99+" : count}
              </span>
            ) : (
              <PlusIcon className="size-4" />
            )}
          </button>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => onOpen(item)}
        className="mt-2 flex w-full flex-col items-start gap-1 text-left"
      >
        <span className="line-clamp-2 text-base font-semibold leading-snug">
          {item.name}
        </span>

        {hasOffer ? (
          <span className="flex items-baseline gap-1.5">
            <span className="text-sm font-normal whitespace-nowrap tabular-nums">
              ${item.price.toFixed(2)}
            </span>
            <span className="text-sm whitespace-nowrap text-muted-foreground line-through tabular-nums">
              ${item.originalPrice!.toFixed(2)}
            </span>
          </span>
        ) : (
          <span className="text-sm font-normal tabular-nums">
            ${item.price.toFixed(2)}
          </span>
        )}

        {percent ? (
          <Badge variant="destructive" className={DISCOUNT_BADGE_CLASS}>
            -{percent}%
          </Badge>
        ) : null}
      </button>
    </div>
  )
}

/**
 * Card horizontal de la carta general y de ofertas.
 *
 * Sin borde ni padding; el separador entre artículos es el borde inferior y
 * el espacio lo da el `gap` del contenedor. El botón + abre las opciones del
 * producto y muestra la cantidad ya pedida.
 */
function ArticleGeneralCard({
  item,
  count,
  onOpen,
  canOrder,
}: {
  item: PublicMenuItem
  count: number
  onOpen: (item: PublicMenuItem) => void
  canOrder: boolean
}) {
  const hasOffer =
    typeof item.originalPrice === "number" && item.originalPrice > item.price
  const percent = discountPercentFor(item)

  return (
    <div className="articulo-general flex items-center gap-2">
      <button
        type="button"
        onClick={() => onOpen(item)}
        className="flex min-w-0 flex-1 flex-col items-start gap-0 text-left"
      >
        <span className="mb-1 flex flex-wrap items-center gap-1.5 text-base font-semibold leading-snug">
          {item.name}
          {item.isSoldOut ? (
            <Badge variant="secondary">Agotado</Badge>
          ) : null}
        </span>

        <span className="flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-normal tabular-nums">
            ${item.price.toFixed(2)}
          </span>
          {hasOffer ? (
            <span className="text-sm text-muted-foreground line-through tabular-nums">
              ${item.originalPrice!.toFixed(2)}
            </span>
          ) : null}
        </span>

        {percent ? (
          <Badge variant="destructive" className={DISCOUNT_BADGE_CLASS}>
            -{percent}%
          </Badge>
        ) : null}

        {item.description ? (
          <span className="line-clamp-2 text-sm leading-[1.5] text-muted-foreground">
            {item.description}
          </span>
        ) : null}
      </button>

      <div className="relative aspect-[15/14] w-28 shrink-0 overflow-hidden rounded-xl bg-muted sm:w-36">
        <button
          type="button"
          onClick={() => onOpen(item)}
          className="size-full"
          aria-label={`Ver ${item.name}`}
        >
          <ItemImage src={item.imageUrl} className="size-full object-cover" />
        </button>

        {canOrder && !item.isSoldOut ? (
          <button
            type="button"
            onClick={() => onOpen(item)}
            aria-label={`Elegir opciones de ${item.name}`}
            className="absolute right-1.5 bottom-1.5 flex size-8 items-center justify-center rounded-full border border-black/10 bg-white text-black shadow-md transition-colors hover:bg-white/90 dark:border-white/20"
          >
            {count > 0 ? (
              <span className="text-xs font-semibold tabular-nums">
                {count > 99 ? "99+" : count}
              </span>
            ) : (
              <PlusIcon className="size-4" />
            )}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function ProcessingStep({
  done,
  title,
  detail,
}: {
  done: boolean
  title: string
  detail?: string | null
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={
          done
            ? "mt-0.5 flex size-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600"
            : "mt-0.5 flex size-6 items-center justify-center rounded-full border text-muted-foreground"
        }
      >
        {done ? (
          <CheckIcon className="size-4" />
        ) : (
          <Loader2Icon className="size-4 animate-spin" />
        )}
      </span>
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        {detail ? (
          <span className="text-sm text-muted-foreground">{detail}</span>
        ) : null}
      </div>
    </div>
  )
}
