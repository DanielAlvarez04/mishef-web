import { expect, test } from "@playwright/test"

import { openRoute } from "./helpers"

const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001/v1"
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000"
const PRODUCT_NAME = "E2E Comanda Rendimiento"
const PRODUCT_SKU = "E2E-POS-PERF"
const headers = { Origin: BASE_URL }

async function findOrCreateProduct(page: import("@playwright/test").Page) {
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

test.describe("mesas · juntar y separar", () => {
  let orderId: string | null = null
  let branchHeaders: Record<string, string> = headers

  test.afterEach(async ({ page }) => {
    if (orderId) {
      await page.request.patch(`${API_URL}/orders/${orderId}/cancel`, {
        headers: branchHeaders,
        data: { reason: "Limpieza E2E de juntar y separar mesas" },
      })
      orderId = null
    }
  })

  test("junta desde la comanda y separa sin fusionar cuentas", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    const branchesResponse = await page.request.get(`${API_URL}/branches`, {
      headers,
    })
    expect(branchesResponse.ok()).toBeTruthy()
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
    expect(tablesResponse.ok()).toBeTruthy()
    const tables = (await tablesResponse.json()) as Array<{
      id: string
      number: string
      isActive: boolean
      activeOrders: Array<{ id: string }>
    }>
    const free = tables
      .filter((table) => table.isActive && table.activeOrders.length === 0)
      .slice(0, 2)

    expect(free.length).toBe(2)

    const customerName = `E2E Grupo ${Date.now()}`
    const created = await page.request.post(`${API_URL}/orders`, {
      headers: branchHeaders,
      data: {
        channel: "DINE_IN",
        tableIds: [free[0].id],
        customerName,
        partySize: 2,
        idempotencyKey: `e2e-group-${Date.now()}`,
      },
    })

    expect(created.ok()).toBeTruthy()
    const order = (await created.json()) as { id: string }
    orderId = order.id

    const productId = await findOrCreateProduct(page)
    const round = await page.request.post(
      `${API_URL}/orders/${order.id}/rounds`,
      {
        headers: branchHeaders,
        data: {
          items: [{ itemId: productId, quantity: 1 }],
          idempotencyKey: `e2e-group-round-${Date.now()}`,
        },
      }
    )
    expect(round.ok()).toBeTruthy()

    const joined = await page.request.post(`${API_URL}/order-groups/join`, {
      headers: branchHeaders,
      data: {
        tableIds: [free[0].id, free[1].id],
        orderId: order.id,
      },
    })
    expect(joined.ok()).toBeTruthy()

    await openRoute(page, "/pos")

    const dismiss = page.getByRole("button", { name: "Entendido" })
    if (await dismiss.count()) await dismiss.click()

    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()

    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: customerName })
      .first()
    await expect(row).toBeVisible()
    await row.getByRole("button", { name: "Ver comanda" }).click()
    await page.waitForTimeout(2500)

    // Juntar se puede usar desde una comanda nueva o abierta.
    await expect(
      page.locator('button[aria-label="Juntar mesas"]')
    ).toBeVisible()

    // La mesa principal muestra el grupo unido.
    await expect(page.locator("#pos-table")).toContainText(
      `Mesa ${free[0].number}`
    )
    await expect(page.locator("#pos-table")).toContainText(
      `Mesa ${free[1].number}`
    )

    // El paso previo de cobro ofrece “Todo junto” y las cuentas.
    await page.getByRole("button", { name: "Cobrar", exact: true }).click()
    const chargeDialog = page.getByRole("dialog")
    await expect(chargeDialog.getByText("Todo junto").first()).toBeVisible()
    await expect(
      chargeDialog.getByText(new RegExp(`Mesa ${free[0].number}`)).first()
    ).toBeVisible()
    await chargeDialog.getByRole("button", { name: "Cerrar" }).click()
    await expect(chargeDialog).toHaveCount(0)

    await page
      .locator('button[aria-label="Separar mesas"]')
      .first()
      .click()

    const dialog = page.getByRole("dialog")
    await expect(dialog.getByText("Separar mesas").first()).toBeVisible()

    const canvas = dialog.getByRole("group", { name: "Plano del salón" })
    const secondNode = canvas.getByRole("button", {
      name: new RegExp(`^Mesa ${free[1].number}`),
    })
    await expect(secondNode).toBeVisible()
    await secondNode.click()

    const confirm = dialog.getByRole("button", { name: "Separar mesas" })
    await expect(confirm).toBeEnabled()
    await confirm.click()

    await expect(page.getByText("Mesas separadas")).toBeVisible({
      timeout: 30000,
    })
    await expect(
      page.locator('button[aria-label="Separar mesas"]')
    ).toHaveCount(0)

    const updated = await page.request.get(`${API_URL}/orders/${order.id}`, {
      headers: branchHeaders,
    })
    expect(updated.ok()).toBeTruthy()
    const updatedOrder = (await updated.json()) as {
      groupId: string | null
      tables: Array<{ tableId: string }>
    }
    expect(updatedOrder.groupId).toBeNull()
    expect(updatedOrder.tables).toHaveLength(1)
    expect(updatedOrder.tables[0]?.tableId).toBe(free[0].id)
  })
})
