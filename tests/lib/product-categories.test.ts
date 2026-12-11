import { describe, expect, it } from "vitest";
import {
  listedCategories,
  MAX_PRODUCT_CATEGORIES,
  productCategoryLine,
} from "@/lib/product-categories";

const primary = { id: "1", name: "Tela de araña", slug: "tela-de-arana" };
const extraA = { id: "2", name: "Productos para cabello", slug: "productos-para-cabello" };
const extraB = { id: "3", name: "Accesorios", slug: "accesorios" };
const extraC = { id: "4", name: "Talcos", slug: "talcos" };

describe("listedCategories", () => {
  it("returns at most three categories with primary first", () => {
    expect(
      listedCategories(primary, [extraA, extraB, extraC]).map((item) => item.id),
    ).toEqual(["1", "2", "3"]);
    expect(MAX_PRODUCT_CATEGORIES).toBe(3);
  });
});

describe("productCategoryLine", () => {
  it("joins category names for display", () => {
    expect(productCategoryLine(primary, [extraA])).toBe(
      "Tela de araña · Productos para cabello",
    );
  });
});