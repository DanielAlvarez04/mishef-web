import { redirect } from "next/navigation"

export default function FinancecajaPage() {
  redirect("/finance?tab=caja")
}
