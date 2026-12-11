export interface CatalogProposalFields {
  description?: string
  allergens?: string[]
  categoryName?: string
  translations?: {
    en?: { name?: string; description?: string }
  }
  marketingCopy?: string
}

export type CatalogAiField =
  | "description"
  | "allergens"
  | "category"
  | "translations"
  | "marketingCopy"

export interface CatalogProposal {
  id: string
  itemId: string
  fields: CatalogProposalFields
  status: string
  model: string | null
  createdAt: string
  item: {
    id: string
    name: string
    description?: string | null
    allergens?: string[]
    category?: { id: string; name: string } | null
  }
}

export const CATALOG_AI_FIELD_LABELS: Record<CatalogAiField, string> = {
  description: "Descripción",
  allergens: "Alérgenos",
  category: "Categoría",
  translations: "Traducción al inglés",
  marketingCopy: "Copy para carta",
}
