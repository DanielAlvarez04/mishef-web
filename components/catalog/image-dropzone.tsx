"use client"

import * as React from "react"
import { ImageIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { EntityImage } from "@/components/ui/entity-image"
import type { ImageAssets } from "@/lib/images"
import { IMAGE_ACCEPT, validateImageFile } from "@/lib/uploads"
import { cn } from "cn"

/**
 * Carga de la imagen del artículo.
 *
 * Acepta arrastrar y soltar o el selector del sistema y valida tipo y tamaño.
 * La vista previa es local: la imagen se sube a R2 al guardar el artículo,
 * cuando ya existe su carpeta. Se recomienda 1:1 porque el recuadro es
 * cuadrado y la imagen se recorta con `object-cover`.
 */
export function ImageDropzone({
  url,
  assets = null,
  onSelect,
  onRemove,
  disabled = false,
  title = "Arrastra una imagen o haz clic",
  description = "JPG, PNG o WebP · máx. 5 MB\nSe recomienda 1:1 (cuadrada)",
  hint = "Opcional. Es la imagen base si una presentación no tiene la suya.",
  alt = "Imagen del artículo",
  fit = "cover",
  minHeightClassName = "min-h-40 sm:min-h-0",
}: {
  /** Vista previa: URL pública de la imagen guardada u objeto local. */
  url: string | null
  /** Variantes optimizadas, solo cuando la imagen ya está guardada. */
  assets?: ImageAssets | null
  onSelect: (file: File) => void
  onRemove: () => void
  disabled?: boolean
  /** Texto del selector vacío. */
  title?: string
  /** Formatos y recomendación del selector vacío. */
  description?: string
  /** Ayuda adicional bajo el selector. */
  hint?: string
  /** Texto alternativo de la vista previa. */
  alt?: string
  /** `cover` recorta; `contain` muestra el logo completo. */
  fit?: "cover" | "contain"
  /** Altura mínima del área de carga; `min-h-0` para respetar un aspecto fijo. */
  minHeightClassName?: string
}) {
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  function handleFile(file: File | null | undefined) {
    if (!file || disabled) return

    const problem = validateImageFile(file)
    if (problem) {
      setError(problem)
      return
    }

    setError(null)
    onSelect(file)
  }

  function openPicker() {
    if (disabled) return
    inputRef.current?.click()
  }

  return (
    <div className="flex h-full flex-col gap-1.5">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          handleFile(event.dataTransfer.files?.[0])
        }}
        className={cn(
          // En móvil mantiene una altura mínima; en escritorio la altura la
          // marca la columna de campos, para no dejar hueco bajo Nombre/Precio/
          // Categoría ni estirar la imagen de más.
          "relative flex w-full flex-1 items-center justify-center overflow-hidden rounded-lg border border-dashed transition-colors",
          minHeightClassName,
          dragging && "border-primary bg-primary/5",
          disabled && "opacity-60"
        )}
      >
        {url ? (
          <>
            {/* Vista previa: el bucket puede no estar en remotePatterns. Se
                recorta en un contenedor propio con el mismo radio porque el
                `overflow-hidden` del padre no siempre recorta bien al hijo con
                `backdrop-filter` (dejaba las esquinas rectas en el fondo). */}
            <div className="absolute inset-0 overflow-hidden rounded-[inherit]">
              <EntityImage
                src={url}
                assets={assets}
                alt={alt}
                sizes="256px"
                className={cn(
                  "size-full rounded-[inherit]",
                  fit === "contain" ? "object-contain" : "object-cover"
                )}
              />
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 rounded-b-[inherit] bg-background/85 p-1.5 backdrop-blur">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={openPicker}
              >
                Reemplazar
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Quitar imagen"
                disabled={disabled}
                onClick={() => {
                  setError(null)
                  onRemove()
                }}
              >
                <Trash2Icon />
              </Button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={openPicker}
            disabled={disabled}
            className="flex size-full flex-col items-center justify-center gap-2 rounded-lg p-3 text-center transition-colors hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed"
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <ImageIcon className="size-4" />
            </span>
            <span className="text-xs font-medium">
              {title}
            </span>
            <span className="text-[11px] leading-tight text-muted-foreground">
              {description.split("\n").map((line, index) => (
                <span key={line + index}>
                  {index > 0 ? <br /> : null}
                  {line}
                </span>
              ))}
            </span>
            <span className="mt-1 text-[11px] leading-tight text-muted-foreground">
              {hint}
            </span>
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          handleFile(event.target.files?.[0])
          event.target.value = ""
        }}
      />

      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
