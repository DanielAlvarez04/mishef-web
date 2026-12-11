import { redirect } from "next/navigation"

/** Catálogo IA ahora vive como pestaña dentro de /catalog. */
export default function CatalogAiPage() {
  redirect("/catalog?tab=ia")
}
