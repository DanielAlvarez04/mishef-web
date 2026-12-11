"use client"

import * as React from "react"
import QRCode from "react-qr-code"
import {
  ExternalLinkIcon,
  PrinterIcon,
  QrCodeIcon,
  RefreshCwIcon,
  SaveIcon,
} from "lucide-react"
import { toast } from "sonner"

import { ImageDropzone } from "@/components/catalog/image-dropzone"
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
  ensureTableQr,
  removeDigitalMenuBanner,
  rotateTableQr,
  setMenuPublication,
  updateDigitalMenuSettings,
} from "@/lib/digital-menu-actions"
import { uploadDigitalMenuBanner } from "@/lib/uploads"
import type {
  DigitalMenuOverview,
  DigitalMenuSettings,
  DigitalMenuTable,
} from "@/lib/digital-menu"

interface DigitalMenuSettingsViewProps {
  overview: DigitalMenuOverview
  publicOrigin: string
}

export function DigitalMenuSettingsView({
  overview,
  publicOrigin,
}: DigitalMenuSettingsViewProps) {
  const [settings, setSettings] = React.useState<DigitalMenuSettings>(
    overview.settings
  )
  const [tables, setTables] = React.useState(overview.tables)
  const [menus, setMenus] = React.useState(overview.menus)
  const [menuPending, startMenuTransition] = React.useTransition()
  const [bannerFile, setBannerFile] = React.useState<File | null>(null)
  const [bannerPreview, setBannerPreview] = React.useState<string | null>(
    overview.settings.bannerUrl
  )
  const [bannerRemoved, setBannerRemoved] = React.useState(false)
  const [pending, startTransition] = React.useTransition()

  // Las vistas previas locales se crean con `blob:`; hay que liberarlas al
  // reemplazar la imagen o desmontar la pestaña.
  React.useEffect(() => {
    return () => {
      if (bannerPreview?.startsWith("blob:")) {
        URL.revokeObjectURL(bannerPreview)
      }
    }
  }, [bannerPreview])

  const menuUrl = `${publicOrigin}/menu`
  const orderUrl = `${publicOrigin}/menu?pedir=1`
  const isLocalOrigin =
    publicOrigin.startsWith("http://") ||
    /^(https?:\/\/)?(localhost|127\.0\.0\.1|\d+\.\d+\.\d+\.\d+|[^/]+\.local)(:\d+)?$/i.test(
      publicOrigin
    )

  const publicMenuId = menus.find((menu) => menu.isPublic)?.id ?? ""

  const selectMenu = (id: string) => {
    const menu = menus.find((row) => row.id === id)
    if (!menu || menu.isPublic) return

    startMenuTransition(async () => {
      const result = await setMenuPublication(id, true)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo elegir el menú")
        return
      }

      if (result.data) setMenus(result.data)
      toast.success(`“${menu.name}” será la carta digital`)
    })
  }

  const save = () => {
    startTransition(async () => {
      if (bannerFile) {
        const uploaded = await uploadDigitalMenuBanner(bannerFile)

        if (!uploaded.ok || !uploaded.bannerUrl) {
          toast.error(uploaded.message ?? "No se pudo subir el banner")
          return
        }

        setBannerFile(null)
        setBannerRemoved(false)
        setBannerPreview(uploaded.bannerUrl)
      } else if (bannerRemoved) {
        const removed = await removeDigitalMenuBanner()

        if (!removed.ok) {
          toast.error(removed.message ?? "No se pudo quitar el banner")
          return
        }

        setBannerRemoved(false)
        setBannerPreview(null)
      }

      // El banner se administra en sus propios endpoints; no se manda en el
      // PATCH de configuración.
      const { bannerUrl, ...editable } = settings
      void bannerUrl

      const result = await updateDigitalMenuSettings(editable)

      if (!result.ok) {
        toast.error(result.message ?? "No se pudo guardar")
        return
      }

      if (result.data) {
        setSettings(result.data)
        setBannerPreview(result.data.bannerUrl)
      }

      toast.success("Configuración guardada")
    })
  }

  const selectBanner = (file: File) => {
    const previous = bannerPreview
    const preview = URL.createObjectURL(file)
    setBannerFile(file)
    setBannerRemoved(false)
    setBannerPreview(preview)
    if (previous?.startsWith("blob:")) URL.revokeObjectURL(previous)
  }

  const clearBanner = () => {
    setBannerFile(null)
    setBannerRemoved(true)
    setBannerPreview(null)
  }

  const generateQr = (table: DigitalMenuTable) => {
    startTransition(async () => {
      const result = await ensureTableQr(table.id)
      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo generar el QR")
        return
      }
      setTables((current) =>
        current.map((row) =>
          row.id === table.id
            ? {
                ...row,
                qrToken: result.data!.qrToken,
                path: result.data!.path,
              }
            : row
        )
      )
      toast.success(`QR de la mesa ${table.number} listo`)
    })
  }

  const rotateQr = (table: DigitalMenuTable) => {
    startTransition(async () => {
      const result = await rotateTableQr(table.id)
      if (!result.ok || !result.data) {
        toast.error(result.message ?? "No se pudo rotar el QR")
        return
      }
      setTables((current) =>
        current.map((row) =>
          row.id === table.id
            ? {
                ...row,
                qrToken: result.data!.qrToken,
                path: result.data!.path,
              }
            : row
        )
      )
      toast.success("QR rotado; el anterior ya no funciona")
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Menú de la carta digital</CardTitle>
          <CardDescription>
            Es el menú que se muestra en /menu y en los QR de mesa. La carta
            muestra solo este menú.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {menus.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no hay menús. Crea uno en la pestaña Menús.
            </p>
          ) : (
            <label className="flex max-w-md flex-col gap-1.5 text-sm">
              <span className="text-muted-foreground">Menú publicado</span>
              <select
                value={publicMenuId}
                onChange={(event) => selectMenu(event.target.value)}
                disabled={menuPending}
                aria-label="Menú de la carta digital"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="" disabled>
                  Elige un menú
                </option>
                {menus.map((menu) => (
                  <option key={menu.id} value={menu.id}>
                    {menu.name}
                    {!menu.isActive
                      ? " (inactivo)"
                      : !menu.isAvailableNow
                        ? " (fuera de horario)"
                        : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Si el menú está fuera de horario, la carta se muestra con los
            pedidos deshabilitados.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Banner de la carta</CardTitle>
          <CardDescription>
            Es la imagen que aparece arriba del menú público. Se recorta a 3:1
            en móvil y 4:1 en tablet/PC; si no cargas una, se usa un degradado
            con el color de la marca.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="aspect-[3/1] w-full max-w-xl sm:aspect-[4/1]">
            <ImageDropzone
              url={bannerPreview}
              onSelect={selectBanner}
              onRemove={clearBanner}
              disabled={pending}
              title="Arrastra el banner o haz clic"
              description={
                "JPG, PNG o WebP · máx. 5 MB\nSe recomienda 4:1 (1600×400); en móvil se recorta a 3:1"
              }
              hint="Se muestra en /menu y en los QR de mesa."
              alt="Banner del menú"
              minHeightClassName="min-h-0"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <ToggleRow
            label="Carta pública activa"
            description="Muestra el menú en /menu y en los QR de mesa."
            checked={settings.enabled}
            onChange={(enabled) => setSettings({ ...settings, enabled })}
          />
          <ToggleRow
            label="Permitir pedir en línea"
            description="Habilita el carrito en el menú general."
            checked={settings.orderingEnabled}
            onChange={(orderingEnabled) =>
              setSettings({ ...settings, orderingEnabled })
            }
          />
          <ToggleRow
            label="Permitir pedir desde el QR de mesa"
            description="El comensal envía una comanda que el mesero confirma."
            checked={settings.tableOrderingEnabled}
            onChange={(tableOrderingEnabled) =>
              setSettings({ ...settings, tableOrderingEnabled })
            }
          />
          <ToggleRow
            label="Pedidos para recoger"
            description="El cliente pide en línea y recoge en el negocio."
            checked={settings.pickupEnabled}
            onChange={(pickupEnabled) =>
              setSettings({ ...settings, pickupEnabled })
            }
          />
          <ToggleRow
            label="Pedidos a domicilio"
            description="El cliente pide en línea y el negocio entrega."
            checked={settings.deliveryEnabled}
            onChange={(deliveryEnabled) =>
              setSettings({ ...settings, deliveryEnabled })
            }
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delivery-fee">Costo de envío</Label>
              <Input
                id="delivery-fee"
                type="number"
                min={0}
                step="0.01"
                value={settings.deliveryFee}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    deliveryFee: Number(event.target.value),
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="min-order">Pedido mínimo</Label>
              <Input
                id="min-order"
                type="number"
                min={0}
                step="0.01"
                value={settings.minOrder}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    minOrder: Number(event.target.value),
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pickup-instructions">Indicaciones para recoger</Label>
              <Input
                id="pickup-instructions"
                value={settings.pickupInstructions ?? ""}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    pickupInstructions: event.target.value || null,
                  })
                }
                maxLength={240}
                placeholder="Pasa a caja con tu folio"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delivery-instructions">Indicaciones de entrega</Label>
              <Input
                id="delivery-instructions"
                value={settings.deliveryInstructions ?? ""}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    deliveryInstructions: event.target.value || null,
                  })
                }
                maxLength={240}
                placeholder="Tiempo estimado de entrega"
              />
            </div>
          </div>
          <ToggleRow
            label="Permitir registro de clientes"
            description="Habilita /mi/registro y la creación de cuentas de comensal."
            checked={settings.registrationEnabled}
            onChange={(registrationEnabled) =>
              setSettings({ ...settings, registrationEnabled })
            }
          />
          <ToggleRow
            label="Permitir pedido como invitado"
            description="Si se apaga, el cliente debe crear cuenta antes de pedir."
            checked={settings.guestCheckout}
            onChange={(guestCheckout) =>
              setSettings({ ...settings, guestCheckout })
            }
          />
          <ToggleRow
            label="Mostrar dirección"
            description="Muestra la dirección del negocio en la carta."
            checked={settings.showAddress}
            onChange={(showAddress) => setSettings({ ...settings, showAddress })}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="welcome-message">Mensaje de bienvenida</Label>
              <Input
                id="welcome-message"
                value={settings.welcomeMessage ?? ""}
                maxLength={240}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    welcomeMessage: event.target.value || null,
                  })
                }
                placeholder="Bienvenido a nuestra carta"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="footer-message">Pie de la carta</Label>
              <Input
                id="footer-message"
                value={settings.footerMessage ?? ""}
                maxLength={240}
                onChange={(event) =>
                  setSettings({
                    ...settings,
                    footerMessage: event.target.value || null,
                  })
                }
                placeholder="Precios sujetos a cambio"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={save} disabled={pending}>
              <SaveIcon />
              Guardar configuración
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>QR general</CardTitle>
          <CardDescription>
            Imprime o comparte estos enlaces en cualquier parte del negocio.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 sm:grid-cols-2">
          {isLocalOrigin ? (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 sm:col-span-2 dark:text-amber-300">
              Estás trabajando en local: los QR apuntan a{" "}
              <span className="font-mono">{publicOrigin}</span>. Solo funcionan
              en este equipo. Para probarlos en un teléfono abre el panel con
              la IP de tu red (por ejemplo{" "}
              <span className="font-mono">http://192.168.x.x:3000</span>) o con
              un túnel; no uses <span className="font-mono">localhost</span>.
            </div>
          ) : null}
          <QrBlock
            title="Solo consulta"
            url={menuUrl}
            description="Abre la carta sin carrito."
          />
          <QrBlock
            title="Pedir en línea"
            url={orderUrl}
            description="Abre la carta con el carrito habilitado."
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>QR por mesa</CardTitle>
          <CardDescription>
            Cada mesa tiene un token propio. Si un QR se filtra o se pierde,
            rótalo para invalidar el anterior.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {tables.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay mesas en esta sucursal.
            </p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => (
              <div
                key={table.id}
                className="flex flex-col gap-3 rounded-xl border p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-col">
                    <span className="font-medium">Mesa {table.number}</span>
                    <span className="text-xs text-muted-foreground">
                      {table.branchName}
                    </span>
                  </div>
                  {table.qrToken ? (
                    <Badge variant="secondary">QR listo</Badge>
                  ) : (
                    <Badge variant="outline">Sin QR</Badge>
                  )}
                </div>

                {table.qrToken ? (
                  <>
                    <div className="flex justify-center rounded-lg bg-white p-3">
                      <QRCode
                        value={`${publicOrigin}/m/${table.qrToken}`}
                        size={132}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => window.print()}
                      >
                        <PrinterIcon />
                        Imprimir
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => rotateQr(table)}
                        disabled={pending}
                      >
                        <RefreshCwIcon />
                        Rotar
                      </Button>
                    </div>
                  </>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => generateQr(table)}
                    disabled={pending}
                  >
                    <QrCodeIcon />
                    Generar QR
                  </Button>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string
  description: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <Label>{label}</Label>
        <span className="text-sm text-muted-foreground">{description}</span>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  )
}

function QrBlock({
  title,
  url,
  description,
}: {
  title: string
  url: string
  description: string
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border p-4 text-center">
      <span className="font-medium">{title}</span>
      <div className="rounded-lg bg-white p-3">
        <QRCode value={url} size={150} />
      </div>
      <span className="text-xs break-all text-muted-foreground">{url}</span>
      <span className="text-xs text-muted-foreground">{description}</span>
      <Button
        variant="outline"
        size="sm"
        onClick={() => window.open(url, "_blank", "noopener,noreferrer")}
      >
        <ExternalLinkIcon />
        Abrir
      </Button>
    </div>
  )
}
