import { redirect } from "next/navigation"

/** Las anomalías ahora viven como pestaña dentro de /intel. */
export default function AnomaliesPage() {
  redirect("/intel?tab=anomalias")
}
