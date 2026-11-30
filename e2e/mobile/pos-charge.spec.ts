import { expect, test, type Page } from "@playwright/test"

import { openRoute } from "./helpers"

const API_URL = process.env.E2E_API_URL ?? "http://localhost:3001/v1"
const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000"
const PRODUCT_NAME = "E2E Comanda Rendimiento"
const PRODUCT_SKU = "E2E-POS-PERF"
const headers = { Origin: BASE_URL }

async function findOrCreateProduct(page: Page): Promise<string> {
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

test.describe("cobro · stepper", () => {
  let orderId: string | null = null

  test.afterEach(async ({ page }) => {
    if (!orderId) return

    await page.request.patch(`${API_URL}/orders/${orderId}/cancel`, {
      headers,
      data: { reason: "Limpieza E2E del stepper" },
    })
    orderId = null
  })

  test("usa el cambio como propina y actualiza el total", async ({ page }) => {
    test.skip(
      test.info().project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    const productId = await findOrCreateProduct(page)
    const customerName = `E2E Propina cambio ${Date.now()}`
    const created = await page.request.post(`${API_URL}/orders`, {
      headers,
      data: {
        channel: "COUNTER",
        isTakeaway: true,
        customerName,
        idempotencyKey: `e2e-tip-change-order-${Date.now()}`,
      },
    })

    expect(created.ok()).toBeTruthy()
    const order = (await created.json()) as { id: string }
    orderId = order.id

    const round = await page.request.post(
      `${API_URL}/orders/${order.id}/rounds`,
      {
        headers,
        data: {
          items: [{ itemId: productId, quantity: 1 }],
          idempotencyKey: `e2e-tip-change-round-${Date.now()}`,
        },
      }
    )
    expect(round.ok()).toBeTruthy()

    const detail = await page.request.get(`${API_URL}/orders/${order.id}`, {
      headers,
    })
    const total = Number(((await detail.json()) as { total: string }).total)

    await openRoute(page, "/pos")
    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()

    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: customerName })
      .first()
    await expect(row).toBeVisible()
    await row.getByRole("button", { name: "Cobrar cuenta" }).click()

    const dialog = page.getByRole("dialog").first()
    await dialog.getByRole("button", { name: "Continuar" }).click()

    const amount = dialog.locator("#payment-amount")
    const cash = dialog.locator("#payment-cash")
    const tip = dialog.locator("#payment-tip")

    await expect(amount).toHaveAttribute("inputMode", "decimal")
    await cash.fill((total + 20).toFixed(2))
    await dialog
      .getByRole("button", { name: "Usar cambio como propina" })
      .click()

    await expect(tip).toHaveValue("20.00")
    await expect(
      dialog.getByText("Total a cobrar", { exact: true }).locator("..")
    ).toContainText(`MXN ${(total + 20).toFixed(2)}`)

    await page.keyboard.press("Escape")
  })

  test("muestra pasos con iconos y progreso", async ({ page }) => {
    test.skip(
      test.info().project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    const productId = await findOrCreateProduct(page)
    const customerName = `E2E Stepper ${Date.now()}`
    const created = await page.request.post(`${API_URL}/orders`, {
      headers,
      data: {
        channel: "COUNTER",
        isTakeaway: true,
        customerName,
        idempotencyKey: `e2e-stepper-order-${Date.now()}`,
      },
    })

    expect(created.ok()).toBeTruthy()
    const order = (await created.json()) as { id: string }
    orderId = order.id

    const round = await page.request.post(
      `${API_URL}/orders/${order.id}/rounds`,
      {
        headers,
        data: {
          items: [{ itemId: productId, quantity: 1 }],
          idempotencyKey: `e2e-stepper-round-${Date.now()}`,
        },
      }
    )
    expect(round.ok()).toBeTruthy()

    await openRoute(page, "/pos")
    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()

    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: customerName })
      .first()
    await expect(row).toBeVisible()
    await row.getByRole("button", { name: "Cobrar cuenta" }).click()

    await expect(
      page.getByRole("progressbar", { name: "Progreso del cobro" })
    ).toBeVisible()
    await expect(
      page
        .locator('[data-slot="dialog-content"] .scroll-fade-y')
        .first()
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Repaso" })).toHaveAttribute(
      "aria-current",
      "step"
    )
    await expect(page.getByRole("button", { name: "Pago" })).toBeVisible()
    await expect(page.getByRole("button", { name: "Cierre" })).toBeVisible()

    await page.keyboard.press("Escape")
  })
})
