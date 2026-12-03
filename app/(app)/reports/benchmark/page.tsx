import { redirect } from "next/navigation"

/** Benchmark todavía no está disponible; su pestaña aparece deshabilitada. */
export default function BenchmarkPage() {
  redirect("/reports")
}
