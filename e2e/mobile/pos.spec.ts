import { expect, test } from "@playwright/test"

import { expectNoHorizontalOverflow, openRoute, viewportWidth } from "./helpers"

test.describe("POS móvil", () => {
  test("el diálogo del platillo usa 2 o 3 columnas según el ancho", async ({
    page,
  }) => {
    await openRoute(page, "/pos")

    await page.getByLabel("Buscar por nombre, categoría o grupo").fill("Latte")
    const product = page
      .getByRole("button", { name: "Abrir Latte", exact: true })
      .first()
    await expect(product).toBeVisible()
    await product.click()

    const dialog = page.locator('[data-slot="dialog-content"]')
    await expect(dialog).toBeVisible()

    const width = viewportWidth(page)
    if (width < 768) {
      const height = await dialog.evaluate(
        (element) => element.getBoundingClientRect().height
      )
      expect(height).toBeGreaterThanOrEqual(
        (page.viewportSize()?.height ?? 0) - 12
      )
    }

    const variants = page.locator('[aria-label^="Elegir "]')
    await expect(variants).not.toHaveCount(0)

    const columns = await variants.first().evaluate((element) => {
      const grid = element.parentElement?.parentElement
      return getComputedStyle(grid as Element).gridTemplateColumns
        .split(" ")
        .filter(Boolean).length
    })

    expect(columns).toBe(width < 640 ? 2 : 3)
  })

  test("la comanda vive en un sheet por debajo de 1280px", async ({ page }) => {
    await openRoute(page, "/pos")

    const width = viewportWidth(page)
    const pill = page.getByRole("button", { name: "Ver pedido actual" })

    if (width < 1280) {
      await expect(pill).toBeVisible()
      await pill.click()

      await expect(page.locator('[data-slot="sheet-content"]')).toHaveAttribute(
        "data-side",
        width < 1024 ? "bottom" : "right"
      )
      await expect(page.getByText("Revisa la cuenta y envía la ronda")).toBeVisible()
      await expect(
        page.getByRole("button", { name: /Abrir cuenta y enviar/ })
      ).toBeVisible()

      await page.keyboard.press("Escape")
      await expect(
        page.getByText("Revisa la cuenta y envía la ronda")
      ).toBeHidden()
    } else {
      await expect(pill).toBeHidden()
      await expect(
        page.locator('[data-slot="sidebar-inset"]').getByText("Comanda", {
          exact: true,
        })
      ).toBeVisible()
    }
  })

  test("a 1024px el catálogo es PC y la comanda va en sheet lateral", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "Se comprueba una sola vez en el borde de 1024px"
    )

    await page.setViewportSize({ width: 1024, height: 768 })
    await openRoute(page, "/pos")

    const sidebar = page.locator('[data-slot="sidebar"]')
    await expect(sidebar).toBeVisible()
    await expect(
      page.locator('[data-slot="sidebar-inset"]').getByText("Comanda", {
        exact: true,
      })
    ).toHaveCount(0)
    // La hidratación debe retirar el bloque de tablet, no solo ocultarlo.
    await expect(page.locator(".comanda-tablet")).toHaveCount(0)
    await expect(
      page.locator(".filtros-mobile").getByLabel("Filtrar por menú")
    ).toBeVisible()

    const pill = page.getByRole("button", { name: "Ver pedido actual" })
    await expect(pill).toBeVisible()

    const sidebarBox = await sidebar.boundingBox()
    const barBox = await page.locator(".pos-floating-bar").boundingBox()
    expect(barBox?.x ?? 0).toBeGreaterThanOrEqual(
      (sidebarBox?.x ?? 0) + (sidebarBox?.width ?? 0) - 1
    )

    const barGroupBox = await page
      .locator('.pos-floating-bar [data-slot="button-group"]')
      .boundingBox()
    const pillBox = await pill.boundingBox()
    expect(barGroupBox?.height ?? 0).toBeLessThanOrEqual(44)
    expect(pillBox?.height ?? 0).toBeLessThanOrEqual(44)

    await pill.click()
    const comandaSheet = page.locator(
      '[data-slot="sheet-content"][data-side="right"]'
    )
    await expect(comandaSheet).toBeVisible()
    await expect(
      comandaSheet.locator('.scroll-fade-y').first()
    ).toBeVisible()
    await expect(
      page.getByText("Revisa la cuenta y envía la ronda")
    ).toBeVisible()

    await page.keyboard.press("Escape")
    await expect(comandaSheet).toHaveCount(0)

    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()
    const accountsSheet = page.locator(
      '[data-slot="sheet-content"][data-side="right"]'
    )
    await expect(accountsSheet).toBeVisible()
    await expect(
      accountsSheet.locator('.scroll-fade-y').first()
    ).toBeVisible()
    await expect(
      accountsSheet.getByText("Cuentas pendientes").first()
    ).toBeVisible()
    await accountsSheet.getByRole("button", { name: "Cerrar" }).first().click()
    await expect(accountsSheet).toHaveCount(0)

    // La barra sigue confinada cuando el sidebar pasa a iconos.
    await page.locator('[data-slot="sidebar-trigger"]').click()
    await page.waitForTimeout(300)
    const collapsedSidebarBox = await sidebar.boundingBox()
    const collapsedBarBox = await page
      .locator(".pos-floating-bar")
      .boundingBox()
    expect(collapsedBarBox?.x ?? 0).toBeGreaterThanOrEqual(
      (collapsedSidebarBox?.x ?? 0) +
        (collapsedSidebarBox?.width ?? 0) -
        1
    )

    await expectNoHorizontalOverflow(page)
  })

  test("los diálogos y sheets del POS usan scroll con desvanecido", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    await openRoute(page, "/pos")

    const tableButton = page
      .locator("#pos-table:visible, #mobile-pos-table:visible")
      .first()
    await tableButton.click()

    const tableDialog = page.locator('[data-slot="dialog-content"]')
    await expect(tableDialog).toBeVisible()
    await expect(
      tableDialog.locator('.scroll-fade-y').first()
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(tableDialog).toHaveCount(0)

    await page
      .getByRole("button", { name: /Comandas guardadas/ })
      .first()
      .click()
    const draftsSheet = page.locator('[data-slot="sheet-content"]')
    await expect(draftsSheet).toBeVisible()
    await expect(
      draftsSheet.locator('.scroll-fade-y').first()
    ).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(draftsSheet).toHaveCount(0)

    await page
      .getByRole("button", { name: /Cuentas pendientes/ })
      .first()
      .click()
    const accountsSheet = page.locator('[data-slot="sheet-content"]')
    await expect(accountsSheet).toBeVisible()
    await expect(
      accountsSheet.locator('.scroll-fade-y').first()
    ).toBeVisible()
    await page.keyboard.press("Escape")
  })

  test("la barra de herramientas no amontona los controles", async ({
    page,
  }) => {
    test.skip(viewportWidth(page) >= 640, "El corte móvil es < 640px")

    await openRoute(page, "/pos")

    const search = page.getByLabel("Buscar por nombre, categoría o grupo")
    const tools = page.getByRole("button", {
      name: "Herramientas del punto de venta",
    })

    const searchBox = await search.boundingBox()
    const toolsBox = await tools.boundingBox()

    expect(searchBox?.width ?? 0).toBeGreaterThan(160)
    expect(Math.abs((toolsBox?.y ?? 0) - (searchBox?.y ?? 0))).toBeLessThan(8)

    await tools.click()
    await expect(
      page.getByRole("menuitem", { name: /Menú global/ })
    ).toBeVisible()
    await expect(page.getByRole("menuitem", { name: /Ordenar/ })).toBeVisible()
    await expect(page.getByRole("menuitem", { name: /Vista/ })).toBeVisible()
  })

  test("el submenú de Caja no rompe el menú de Base UI", async ({ page }) => {
    test.skip(
      viewportWidth(page) >= 640,
      "El menú de herramientas aparece debajo de 640px"
    )

    const errors: string[] = []
    page.on("pageerror", (error) => {
      if (error.message.includes("MenuGroupContext")) {
        errors.push(error.message)
      }
    })

    await openRoute(page, "/pos")

    await page
      .getByRole("button", { name: "Herramientas del punto de venta" })
      .click()
    await page.getByRole("menuitem", { name: /Caja/ }).click()

    await expect(
      page
        .getByRole("menuitem", { name: /Abrir caja|Cerrar caja/ })
        .first()
    ).toBeVisible()
    expect(errors).toEqual([])
  })
})
