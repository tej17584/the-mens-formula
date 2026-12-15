import { describe, expect, it } from "vitest";
import { uniqueProductIds } from "@/lib/category-product-ids";

describe("uniqueProductIds", () => {
  it("dedupes product ids from category links", () => {
    expect(
      uniqueProductIds([
        { product_id: "a" },
        { product_id: "b" },
        { product_id: "a" },
      ]),
    ).toEqual(["a", "b"]);
  });

  it("returns an empty list when there are no links", () => {
    expect(uniqueProductIds(null)).toEqual([]);
    expect(uniqueProductIds(undefined)).toEqual([]);
  });
});
