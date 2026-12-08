import { redirect } from "next/navigation"

/** La lista de compras vive ahora en Finanzas → Gastos y compras. */
export default function PurchasesPage() {
  redirect("/finance?tab=gastos")
}
