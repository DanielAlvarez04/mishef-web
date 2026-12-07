import { redirect } from "next/navigation"

export default function FinancemovimientosPage() {
  redirect("/finance?tab=movimientos")
}
