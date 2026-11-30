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

test("propina cobrada con el pago no queda pendiente", async ({ page }) => {
  test.setTimeout(120_000)
  test.skip(
    test.info().project.name !== "desktop-1440x900",
    "Flujo completo una sola vez"
  )

  const productId = await findOrCreateProduct(page)
  const customerName = `E2E Propina Pago ${Date.now()}`
  const created = await page.request.post(`${API_URL}/orders`, {
    headers,
    data: {
      channel: "COUNTER",
      isTakeaway: true,
      customerName,
      idempotencyKey: `e2e-tip-payment-order-${Date.now()}`,
    },
  })

  expect(created.ok()).toBeTruthy()
  const order = (await created.json()) as { id: string }

  const roundResponse = await page.request.post(
    `${API_URL}/orders/${order.id}/rounds`,
    {
      headers,
      data: {
        items: [{ itemId: productId, quantity: 1 }],
        idempotencyKey: `e2e-tip-payment-round-${Date.now()}`,
      },
    }
  )
  expect(roundResponse.ok()).toBeTruthy()
  const round = (await roundResponse.json()) as { id: string }

  for (const status of ["PREPARING", "READY", "DELIVERED"]) {
    const transition = await page.request.patch(
      `${API_URL}/orders/${order.id}/rounds/${round.id}/status`,
      { headers, data: { status } }
    )
    expect(transition.ok()).toBeTruthy()
  }

  const current = await page.request.get(`${API_URL}/orders/${order.id}`, {
    headers,
  })
  const currentOrder = (await current.json()) as { total: string }
  const total = Number(currentOrder.total)

  const payment = await page.request.post(
    `${API_URL}/orders/${order.id}/payments`,
    {
      headers,
      data: {
        method: "CASH",
        amount: total,
        tipAmount: 10,
        cashReceived: total + 10,
        confirm: true,
        idempotencyKey: `e2e-tip-payment-${Date.now()}`,
      },
    }
  )
  expect(payment.ok()).toBeTruthy()

  const afterPayment = await page.request.get(
    `${API_URL}/orders/${order.id}`,
    { headers }
  )
  const paidOrder = (await afterPayment.json()) as {
    status: string
    payments: Array<{ amount: string; tipAmount: string }>
  }
  expect(paidOrder.status).toBe("CLOSED")
  expect(Number(paidOrder.payments[0]?.tipAmount)).toBe(10)
  expect(Number(paidOrder.payments[0]?.amount)).toBe(total)

  const pending = await page.request.get(`${API_URL}/orders/pending-tips`, {
    headers,
  })
  expect(pending.ok()).toBeTruthy()
  const pendingList = (await pending.json()) as Array<{ id: string }>
  expect(pendingList.some((entry) => entry.id === order.id)).toBe(false)
})

test("propina posterior al cierre", async ({ page }) => {
  test.setTimeout(120_000)
  test.skip(
    test.info().project.name !== "desktop-1440x900",
    "Flujo completo una sola vez"
  )

  const productId = await findOrCreateProduct(page)
  const customerName = `E2E Propina ${Date.now()}`
  const created = await page.request.post(`${API_URL}/orders`, {
    headers,
    data: {
      channel: "COUNTER",
      isTakeaway: true,
      customerName,
      idempotencyKey: `e2e-tip-order-${Date.now()}`,
    },
  })

  expect(created.ok()).toBeTruthy()
  const order = (await created.json()) as { id: string; total: string }

  const roundResponse = await page.request.post(
    `${API_URL}/orders/${order.id}/rounds`,
    {
      headers,
      data: {
        items: [{ itemId: productId, quantity: 1 }],
        idempotencyKey: `e2e-tip-round-${Date.now()}`,
      },
    }
  )

  expect(roundResponse.ok()).toBeTruthy()
  const round = (await roundResponse.json()) as { id: string }

  for (const status of ["PREPARING", "READY", "DELIVERED"]) {
    const transition = await page.request.patch(
      `${API_URL}/orders/${order.id}/rounds/${round.id}/status`,
      { headers, data: { status } }
    )
    expect(transition.ok()).toBeTruthy()
  }

  const current = await page.request.get(`${API_URL}/orders/${order.id}`, {
    headers,
  })
  expect(current.ok()).toBeTruthy()
  const currentOrder = (await current.json()) as { total: string }

  const payment = await page.request.post(
    `${API_URL}/orders/${order.id}/payments`,
    {
      headers,
      data: {
        method: "CASH",
        amount: Number(currentOrder.total),
        confirm: true,
        idempotencyKey: `e2e-tip-payment-${Date.now()}`,
      },
    }
  )

  expect(payment.ok()).toBeTruthy()

  const afterPayment = await page.request.get(`${API_URL}/orders/${order.id}`, {
    headers,
  })
  const paidOrder = (await afterPayment.json()) as {
    status: string
    closedAt: string | null
  }

  if (paidOrder.status === "OPEN") {
    const closed = await page.request.post(
      `${API_URL}/orders/${order.id}/close`,
      { headers }
    )
    expect(closed.ok()).toBeTruthy()
  }

  const pendingBefore = await page.request.get(
    `${API_URL}/orders/pending-tips`,
    { headers }
  )
  expect(pendingBefore.ok()).toBeTruthy()
  const beforeList = (await pendingBefore.json()) as Array<{ id: string }>
  expect(beforeList.some((entry) => entry.id === order.id)).toBe(true)

  await openRoute(page, "/pos")
  await page
    .getByRole("button", { name: /Cuentas pendientes/ })
    .first()
    .click()
  await expect(page.getByText("Cuentas pendientes").first()).toBeVisible()

  const row = page
    .locator('[data-slot="item"]')
    .filter({ hasText: customerName })
    .first()
  await expect(row).toBeVisible()
  await expect(
    row.getByRole("button", { name: "Ver comanda" })
  ).toHaveCount(0)
  await row.getByRole("button", { name: "Propina" }).click()

  const tipDialog = page
    .locator('[data-slot="dialog-content"]')
    .filter({ hasText: "Registrar propina" })
  await expect(tipDialog).toBeVisible()
  await tipDialog.getByLabel("Propina").fill("10")
  await tipDialog
    .getByRole("button", { name: "Registrar propina" })
    .click()
  await expect(page.getByText("Propina registrada")).toBeVisible()
  await expect(row).toHaveCount(0)

  const pendingAfter = await page.request.get(
    `${API_URL}/orders/pending-tips`,
    { headers }
  )
  const afterList = (await pendingAfter.json()) as Array<{ id: string }>
  expect(afterList.some((entry) => entry.id === order.id)).toBe(false)

  const detail = await page.request.get(`${API_URL}/orders/${order.id}`, {
    headers,
  })
  const detailOrder = (await detail.json()) as {
    payments: Array<{ tipAmount: string }>
  }
  expect(Number(detailOrder.payments[0]?.tipAmount)).toBe(10)

  const duplicate = await page.request.post(
    `${API_URL}/orders/${order.id}/tip`,
    { headers, data: { amount: 5 } }
  )
  expect(duplicate.status()).toBe(409)
})
