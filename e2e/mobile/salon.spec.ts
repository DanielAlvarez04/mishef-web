import { expect, test, type Page } from "@playwright/test"

import { openRoute } from "./helpers"

async function pickBranchIfNeeded(page: Page) {
  const heading = page.getByRole("heading", { name: "Selecciona una sucursal" })

  if (await heading.isVisible().catch(() => false)) {
    await page.getByRole("button", { name: "E2E Sucursal" }).click()
    await page.waitForLoadState("domcontentloaded")
  }
}

async function openSalonTab(page: Page) {
  await openRoute(page, "/settings")
  await page.getByRole("tab", { name: "Salón" }).click()
  await expect(
    page.getByText("Plano del salón", { exact: true }).first()
  ).toBeVisible()
}

async function setSalonView(page: Page, enabled: boolean) {
  const viewSwitch = page.getByRole("switch", { name: "Vista de salón" })

  await expect(viewSwitch).toBeEnabled()

  const checked = (await viewSwitch.getAttribute("aria-checked")) === "true"

  if (checked !== enabled) {
    await viewSwitch.click()
  }

  await expect(viewSwitch).toHaveAttribute("aria-checked", String(enabled))
}

async function removeTable(page: Page, label: string) {
  const canvas = page.getByRole("group", { name: "Plano del salón" })
  const node = canvas.getByRole("button", { name: new RegExp(`^${label}`) })

  if ((await node.count()) === 0) return

  await node.click()
  const dialog = page.getByRole("dialog")
  await expect(dialog).toBeVisible()
  await dialog.getByRole("button", { name: "Eliminar" }).click()

  const alert = page.getByRole("alertdialog")
  await expect(alert).toBeVisible()
  await alert.getByRole("button", { name: "Eliminar" }).click()
  await expect(node).toHaveCount(0)
}

test.describe("Salón", () => {
  test("configura zonas y mesas y el POS respeta la vista", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "El editor se prueba en escritorio"
    )
    test.setTimeout(180_000)

    await openRoute(page, "/pos")
    await pickBranchIfNeeded(page)

    const suffix = Date.now().toString().slice(-5)
    const zoneName = `Terraza E2E ${suffix}`
    const roundNumber = `R${suffix}`
    const barNumber = `B${suffix}`

    await openSalonTab(page)

    // Vista inicial del selector.
    await expect(
      page.getByText("Vista del selector de mesas", { exact: true }).first()
    ).toBeVisible()

    // Crear una zona nueva.
    await page.getByRole("button", { name: "Zona", exact: true }).click()
    const zoneDialog = page.getByRole("dialog")
    await expect(zoneDialog).toBeVisible()
    await page.locator("#salon-zone-name").fill(zoneName)
    await zoneDialog.getByRole("button", { name: "Crear zona" }).click()
    await expect(
      page.getByRole("button", { name: new RegExp(zoneName) })
    ).toBeVisible({ timeout: 30_000 })

    // Mesa redonda.
    await page.getByRole("button", { name: "Agregar mesa" }).click()
    let tableDialog = page.getByRole("dialog")
    await expect(tableDialog).toBeVisible()
    await page.locator("#salon-table-number").fill(roundNumber)
    await page.locator("#salon-table-seats").fill("4")
    await tableDialog.getByRole("button", { name: "Redonda" }).click()
    await tableDialog.getByRole("button", { name: "Crear mesa" }).click()

    const canvas = page.getByRole("group", { name: "Plano del salón" })
    const roundNode = canvas.getByRole("button", {
      name: new RegExp(`^Mesa ${roundNumber}`),
    })
    await expect(roundNode).toBeVisible()

    // Reserva: la mesa cambia a estado reservado.
    await roundNode.click()
    const editDialog = page.getByRole("dialog")
    await expect(editDialog).toBeVisible()
    await editDialog
      .getByRole("button", { name: "Reservar mesa", exact: true })
      .click()

    const reservationDialog = page.getByRole("dialog")
    await expect(reservationDialog).toBeVisible()
    await page.locator("#reservation-name").fill("Reserva E2E")
    await reservationDialog
      .getByRole("button", { name: "Reservar", exact: true })
      .click()
    await expect(roundNode).toHaveAttribute("aria-label", /Reservada/)

    // Barra con asientos.
    await page.getByRole("button", { name: "Agregar mesa" }).click()
    tableDialog = page.getByRole("dialog")
    await page.locator("#salon-table-number").fill(barNumber)
    await page.locator("#salon-table-seats").fill("6")
    await tableDialog.getByRole("button", { name: "Barra" }).click()
    await tableDialog.getByRole("button", { name: "Crear mesa" }).click()

    const barNode = canvas.getByRole("button", {
      name: new RegExp(`^Barra ${barNumber}`),
    })
    await expect(barNode).toBeVisible()

    // Arrastrar la mesa y comprobar que la posición persiste.
    await roundNode.scrollIntoViewIfNeeded()
    const before = await roundNode.boundingBox()
    expect(before).not.toBeNull()

    await page.mouse.move(
      (before?.x ?? 0) + (before?.width ?? 0) / 2,
      (before?.y ?? 0) + (before?.height ?? 0) / 2
    )
    await page.mouse.down()
    await page.mouse.move(
      (before?.x ?? 0) + (before?.width ?? 0) / 2 + 100,
      (before?.y ?? 0) + (before?.height ?? 0) / 2 + 50,
      { steps: 12 }
    )
    await page.mouse.up()
    await page.waitForTimeout(700)

    const after = await roundNode.boundingBox()
    expect((after?.x ?? 0) - (before?.x ?? 0)).toBeGreaterThan(50)

    await page.reload()
    await page.waitForLoadState("domcontentloaded")
    await page.getByRole("tab", { name: "Salón" }).click()
    await page
      .getByRole("button", { name: new RegExp(zoneName) })
      .first()
      .click()

    const reloaded = page
      .getByRole("group", { name: "Plano del salón" })
      .getByRole("button", { name: new RegExp(`^Mesa ${roundNumber}`) })
    await expect(reloaded).toBeVisible()
    const reloadedBox = await reloaded.boundingBox()
    expect((reloadedBox?.x ?? 0) - (before?.x ?? 0)).toBeGreaterThan(50)

    // Cambiar a tarjetas desde Configuración.
    await setSalonView(page, false)

    await openRoute(page, "/pos")
    await page
      .locator("#pos-table:visible, #mobile-pos-table:visible")
      .first()
      .click()

    const picker = page.getByRole("dialog")
    await expect(picker.getByText("Elegir mesa")).toBeVisible()
    await expect(
      picker.getByRole("group", { name: "Plano del salón" })
    ).toHaveCount(0)
    await expect(picker.getByText(zoneName)).toBeVisible()
    await page.keyboard.press("Escape")

    // Volver a salón.
    await openSalonTab(page)
    await setSalonView(page, true)

    await openRoute(page, "/pos")
    await page
      .locator("#pos-table:visible, #mobile-pos-table:visible")
      .first()
      .click()
    const salonPicker = page.getByRole("dialog")
    const salonCanvas = salonPicker.getByRole("group", {
      name: "Plano del salón",
    })
    await expect(salonCanvas).toBeVisible()
    await salonPicker
      .getByRole("button", { name: new RegExp(zoneName) })
      .click()
    await expect(
      salonCanvas.getByRole("button", {
        name: new RegExp(`^Mesa ${roundNumber}`),
      })
    ).toBeVisible()
    await salonCanvas
      .getByRole("button", { name: new RegExp(`^Mesa ${roundNumber}`) })
      .click()
    await expect(
      salonPicker.getByRole("button", { name: "Usar mesa" })
    ).toBeEnabled()
    await page.keyboard.press("Escape")

    // Limpieza: mesas y zona creadas por la prueba.
    await openSalonTab(page)
    await page
      .getByRole("button", { name: new RegExp(zoneName) })
      .first()
      .click()
    await removeTable(page, `Mesa ${roundNumber}`)
    await removeTable(page, `Barra ${barNumber}`)

    await page
      .getByRole("button", { name: "Eliminar", exact: true })
      .first()
      .click()
    const zoneAlert = page.getByRole("alertdialog")
    await expect(zoneAlert).toBeVisible()
    await zoneAlert.getByRole("button", { name: "Eliminar" }).click()
    await expect(
      page.getByRole("button", { name: new RegExp(zoneName) })
    ).toHaveCount(0)
  })

  test("en teléfono el selector siempre usa tarjetas", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "phone-390x844",
      "Se comprueba en el proyecto de teléfono"
    )

    await openRoute(page, "/pos")
    await pickBranchIfNeeded(page)

    const pill = page.getByRole("button", { name: "Ver pedido actual" })
    await expect(pill).toBeVisible()
    await pill.click()

    await expect(page.locator('[data-slot="sheet-content"]')).toBeVisible()
    await expect(
      page.getByText("Revisa la cuenta y envía la ronda")
    ).toBeVisible()
    await page.waitForTimeout(500)

    const tableButton = page.locator("#pos-table")
    await expect(tableButton).toBeVisible()
    await tableButton.click()

    const picker = page.getByRole("dialog")
    await expect(picker.getByText("Elegir mesa")).toBeVisible()
    await expect(
      picker.getByRole("group", { name: "Plano del salón" })
    ).toHaveCount(0)
  })
})
