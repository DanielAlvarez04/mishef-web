import { expect, test } from "@playwright/test"

import { openRoute, viewportWidth } from "./helpers"

test.describe("catálogo móvil", () => {
  test("el editor abre a pantalla completa y pone Guardar como primero", async ({
    page,
  }) => {
    test.skip(viewportWidth(page) >= 768, "Solo teléfono")

    await openRoute(page, "/catalog")
    await page.getByRole("button", { name: /Nuevo producto/ }).first().click()

    const dialog = page.locator('[data-slot="dialog-content"]')
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute("data-mobile", "full")

    const height = await dialog.evaluate(
      (element) => element.getBoundingClientRect().height
    )
    expect(height).toBeGreaterThanOrEqual((page.viewportSize()?.height ?? 0) - 1)

    const guardarComo = dialog.getByText("Guardar como", { exact: true })
    const imageInput = dialog.locator('input[type="file"]').first()

    const [fieldBox, imageBox] = await Promise.all([
      guardarComo.boundingBox(),
      imageInput.boundingBox(),
    ])

    expect(fieldBox).not.toBeNull()
    expect(imageBox).not.toBeNull()
    expect(fieldBox!.y).toBeLessThan(imageBox!.y)
  })

  test("monta las tabs del editor solo cuando se visitan", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "desktop-1440x900",
      "Se comprueba una sola vez"
    )

    await openRoute(page, "/catalog")
    await page.getByRole("button", { name: /Nuevo producto/ }).first().click()

    const dialog = page.locator('[data-slot="dialog-content"]')
    await expect(dialog).toBeVisible()

    const recipeHeading = dialog.getByText("Insumos de la receta", {
      exact: true,
    })

    // La tab de receta no se monta hasta que se visita.
    await expect(recipeHeading).toHaveCount(0)

    await dialog.getByRole("tab", { name: "Receta" }).click()
    await expect(recipeHeading).toBeVisible()

    // Al salir sigue montada para conservar el borrador, pero oculta.
    await dialog.getByRole("tab", { name: "Presentaciones" }).click()
    await expect(recipeHeading).toHaveCount(1)

    await dialog.getByRole("tab", { name: "Receta" }).click()
    await expect(recipeHeading).toBeVisible()
  })

  test("las presentaciones apilan cards en teléfono y filas en escritorio", async ({
    page,
  }) => {
    await openRoute(page, "/catalog")
    await page.getByRole("button", { name: /Nuevo producto/ }).first().click()

    await page.getByRole("tab", { name: "Presentaciones" }).click()

    const multiple = page.locator("#product-multiple")
    if (!(await multiple.isChecked())) {
      await page.locator('label[for="product-multiple"]').click()
    }

    const grid = page.locator("[data-presentation-grid]")
    await expect(grid).toBeVisible()

    const layout = await grid.evaluate((element) => {
      const styles = getComputedStyle(element)
      return {
        display: styles.display,
        columns: styles.gridTemplateColumns.split(" ").filter(Boolean).length,
      }
    })

    if (viewportWidth(page) < 640) {
      expect(layout.display).toBe("grid")
      expect(layout.columns).toBe(2)
    } else {
      expect(layout.display).toBe("flex")
    }

    await expect(
      grid.getByLabel("Nombre de la presentación").first()
    ).toBeVisible()
    await expect(
      grid.getByRole("button", { name: /Agregar imagen|Reemplazar imagen/ }).first()
    ).toBeVisible()
  })

  test("las tabs largas se pueden desplazar sin romper la página", async ({
    page,
  }) => {
    await openRoute(page, "/settings")

    const tabs = page.getByRole("tablist").first()
    const metrics = await tabs.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      overflowX: getComputedStyle(element).overflowX,
    }))

    expect(metrics.overflowX).toBe("auto")

    if (metrics.scrollWidth > metrics.clientWidth) {
      const lastTab = tabs.getByRole("tab").last()
      await lastTab.scrollIntoViewIfNeeded()
      await expect(lastTab).toBeVisible()
    }
  })
})
