import { redirect } from "next/navigation"

export default function FinancegastosPage() {
  redirect("/finance?tab=gastos")
}
