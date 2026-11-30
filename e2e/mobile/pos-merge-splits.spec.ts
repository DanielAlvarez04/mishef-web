import { expect, test, type Page } from "@playwright/test"

const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001/v1"
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000"
const PRODUCT_NAME = "E2E Comanda Rendimiento"
const PRODUCT_SKU = "E2E-POS-PERF"
const headers = { Origin: BASE_URL }

async function findOrCreateProduct(page: Page) {
  const existing = await page.request.get(
    `${API_URL}/catalog/items?search=${encodeURIComponent(PRODUCT_NAME)}`,
    { headers }
  )

  if (existing.ok()) {
    const items = (await existing.json()) as Array<{ id: string; name: string }>
    const match = items.find((item) => item.name === PRODUCT_NAME)

    if (match) return match.id
  }

  const created = await page.request.post(`${API_URL}/catalog/items`, {
    headers,
    data: {
      name: PRODUCT_NAME,
      sku: PRODUCT_SKU,
      price: 10,
      taxRate: 0,
      prepMinutes: 5,
    },
  })

  expect(created.ok()).toBeTruthy()
  return ((await created.json()) as { id: string }).id
}

test.describe("mesas · juntar con división", () => {
  let targetId: string | null = null
  let sourceId: string | null = null
  let branchHeaders: Record<string, string> = headers

  test.afterEach(async ({ page }) => {
    for (const id of [targetId, sourceId]) {
      if (!id) continue

      await page.request.patch(`${API_URL}/orders/${id}/cancel`, {
        headers: branchHeaders,
        data: { reason: "Limpieza E2E de merge con división" },
      })
    }

    targetId = null
    sourceId = null
  })

  test("junta cuentas con una división sin pagos", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    const branchesResponse = await page.request.get(`${API_URL}/branches`, {
      headers,
    })
    const branches = (await branchesResponse.json()) as Array<{
      id: string
      name: string
    }>
    const branch = branches.find((entry) => entry.name === "E2E Sucursal")

    expect(branch).toBeTruthy()
    branchHeaders = { ...headers, "x-branch-id": branch!.id }
    await page.context().addCookies([
      {
        name: "np_branch",
        value: branch!.id,
        domain: "localhost",
        path: "/",
      },
    ])

    const tablesResponse = await page.request.get(`${API_URL}/tables`, {
      headers: branchHeaders,
    })
    const tables = (await tablesResponse.json()) as Array<{
      id: string
      isActive: boolean
      activeOrders: Array<{ id: string }>
    }>
    const free = tables
      .filter((table) => table.isActive && table.activeOrders.length === 0)
      .slice(0, 2)

    expect(free.length).toBe(2)

    const productId = await findOrCreateProduct(page)
    const stamp = Date.now()

    const createOrder = async (tableId: string, suffix: string) => {
      const response = await page.request.post(`${API_URL}/orders`, {
        headers: branchHeaders,
        data: {
          channel: "DINE_IN",
          tableIds: [tableId],
          partySize: 2,
          idempotencyKey: `e2e-merge-${stamp}-${suffix}`,
        },
      })

      expect(response.ok()).toBeTruthy()
      return ((await response.json()) as { id: string }).id
    }

    targetId = await createOrder(free[0].id, "target")
    sourceId = await createOrder(free[1].id, "source")

    for (const id of [targetId, sourceId]) {
      const round = await page.request.post(
        `${API_URL}/orders/${id}/rounds`,
        {
          headers: branchHeaders,
          data: {
            items: [{ itemId: productId, quantity: 1 }],
            idempotencyKey: `e2e-merge-round-${stamp}-${id}`,
          },
        }
      )

      expect(round.ok()).toBeTruthy()
    }

    const split = await page.request.post(
      `${API_URL}/orders/${sourceId}/splits`,
      {
        headers: branchHeaders,
        data: { mode: "EQUAL", parts: 2 },
      }
    )
    expect(split.ok()).toBeTruthy()

    const merged = await page.request.post(
      `${API_URL}/orders/${targetId}/merge`,
      {
        headers: branchHeaders,
        data: { sourceOrderId: sourceId },
      }
    )
    expect(merged.ok()).toBeTruthy()

    const targetResponse = await page.request.get(
      `${API_URL}/orders/${targetId}`,
      { headers: branchHeaders }
    )
    const target = (await targetResponse.json()) as {
      tables: Array<{ tableId: string }>
    }
    expect(target.tables).toHaveLength(2)

    const sourceResponse = await page.request.get(
      `${API_URL}/orders/${sourceId}`,
      { headers: branchHeaders }
    )
    const source = (await sourceResponse.json()) as { status: string }
    expect(source.status).toBe("CANCELLED")

    const sourceSplits = await page.request.get(
      `${API_URL}/orders/${sourceId}/splits`,
      { headers: branchHeaders }
    )
    expect(await sourceSplits.json()).toEqual([])

    const targetSplits = await page.request.get(
      `${API_URL}/orders/${targetId}/splits`,
      { headers: branchHeaders }
    )
    const splits = (await targetSplits.json()) as Array<{ mode: string }>
    expect(splits).toHaveLength(2)
    expect(splits.every((entry) => entry.mode === "CUSTOM")).toBeTruthy()
  })
})
