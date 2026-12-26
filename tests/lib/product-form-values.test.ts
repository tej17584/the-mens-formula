import { describe, expect, it } from "vitest";
import {
  extraCategoryIdsFromForm,
  formatMoneyInput,
  MAX_PRODUCT_DESCRIPTION,
  MAX_PRODUCT_NAME,
  moneyOrNull,
  numberOrNull,
  parseProductFormData,
  productRowValues,
} from "@/lib/dashboard/product-form-values";

const brandId = "4046de1d-4e13-4efa-8fe5-e8e7ea2821f6";
const categoryId = "fdf1781c-a659-4ef2-ae6c-9693cc478e9c";
const extraCategoryId = "a3e3f8b1-8b4d-4ef5-a2de-2bbf6d2b0d11";
const secondExtraCategoryId = "b4c4f9c2-9c5e-5f06-b3ef-3ccf7e3c1e22";
const thirdExtraCategoryId = "c5d5fac3-ad6f-6027-c4f0-4ddf8f4d2f33";

function form(entries: Record<string, string | undefined>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== undefined) formData.set(key, value);
  }
  return formData;
}

describe("parseProductFormData", () => {
  it("reads checkbox flags as false when absent", () => {
    const parsed = parseProductFormData(
      form({
        name: "Test product",
        brandId,
        categoryId,
        consumerPrice: "120",
      }),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.isActive).toBe(false);
    expect(parsed.data.isAvailable).toBe(false);
  });

  it("reads checkbox flags as true when value is on", () => {
    const parsed = parseProductFormData(
      form({
        name: "Test product",
        brandId,
        categoryId,
        isActive: "on",
        isAvailable: "on",
      }),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.isActive).toBe(true);
    expect(parsed.data.isAvailable).toBe(true);
  });

  it("maps prices and detail lines for persistence", () => {
    const parsed = parseProductFormData(
      form({
        name: "Pomade",
        brandId,
        categoryId,
        consumerPrice: "98",
        distributorPrice: "49",
        details: "Line one\n\nLine two",
        isActive: "on",
      }),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    const row = productRowValues(parsed.data);
    expect(row.consumer_price).toBe(98);
    expect(row.price).toBe(98);
    expect(row.is_active).toBe(true);
    expect(row.is_available).toBe(false);
    expect(row.detail_points).toEqual(["Line one", "Line two"]);
  });

  it("accepts names up to the catalog maximum without trimming existing titles", () => {
    expect(
      parseProductFormData(
        form({
          name: "H".repeat(57),
          brandId,
          categoryId,
        }),
      ).success,
    ).toBe(true);
    expect(
      parseProductFormData(
        form({
          name: "H".repeat(MAX_PRODUCT_NAME),
          brandId,
          categoryId,
          description: "D".repeat(MAX_PRODUCT_DESCRIPTION),
        }),
      ).success,
    ).toBe(true);
  });

  it("rejects names and descriptions over the admin limits", () => {
    expect(
      parseProductFormData(
        form({
          name: "H".repeat(MAX_PRODUCT_NAME + 1),
          brandId,
          categoryId,
        }),
      ).success,
    ).toBe(false);
    expect(
      parseProductFormData(
        form({
          name: "Pomade",
          brandId,
          categoryId,
          description: "D".repeat(MAX_PRODUCT_DESCRIPTION + 1),
        }),
      ).success,
    ).toBe(false);
  });

  it("rejects invalid price values", () => {
    const parsed = parseProductFormData(
      form({
        name: "Pomade",
        brandId,
        categoryId,
        consumerPrice: "abc",
      }),
    );
    expect(parsed.success).toBe(false);
  });

  it("keeps at most two extra categories", () => {
    const formData = form({
      name: "Pomade",
      brandId,
      categoryId,
    });
    formData.append("extraCategoryId", extraCategoryId);
    formData.append("extraCategoryId", secondExtraCategoryId);
    formData.append("extraCategoryId", thirdExtraCategoryId);

    const parsed = parseProductFormData(formData);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.extraCategoryIds).toEqual([
      extraCategoryId,
      secondExtraCategoryId,
    ]);
  });

  it("collects extra categories without duplicating the primary category", () => {
    const formData = form({
      name: "Pomade",
      brandId,
      categoryId,
    });
    formData.append("extraCategoryId", extraCategoryId);
    formData.append("extraCategoryId", categoryId);
    formData.append("extraCategoryId", extraCategoryId);

    const parsed = parseProductFormData(formData);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.extraCategoryIds).toEqual([extraCategoryId]);
    expect(extraCategoryIdsFromForm(formData, categoryId)).toEqual([
      extraCategoryId,
    ]);
  });

  it("keeps only the first five detail lines", () => {
    const parsed = parseProductFormData(
      form({
        name: "Pomade",
        brandId,
        categoryId,
        details: "One\nTwo\nThree\nFour\nFive\nSix",
      }),
    );
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(productRowValues(parsed.data).detail_points).toEqual([
      "One",
      "Two",
      "Three",
      "Four",
      "Five",
    ]);
  });
});

describe("numberOrNull", () => {
  it("returns null for empty or invalid numbers", () => {
    expect(numberOrNull("")).toBeNull();
    expect(numberOrNull("   ")).toBeNull();
    expect(numberOrNull("abc")).toBeNull();
  });
});

describe("moneyOrNull", () => {
  it("rounds monetary values to two decimals", () => {
    expect(moneyOrNull("30.5922222")).toBe(30.59);
    expect(moneyOrNull("60")).toBe(60);
  });
});

describe("formatMoneyInput", () => {
  it("formats values with two decimals for inputs", () => {
    expect(formatMoneyInput(30.5922222)).toBe("30.59");
    expect(formatMoneyInput("60")).toBe("60.00");
  });
});
