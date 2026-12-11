import { describe, expect, it } from "vitest";
import {
  countBrandUsage,
  countCategoryUsage,
} from "@/lib/dashboard/reference-usage";

const wax = "11111111-1111-4111-8111-111111111111";
const shampoo = "22222222-2222-4222-8222-222222222222";
const extraOnly = "33333333-3333-4333-8333-333333333333";
const productA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const productB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("countCategoryUsage", () => {
  it("counts unique products from primary and extra associations", () => {
    const usage = countCategoryUsage(
      [
        { id: productA, category_id: wax },
        { id: productB, category_id: shampoo },
      ],
      [
        { product_id: productA, category_id: wax },
        { product_id: productA, category_id: extraOnly },
        { product_id: productB, category_id: shampoo },
      ],
    );

    expect(usage.get(wax)).toBe(1);
    expect(usage.get(shampoo)).toBe(1);
    expect(usage.get(extraOnly)).toBe(1);
  });

  it("does not double-count a product listed as primary and extra", () => {
    const usage = countCategoryUsage(
      [{ id: productA, category_id: wax }],
      [
        { product_id: productA, category_id: wax },
        { product_id: productA, category_id: wax },
      ],
    );

    expect(usage.get(wax)).toBe(1);
  });

  it("counts extra-only categories that products.category_id would miss", () => {
    const usage = countCategoryUsage(
      [{ id: productA, category_id: wax }],
      [
        { product_id: productA, category_id: extraOnly },
        { product_id: productB, category_id: extraOnly },
      ],
    );

    expect(usage.get(wax)).toBe(1);
    expect(usage.get(extraOnly)).toBe(2);
  });
});

describe("countBrandUsage", () => {
  it("counts products per brand", () => {
    const usage = countBrandUsage([
      { brand_id: "brand-a" },
      { brand_id: "brand-a" },
      { brand_id: "brand-b" },
    ]);
    expect(usage.get("brand-a")).toBe(2);
    expect(usage.get("brand-b")).toBe(1);
  });
});
