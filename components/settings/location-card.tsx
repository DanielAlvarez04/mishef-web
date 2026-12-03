"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2Icon, MapPinIcon, NavigationIcon } from "lucide-react"
import { toast } from "sonner"

import {
  searchOrganizationLocation,
  updateOrganizationBranding,
  type LocationSearchResult,
} from "@/app/(app)/settings/actions"
import { AutoSaveIndicator } from "@/components/settings/auto-save-indicator"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useAutoSave } from "@/hooks/use-auto-save"

export function LocationCard({
  address,
  latitude,
  longitude,
  canManage,
}: {
  address: string | null
  latitude: string | null
  longitude: string | null
  canManage: boolean
}) {
  const router = useRouter()
  const auto = useAutoSave()
  const [selected, setSelected] = React.useState(address ?? "")
  const [query, setQuery] = React.useState(address ?? "")
  const [results, setResults] = React.useState<LocationSearchResult[]>([])
  const [open, setOpen] = React.useState(false)
  const [searching, setSearching] = React.useState(false)
  const [searched, setSearched] = React.useState(false)
  const [lat, setLat] = React.useState(latitude ?? "")
  const [lng, setLng] = React.useState(longitude ?? "")
  const blurTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    return () => {
      if (blurTimer.current) clearTimeout(blurTimer.current)
    }
  }, [])

  React.useEffect(() => {
    const value = query.trim()

    if (value.length < 3 || value === selected.trim()) {
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      setSearching(true)

      try {
        const result = await searchOrganizationLocation(value)
        if (cancelled) return

        setResults(result.ok ? result.data ?? [] : [])
        setSearched(true)
        setOpen(true)
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, selected])

  function persist(input: {
    address?: string | null
    latitude?: number | null
    longitude?: number | null
  }) {
    void auto.run(() => updateOrganizationBranding(input)).then((ok) => {
      if (ok) router.refresh()
    })
  }

  function selectResult(result: LocationSearchResult) {
    if (blurTimer.current) clearTimeout(blurTimer.current)

    const nextLat = result.latitude.toFixed(7)
    const nextLng = result.longitude.toFixed(7)

    setSelected(result.label)
    setQuery(result.label)
    setLat(nextLat)
    setLng(nextLng)
    setResults([])
    setOpen(false)
    setSearched(false)

    persist({
      address: result.label,
      latitude: result.latitude,
      longitude: result.longitude,
    })
  }

  function useMyLocation() {
    if (!("geolocation" in navigator)) {
      toast.error("Este dispositivo no permite obtener la ubicación.")
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLat = position.coords.latitude.toFixed(7)
        const nextLng = position.coords.longitude.toFixed(7)

        setLat(nextLat)
        setLng(nextLng)
        persist({
          latitude: Number(nextLat),
          longitude: Number(nextLng),
        })
        toast.success("Ubicación actualizada")
      },
      () => toast.error("No pudimos obtener tu ubicación."),
      { enableHighAccuracy: true, timeout: 10_000 }
    )
  }

  const latitudeNumber = Number(lat)
  const longitudeNumber = Number(lng)
  const hasCoordinates =
    Number.isFinite(latitudeNumber) &&
    Number.isFinite(longitudeNumber) &&
    Math.abs(latitudeNumber) <= 90 &&
    Math.abs(longitudeNumber) <= 180

  const mapSrc = hasCoordinates
    ? (() => {
        const delta = 0.004
        const bbox = [
          longitudeNumber - delta,
          latitudeNumber - delta,
          longitudeNumber + delta,
          latitudeNumber + delta,
        ].join(",")

        return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitudeNumber},${longitudeNumber}`
      })()
    : null

  const mapLink = hasCoordinates
    ? `https://www.openstreetmap.org/?mlat=${latitudeNumber}&mlon=${longitudeNumber}#map=16/${latitudeNumber}/${longitudeNumber}`
    : null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MapPinIcon className="size-4" />
          Ubicación
        </CardTitle>
        <CardAction>
          <div className="flex items-center gap-2">
            <AutoSaveIndicator status={auto.status} />
            {canManage ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={useMyLocation}
              >
                <NavigationIcon data-icon="inline-start" />
                Usar mi ubicación
              </Button>
            ) : null}
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <Field>
          <FieldLabel htmlFor="location-search">Buscar dirección</FieldLabel>
          <div className="relative">
            <Input
              id="location-search"
              role="combobox"
              aria-expanded={open}
              aria-controls="location-search-results"
              aria-autocomplete="list"
              value={query}
              placeholder="Calle, colonia, ciudad…"
              maxLength={120}
              disabled={!canManage}
              onChange={(event) => {
                const next = event.target.value
                setQuery(next)

                const value = next.trim()
                if (value.length < 3 || value === selected.trim()) {
                  setResults([])
                  setOpen(false)
                  setSearched(false)
                  setSearching(false)
                }
              }}
              onFocus={() => {
                if (results.length > 0) setOpen(true)
              }}
              onBlur={() => {
                if (blurTimer.current) clearTimeout(blurTimer.current)
                blurTimer.current = setTimeout(() => {
                  setOpen(false)
                  setQuery(selected)
                }, 180)
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") setOpen(false)
              }}
            />
            {searching ? (
              <Loader2Icon className="absolute top-1/2 right-2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : null}

            {open && results.length > 0 ? (
              <div
                id="location-search-results"
                role="listbox"
                className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
              >
                {results.map((result) => (
                  <button
                    key={`${result.latitude},${result.longitude}`}
                    type="button"
                    role="option"
                    aria-selected={result.label === selected}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectResult(result)}
                    className="flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground"
                  >
                    <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span>{result.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <FieldDescription>
            Escribe y selecciona una dirección. La ubicación se guarda sola.
          </FieldDescription>
          {searched && !searching && results.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No encontramos esa dirección. Prueba con calle, colonia y ciudad.
            </p>
          ) : null}
          {auto.error ? <FieldError>{auto.error}</FieldError> : null}
        </Field>

        {mapSrc ? (
          <div className="flex flex-col gap-2">
            <div className="overflow-hidden rounded-lg border">
              <iframe
                title="Ubicación del negocio"
                src={mapSrc}
                loading="lazy"
                tabIndex={-1}
                className="pointer-events-none h-56 w-full border-0"
              />
            </div>
            {mapLink ? (
              <a
                href={mapLink}
                target="_blank"
                rel="noreferrer"
                className="w-fit text-xs text-primary underline underline-offset-4"
              >
                Abrir en OpenStreetMap
              </a>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}
