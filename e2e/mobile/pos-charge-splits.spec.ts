import { expect, test, type Page } from "@playwright/test"

import { openRoute } from "./helpers"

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

test.describe("cobro · cuenta completa", () => {
  let orderId: string | null = null
  let branchHeaders: Record<string, string> = headers

  test.afterEach(async ({ page }) => {
    if (!orderId) return

    await page.request.patch(`${API_URL}/orders/${orderId}/cancel`, {
      headers: branchHeaders,
      data: { reason: "Limpieza E2E de cuenta completa" },
    })
    orderId = null
  })

  test("cancelar la división al volver a cuenta completa", async ({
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
    const table = tables.find(
      (entry) => entry.isActive && entry.activeOrders.length === 0
    )

    expect(table).toBeTruthy()

    const productId = await findOrCreateProduct(page)
    const stamp = Date.now()
    const customerName = `E2E Completa ${stamp}`
    const created = await page.request.post(`${API_URL}/orders`, {
      headers: branchHeaders,
      data: {
        channel: "DINE_IN",
        tableIds: [table!.id],
        customerName,
        partySize: 2,
        idempotencyKey: `e2e-complete-${stamp}`,
      },
    })

    expect(created.ok()).toBeTruthy()
    orderId = ((await created.json()) as { id: string }).id

    const round = await page.request.post(
      `${API_URL}/orders/${orderId}/rounds`,
      {
        headers: branchHeaders,
        data: {
          items: [{ itemId: productId, quantity: 1 }],
          idempotencyKey: `e2e-complete-round-${stamp}`,
        },
      }
    )
    expect(round.ok()).toBeTruthy()

    const split = await page.request.post(
      `${API_URL}/orders/${orderId}/splits`,
      {
        headers: branchHeaders,
        data: { mode: "EQUAL", parts: 2 },
      }
    )
    expect(split.ok()).toBeTruthy()

    await openRoute(page, "/pos")

    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()
    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: customerName })
      .first()
    await row.getByRole("button", { name: "Cobrar cuenta" }).click()

    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText("Cuenta completa").first()).toBeVisible()

    await dialog
      .getByRole("button", { name: "Cuenta completa", exact: true })
      .click()

    await expect
      .poll(
        async () => {
          const response = await page.request.get(
            `${API_URL}/orders/${orderId}/splits`,
            { headers: branchHeaders }
          )

          return ((await response.json()) as unknown[]).length
        },
        { timeout: 15000 }
      )
      .toBe(0)

    await expect(
      dialog.getByRole("button", { name: "Parte 1 de 2" })
    ).toHaveCount(0)

    await page.keyboard.press("Escape")
  })
})
