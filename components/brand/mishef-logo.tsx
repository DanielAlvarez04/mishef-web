import { cn } from "@/lib/utils"

/**
 * Logo de Mishef para fondos claros y oscuros.
 *
 * `wordmark` usa la versión azul en tema claro y la clara en tema oscuro.
 * `mark` es el isotipo del favicon y funciona en ambos temas.
 */
export function MishefLogo({
  variant = "wordmark",
  className,
  alt = "Mishef",
}: {
  variant?: "wordmark" | "mark"
  className?: string
  alt?: string
}) {
  if (variant === "mark") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/brand/mishef-mark.svg"
        alt={alt}
        className={cn("object-contain", className)}
      />
    )
  }

  return (
    <span className={cn("inline-flex items-center", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/mishef-logo.svg"
        alt={alt}
        className="h-full w-auto dark:hidden"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/mishef-logo-light.svg"
        alt=""
        aria-hidden
        className="hidden h-full w-auto dark:block"
      />
    </span>
  )
}
