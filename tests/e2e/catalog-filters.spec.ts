import { expect, test } from "@playwright/test";

test.describe("storefront catalog filters", () => {
  test("filters by category slug in the URL", async ({ page }) => {
    await page.goto("/catalogo?categoria=productos-para-cabello");
    await expect(
      page.getByRole("combobox", { name: /categoría/i }),
    ).toHaveValue("productos-para-cabello");
    await expect(page.getByText(/\d+ productos/i)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Agiva 01 Orange" }),
    ).toBeVisible();
  });

  test("filters by brand slug in the URL", async ({ page }) => {
    await page.goto("/catalogo?marca=level3");
    await expect(page.getByRole("combobox", { name: /marca/i })).toHaveValue(
      "level3",
    );
    await expect(page.getByText(/\d+ productos/i)).toBeVisible();
  });

  test("clears filters from the sidebar", async ({ page }) => {
    await page.goto("/catalogo?categoria=productos-para-cabello&marca=level3");
    await page.getByRole("button", { name: /limpiar filtros/i }).click();
    await expect(page).toHaveURL(/\/catalogo$/);
  });

  test("lists category and brand filters alphabetically", async ({ page }) => {
    await page.goto("/catalogo");
    const categoryNames = (
      await page
        .getByRole("combobox", { name: /categoría/i })
        .locator("option")
        .allTextContents()
    ).slice(1);
    const brandNames = (
      await page
        .getByRole("combobox", { name: /marca/i })
        .locator("option")
        .allTextContents()
    ).slice(1);
    const byName = (values: string[]) =>
      [...values].sort((first, second) =>
        first.localeCompare(second, "es", {
          numeric: true,
          sensitivity: "base",
        }),
      );
    expect(categoryNames).toEqual(byName(categoryNames));
    expect(brandNames).toEqual(byName(brandNames));
  });
});
