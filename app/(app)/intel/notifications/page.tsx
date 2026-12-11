import { redirect } from "next/navigation"

/** La bandeja ahora vive como pestaña dentro de /intel. */
export default function IntelNotificationsPage() {
  redirect("/intel?tab=bandeja")
}
