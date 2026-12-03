import { redirect } from "next/navigation"

/** Food cost ahora vive como pestaña dentro de /reports. */
export default function FoodCostPage() {
  redirect("/reports?tab=food-cost")
}
