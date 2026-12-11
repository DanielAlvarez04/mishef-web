"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { HistoryIcon, PackageIcon, ReceiptTextIcon } from "lucide-react"

import { useFeature } from "@/components/features-provider"
import { BulkIngredientsDialog } from "@/components/inventory/bulk-ingredients-dialog"
import { ImportIngredientsDialog } from "@/components/inventory/import-ingredients-dialog"
import { IngredientDialog } from "@/components/inventory/ingredient-dialog"
import { IngredientsTable } from "@/components/inventory/ingredients-table"
import { IntelTicketsTab } from "@/components/inventory/intel-tickets-tab"
import { InventorySummary } from "@/components/inventory/inventory-summary"
import { KardexTable } from "@/components/inventory/kardex-table"
import { listIngredientCategories, listIngredientLocations } from "@/app/(app)/inventory/actions"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { usePersistentBoolean } from "@/hooks/use-persistent-boolean"
import { usePersistentTab } from "@/hooks/use-persistent-tab"
import {
  type Category,
  type IngredientCategory,
  type IngredientLocation,
  type Ingredient,
  type InventoryMovement,
} from "@/lib/catalog"
import type { InventoryReport } from "@/lib/dashboard"
import { type Branch } from "@/lib/branches"

const INVENTORY_TABS = ["inventario", "kardex", "tickets"] as const

interface InventoryClientProps {
  initialIngredients: Ingredient[]
  initialMovements: InventoryMovement[]
  inventoryReport: InventoryReport | null
  articleCategories: Category[]
  branches: Branch[]
  canManage: boolean
  initialBranch: Branch | null
}

export function InventoryClient({
  initialIngredients,
  initialMovements,
  inventoryReport,
  articleCategories,
  branches,
  canManage,
  initialBranch,
}: InventoryClientProps) {
  const [branch] = useState<Branch | null>(initialBranch)
  const [showKpis, setShowKpis] = usePersistentBoolean("inventory-show-kpis")
  const purchasesEnabled = useFeature("purchases")
  const showTickets = canManage && purchasesEnabled
  const visibleTabs = useMemo(
    () =>
      INVENTORY_TABS.filter(
        (item) => item !== "tickets" || showTickets
      ),
    [showTickets]
  )
  const [tab, setTab] = usePersistentTab(
    "inventory-tab",
    visibleTabs,
    "inventario"
  )
  const [categories, setCategories] = useState<IngredientCategory[]>([])
  const [locations, setLocations] = useState<IngredientLocation[]>([])
  const [creating, setCreating] = useState(false)
  const [bulkCreating, setBulkCreating] = useState(false)
  const [importingCsv, setImportingCsv] = useState(false)
  const [editing, setEditing] = useState<Ingredient | null>(null)
  const [editingOpen, setEditingOpen] = useState(false)
  // Reinicia los formularios después de guardar, sin desmontarlos al cerrar.
  const [ingredientEpoch, setIngredientEpoch] = useState(0)
  const createSavedRef = useRef(false)
  const editSavedRef = useRef(false)

  function openCreate() {
    if (createSavedRef.current) {
      createSavedRef.current = false
      setIngredientEpoch((epoch) => epoch + 1)
    }

    setCreating(true)
  }

  function openEdit(ingredient: Ingredient) {
    if (editSavedRef.current) {
      editSavedRef.current = false
      setIngredientEpoch((epoch) => epoch + 1)
    }

    setEditing(ingredient)
    setEditingOpen(true)
  }

  // Cargar categorías y ubicaciones
  useEffect(() => {
    async function loadCategoriesAndLocations() {
      try {
        const [catsResult, locsResult] = await Promise.all([
          listIngredientCategories(),
          listIngredientLocations(),
        ])
        if (catsResult.ok && catsResult.data) {
          setCategories(catsResult.data)
        }
        if (locsResult.ok && locsResult.data) {
          setLocations(locsResult.data)
        }
      } catch {
        // Silencioso
      }
    }
    loadCategoriesAndLocations()
  }, [])

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 px-4 py-6 lg:px-6">
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger type="button" value="inventario">
              <PackageIcon className="size-4" />
              Inventario
            </TabsTrigger>
            <TabsTrigger type="button" value="kardex">
              <HistoryIcon className="size-4" />
              Kardex
            </TabsTrigger>
            {showTickets ? (
              <TabsTrigger type="button" value="tickets">
                <ReceiptTextIcon className="size-4" />
                Tickets
              </TabsTrigger>
            ) : null}
          </TabsList>

          <div className="flex items-center gap-2">
            <Label htmlFor="inventory-show-kpis" className="text-sm font-normal">
              Mostrar KPI&apos;s
            </Label>
            <Switch
              id="inventory-show-kpis"
              checked={showKpis}
              onCheckedChange={setShowKpis}
            />
          </div>
        </div>

        <TabsContent value="inventario" keepMounted>
          <div className="flex flex-col gap-4">
            {showKpis ? (
              <InventorySummary
                ingredients={initialIngredients}
                report={inventoryReport}
                branch={branch}
                branches={branches}
              />
            ) : null}
            <IngredientsTable
              idPrefix="ingredients"
              ingredients={initialIngredients}
              branch={branch}
              global={branch === null}
              canManage={canManage}
              onCreate={openCreate}
              onBulkCreate={() => setBulkCreating(true)}
              onImportCsv={() => setImportingCsv(true)}
              onEdit={openEdit}
              categories={categories}
              locations={locations}
            />
          </div>
        </TabsContent>

        <TabsContent value="kardex" keepMounted>
          <KardexTable movements={initialMovements} branch={branch} />
        </TabsContent>

        {showTickets ? (
          <TabsContent value="tickets">
            <IntelTicketsTab />
          </TabsContent>
        ) : null}
      </Tabs>

      {canManage ? (
        <>
          <IngredientDialog
            key={`create-${ingredientEpoch}`}
            open={creating}
            onOpenChange={setCreating}
            ingredient={null}
            categories={categories}
            locations={locations}
            ingredients={initialIngredients}
            articleCategories={articleCategories}
            branchName={branch?.name ?? null}
            onSaveSuccess={() => {
              createSavedRef.current = true
            }}
          />

          <IngredientDialog
            key={`edit-${editing?.id ?? "none"}-${ingredientEpoch}`}
            open={editingOpen}
            onOpenChange={(open) => {
              if (!open) setEditingOpen(false)
            }}
            ingredient={editing}
            categories={categories}
            locations={locations}
            ingredients={initialIngredients}
            articleCategories={articleCategories}
            branchName={branch?.name ?? null}
            onSaveSuccess={() => {
              editSavedRef.current = true
            }}
          />
        </>
      ) : null}

      {canManage && bulkCreating ? (
        <BulkIngredientsDialog
          open
          onOpenChange={(open) => {
            if (!open) setBulkCreating(false)
          }}
          categories={categories}
          locations={locations}
          branchName={branch?.name ?? null}
        />
      ) : null}

      {canManage && importingCsv ? (
        <ImportIngredientsDialog
          open
          onOpenChange={(open) => {
            if (!open) setImportingCsv(false)
          }}
          branchName={branch?.name ?? null}
          existingNames={initialIngredients.map((ingredient) => ingredient.name)}
        />
      ) : null}
    </div>
  )
}