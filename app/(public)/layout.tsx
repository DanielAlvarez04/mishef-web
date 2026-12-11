import type { ReactNode } from "react"

/**
 * Contenedor de scroll de las páginas públicas.
 *
 * El `body` global usa `overflow: hidden` porque el panel scrollea dentro de
 * `SidebarInset`. El menú, el QR de mesa y el portal del comensal viven fuera
 * de ese shell, así que necesitan su propio contenedor; sin él el contenido
 * que pasa del alto de la pantalla queda recortado.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-public-scroll
      className="no-scrollbar h-svh w-full overflow-y-auto overscroll-contain"
    >
      {children}
    </div>
  )
}
