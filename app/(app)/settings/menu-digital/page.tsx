import { redirect } from "next/navigation"

/**
 * Ruta histórica. El menú digital ahora vive como pestaña de `/menus`.
 */
export default function DigitalMenuSettingsRedirect() {
  redirect("/menus?tab=digital")
}
