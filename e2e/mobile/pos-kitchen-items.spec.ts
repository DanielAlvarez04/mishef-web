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
      prepMinutes: 10,
    },
  })

  expect(created.ok()).toBeTruthy()
  return ((await created.json()) as { id: string }).id
}

async function setPolicy(page: Page, policy: "PER_ITEM" | "TOGETHER") {
  const response = await page.request.patch(
    `${API_URL}/kitchen/delivery-policy`,
    { headers, data: { policy } }
  )
  expect(response.ok()).toBeTruthy()
}

async function createRoundOrder(
  page: Page,
  productId: string,
  label: string,
  lines = 2
) {
  const customerName = `E2E ${label} ${Date.now()}`
  const created = await page.request.post(`${API_URL}/orders`, {
    headers,
    data: {
      channel: "COUNTER",
      isTakeaway: true,
      customerName,
      idempotencyKey: `e2e-kitchen-items-order-${Date.now()}`,
    },
  })

  expect(created.ok()).toBeTruthy()
  const order = (await created.json()) as { id: string }

  const roundResponse = await page.request.post(
    `${API_URL}/orders/${order.id}/rounds`,
    {
      headers,
      data: {
        items: Array.from({ length: lines }, () => ({
          itemId: productId,
          quantity: 1,
        })),
        idempotencyKey: `e2e-kitchen-items-round-${Date.now()}`,
      },
    }
  )

  expect(roundResponse.ok()).toBeTruthy()

  const detail = await page.request.get(`${API_URL}/orders/${order.id}`, {
    headers,
  })
  expect(detail.ok()).toBeTruthy()
  const detailOrder = (await detail.json()) as {
    rounds: Array<{
      id: string
      items: Array<{ id: string }>
    }>
  }

  return {
    orderId: order.id,
    roundId: detailOrder.rounds[0].id,
    itemIds: detailOrder.rounds[0].items.map((item) => item.id),
    customerName,
  }
}

async function kitchenItems(page: Page, orderId: string) {
  const response = await page.request.get(`${API_URL}/kitchen/items`, {
    headers,
  })
  expect(response.ok()).toBeTruthy()

  return ((await response.json()) as Array<{
    id: string
    orderId: string
    status: string
    held: boolean
    prepMinutes: number
    releasedAt: string | null
    policy: string
  }>).filter((item) => item.orderId === orderId)
}

async function ticketsForOrder(page: Page, orderId: string) {
  const response = await page.request.get(`${API_URL}/kitchen/tickets`, {
    headers,
  })
  expect(response.ok()).toBeTruthy()
  const board = (await response.json()) as {
    tickets: Array<{
      id: string
      status: string
      items: Array<{ orderItem: { id: string }; status: string }>
      orderRound: { order: { id: string } }
    }>
  }

  return board.tickets.filter(
    (ticket) => ticket.orderRound.order.id === orderId
  )
}

test.describe("cocina · por artículo", () => {
  let orderIds: string[] = []
  let originalPolicy: "PER_ITEM" | "TOGETHER" = "TOGETHER"
  let originalMode: "GENERAL" | "ADVANCED" = "GENERAL"

  test.beforeEach(async ({ page }) => {
    test.skip(
      test.info().project.name !== "desktop-1440x900",
      "Flujo de API una sola vez"
    )

    const config = await page.request.get(`${API_URL}/kitchen/config`, {
      headers,
    })
    expect(config.ok()).toBeTruthy()
    const payload = (await config.json()) as {
      deliveryPolicy?: "PER_ITEM" | "TOGETHER"
      mode?: "GENERAL" | "ADVANCED"
    }
    originalPolicy = payload.deliveryPolicy ?? "TOGETHER"
    originalMode = payload.mode ?? "GENERAL"
  })

  test.afterEach(async ({ page }) => {
    for (const id of orderIds) {
      await page.request.patch(`${API_URL}/orders/${id}/cancel`, {
        headers,
        data: { reason: "Limpieza E2E por artículo" },
      })
    }
    orderIds = []
    await setPolicy(page, originalPolicy)
    await page.request.patch(`${API_URL}/kitchen/mode`, {
      headers,
      data: { mode: originalMode },
    })
  })

  test("junta: retiene listos y libera al completar la ronda", async ({
    page,
  }) => {
    await setPolicy(page, "TOGETHER")
    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "Junta")
    orderIds.push(order.orderId)

    let items = await kitchenItems(page, order.orderId)
    expect(items).toHaveLength(2)
    expect(items.every((item) => item.status === "PENDING")).toBe(true)
    expect(items[0].prepMinutes).toBeGreaterThan(0)
    expect(items[0].policy).toBe("TOGETHER")

    const first = items[0].id
    const second = items[1].id

    let response = await page.request.patch(
      `${API_URL}/kitchen/items/${first}/status`,
      { headers, data: { status: "PREPARING" } }
    )
    expect(response.ok()).toBeTruthy()

    response = await page.request.patch(
      `${API_URL}/kitchen/items/${first}/status`,
      { headers, data: { status: "READY" } }
    )
    expect(response.ok()).toBeTruthy()

    items = await kitchenItems(page, order.orderId)
    expect(items.find((item) => item.id === first)).toMatchObject({
      status: "READY",
      held: true,
    })

    response = await page.request.patch(
      `${API_URL}/kitchen/items/${second}/status`,
      { headers, data: { status: "PREPARING" } }
    )
    expect(response.ok()).toBeTruthy()
    response = await page.request.patch(
      `${API_URL}/kitchen/items/${second}/status`,
      { headers, data: { status: "READY" } }
    )
    expect(response.ok()).toBeTruthy()

    items = await kitchenItems(page, order.orderId)
    expect(items.every((item) => item.status === "READY")).toBe(true)
    expect(items.every((item) => item.held === false)).toBe(true)
    expect(items.every((item) => item.releasedAt !== null)).toBe(true)

    const readyOrder = await page.request.get(
      `${API_URL}/orders/${order.orderId}`,
      { headers }
    )
    expect(
      ((await readyOrder.json()) as { rounds: Array<{ status: string }> })
        .rounds[0].status
    ).toBe("READY")

    for (const item of items) {
      const delivered = await page.request.post(
        `${API_URL}/kitchen/items/${item.id}/deliver`,
        { headers }
      )
      expect(delivered.ok()).toBeTruthy()
    }

    const deliveredOrder = await page.request.get(
      `${API_URL}/orders/${order.orderId}`,
      { headers }
    )
    expect(
      ((await deliveredOrder.json()) as {
        rounds: Array<{ status: string }>
      }).rounds[0].status
    ).toBe("DELIVERED")

    const stats = await page.request.get(`${API_URL}/kitchen/prep-stats`, {
      headers,
    })
    expect(stats.ok()).toBeTruthy()
    const statsPayload = (await stats.json()) as {
      itemSamples: number
      averageMinutes: number | null
      averageDeliveryMinutes: number | null
    }
    expect(statsPayload.itemSamples).toBeGreaterThanOrEqual(2)
    expect(statsPayload.averageMinutes).not.toBeNull()
    expect(statsPayload.averageDeliveryMinutes).not.toBeNull()
  })

  test("por artículo: listo no se retiene y aparece para entregar", async ({
    page,
  }) => {
    await setPolicy(page, "PER_ITEM")
    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "PorArtículo")
    orderIds.push(order.orderId)

    const items = await kitchenItems(page, order.orderId)
    expect(items).toHaveLength(2)
    const first = items[0].id

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "PREPARING" },
    })
    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "READY" },
    })

    const afterReady = await kitchenItems(page, order.orderId)
    expect(afterReady.find((item) => item.id === first)).toMatchObject({
      status: "READY",
      held: false,
    })

    const delivery = await page.request.get(
      `${API_URL}/kitchen/items?delivery=1`,
      { headers }
    )
    expect(delivery.ok()).toBeTruthy()
    const readyIds = ((await delivery.json()) as Array<{ id: string }>).map(
      (item) => item.id
    )
    expect(readyIds).toContain(first)

    const delivered = await page.request.post(
      `${API_URL}/kitchen/items/${first}/deliver`,
      { headers }
    )
    expect(delivered.ok()).toBeTruthy()

    const afterDeliver = await page.request.get(
      `${API_URL}/orders/${order.orderId}`,
      { headers }
    )
    const deliveredOrder = (await afterDeliver.json()) as {
      rounds: Array<{ items: Array<{ id: string; kitchenStatus: string }> }>
    }
    expect(
      deliveredOrder.rounds[0].items.find((item) => item.id === first)
        ?.kitchenStatus
    ).toBe("DELIVERED")
  })

  test("junta: adelantar un artículo retenido", async ({ page }) => {
    await setPolicy(page, "TOGETHER")
    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "Adelantar")
    orderIds.push(order.orderId)

    const items = await kitchenItems(page, order.orderId)
    const first = items[0].id
    const second = items[1].id

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "PREPARING" },
    })
    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "READY" },
    })

    let held = await kitchenItems(page, order.orderId)
    expect(held.find((item) => item.id === first)?.held).toBe(true)

    const release = await page.request.post(
      `${API_URL}/kitchen/items/${first}/release`,
      { headers, data: { reason: "El cliente pidió su plato" } }
    )
    expect(release.ok()).toBeTruthy()

    held = await kitchenItems(page, order.orderId)
    expect(held.find((item) => item.id === first)).toMatchObject({
      status: "READY",
      held: false,
    })
    expect(held.find((item) => item.id === second)?.status).toBe("PENDING")

    const delivery = await page.request.get(
      `${API_URL}/kitchen/items?delivery=1`,
      { headers }
    )
    const deliveryIds = ((await delivery.json()) as Array<{ id: string }>).map(
      (item) => item.id
    )
    expect(deliveryIds).toContain(first)
    expect(deliveryIds).not.toContain(second)

    const delivered = await page.request.post(
      `${API_URL}/kitchen/items/${first}/deliver`,
      { headers }
    )
    expect(delivered.ok()).toBeTruthy()
  })

  test("avanzado: mover un artículo refleja el ticket de estación", async ({
    page,
  }) => {
    await setPolicy(page, "TOGETHER")
    const mode = await page.request.patch(`${API_URL}/kitchen/mode`, {
      headers,
      data: { mode: "ADVANCED" },
    })
    expect(mode.ok()).toBeTruthy()

    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "Avanzado")
    orderIds.push(order.orderId)

    const items = await kitchenItems(page, order.orderId)
    expect(items).toHaveLength(2)

    const first = items[0].id
    const second = items[1].id

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "PREPARING" },
    })

    let tickets = await ticketsForOrder(page, order.orderId)
    let ticket = tickets.find((entry) =>
      entry.items.some((item) => item.orderItem.id === first)
    )
    expect(ticket).toBeTruthy()
    expect(ticket?.status).toBe("PREPARING")
    expect(
      ticket?.items.find((item) => item.orderItem.id === first)?.status
    ).toBe("PREPARING")

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "READY" },
    })

    tickets = await ticketsForOrder(page, order.orderId)
    ticket = tickets.find((entry) =>
      entry.items.some((item) => item.orderItem.id === first)
    )
    expect(ticket?.status).toBe(
      (ticket?.items.length ?? 0) > 1 ? "PREPARING" : "READY"
    )

    await page.request.patch(`${API_URL}/kitchen/items/${second}/status`, {
      headers,
      data: { status: "PREPARING" },
    })
    await page.request.patch(`${API_URL}/kitchen/items/${second}/status`, {
      headers,
      data: { status: "READY" },
    })

    const readyTickets = await ticketsForOrder(page, order.orderId)
    expect(readyTickets.every((entry) => entry.status === "READY")).toBe(true)

    await page.request.post(`${API_URL}/kitchen/items/${first}/deliver`, {
      headers,
    })
    await page.request.post(`${API_URL}/kitchen/items/${second}/deliver`, {
      headers,
    })

    const deliveredTickets = await ticketsForOrder(page, order.orderId)
    expect(
      deliveredTickets.every((entry) => entry.status === "DELIVERED")
    ).toBe(true)
  })

  test("pestaña por artículo: empezar, listo y adelantar", async ({ page }) => {
    await setPolicy(page, "TOGETHER")
    await page.request.patch(`${API_URL}/kitchen/mode`, {
      headers,
      data: { mode: "GENERAL" },
    })

    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "Pestaña")
    orderIds.push(order.orderId)

    await openRoute(page, "/kitchen")
    await page.getByRole("tab", { name: /Por artículo/ }).click()

    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: order.customerName })
      .first()
    await expect(row).toBeVisible()
    await expect(row.getByText("Pendiente", { exact: true })).toBeVisible()

    await row.getByRole("button", { name: "Empezar" }).click()
    await expect(row.getByText("Preparando", { exact: true })).toBeVisible()

    await row.getByRole("button", { name: "Marcar listo" }).click()
    await expect(row.getByText("Listo en espera")).toBeVisible()

    await row.getByRole("button", { name: "Adelantar" }).click()
    await expect(
      row.getByText("Esperando entrega en el POS")
    ).toBeVisible()
  })

  test("pestaña por artículo muestra entregados recientes", async ({ page }) => {
    await setPolicy(page, "PER_ITEM")
    await page.request.patch(`${API_URL}/kitchen/mode`, {
      headers,
      data: { mode: "GENERAL" },
    })

    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "Entregados")
    orderIds.push(order.orderId)

    const items = await kitchenItems(page, order.orderId)
    const first = items[0].id

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "PREPARING" },
    })
    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "READY" },
    })
    const delivered = await page.request.post(
      `${API_URL}/kitchen/items/${first}/deliver`,
      { headers }
    )
    expect(delivered.ok()).toBeTruthy()

    await openRoute(page, "/kitchen")
    await page.getByRole("tab", { name: /Por artículo/ }).click()
    await page.getByRole("button", { name: "Entregados" }).click()

    const row = page
      .locator('[data-slot="item"]')
      .filter({ hasText: order.customerName })
      .first()
    await expect(row).toBeVisible()
    await expect(row.getByText("Entregado", { exact: true })).toBeVisible()
    await expect(row.getByText("E2E Comanda Rendimiento")).toBeVisible()
  })

  test("el POS muestra el indicador y entrega artículos listos", async ({
    page,
  }) => {
    await setPolicy(page, "PER_ITEM")
    const productId = await findOrCreateProduct(page)
    const order = await createRoundOrder(page, productId, "POSArtículo")
    orderIds.push(order.orderId)

    const items = await kitchenItems(page, order.orderId)
    const first = items[0].id
    const second = items[1].id

    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "PREPARING" },
    })
    await page.request.patch(`${API_URL}/kitchen/items/${first}/status`, {
      headers,
      data: { status: "READY" },
    })

    await openRoute(page, "/pos")
    const accountRow = page
      .locator('[data-slot="item"]')
      .filter({ hasText: order.customerName })
      .first()

    if (await accountRow.isVisible().catch(() => false)) {
      await accountRow.getByRole("button", { name: "Ver comanda" }).click()
    } else {
      await page
        .getByRole("button", { name: /Cuentas pendientes/ })
        .first()
        .click()
      const row = page
        .locator('[data-slot="item"]')
        .filter({ hasText: order.customerName })
        .first()
      await expect(row).toBeVisible()
      await row.getByRole("button", { name: "Ver comanda" }).click()
    }

    await expect(
      page.locator('[aria-label="Listo para entregar"]').first()
    ).toBeVisible()

    await page
      .getByRole("button", { name: /Pedidos listos/ })
      .first()
      .click()
    await expect(page.getByText("Artículos listos").first()).toBeVisible()
    await page
      .locator('[data-slot="item"]')
      .filter({ hasText: "E2E Comanda Rendimiento" })
      .first()
      .getByRole("button", { name: "Entregar" })
      .click()
    await expect(page.getByText("Artículo entregado").first()).toBeVisible()

    // El segundo artículo sigue pendiente; la ronda no se cerró.
    const after = await kitchenItems(page, order.orderId)
    expect(after.find((item) => item.id === second)?.status).toBe("PENDING")
  })
})
