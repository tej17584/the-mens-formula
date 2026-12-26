import { describe, expect, it } from "vitest";
import {
  applyCatalogQuery,
  catalogSearchParam,
  paginateCatalog,
  sortByLocalizedName,
  sortCatalogProducts,
  sortRelatedProducts,
} from "@/lib/catalog-query";

const products = [
  {
    name: "Agiva 01 Orange",
    category: { slug: "productos-para-cabello" },
    brand: { slug: "agiva" },
    consumer_price: 55,
  },
  {
    name: "After Shave MIDNIGHT",
    category: { slug: "after-shave" },
    brand: { slug: "level3" },
    consumer_price: 99,
  },
  {
    name: "Pomade",
    category: { slug: "productos-para-cabello" },
    brand: { slug: "level3" },
    consumer_price: 99,
  },
  {
    name: "Cross Category Wax",
    category: { slug: "after-shave" },
    extraCategorySlugs: ["productos-para-cabello"],
    brand: { slug: "agiva" },
    consumer_price: 45,
  },
];

describe("catalogSearchParam", () => {
  it("uses the first non-empty array value", () => {
    expect(catalogSearchParam(["level3", "agiva"])).toBe("level3");
  });
});

describe("applyCatalogQuery", () => {
  it("filters by brand slug", () => {
    expect(
      applyCatalogQuery(products, { brand: "Level3" }).map((item) => item.name),
    ).toEqual(["After Shave MIDNIGHT", "Pomade"]);
  });

  it("filters by category and search together", () => {
    expect(
      applyCatalogQuery(products, {
        category: "productos-para-cabello",
        q: "agiva",
      }).map((item) => item.name),
    ).toEqual(["Agiva 01 Orange"]);
  });

  it("matches products listed in an extra category", () => {
    expect(
      applyCatalogQuery(products, {
        category: "productos-para-cabello",
      }).map((item) => item.name),
    ).toEqual(["Agiva 01 Orange", "Pomade", "Cross Category Wax"]);
  });

  it("matches search text against extra category slugs", () => {
    expect(
      applyCatalogQuery(products, {
        q: "productos-para-cabello",
      }).map((item) => item.name),
    ).toEqual(["Agiva 01 Orange", "Pomade", "Cross Category Wax"]);
  });
});

describe("sortRelatedProducts", () => {
  it("ranks extra-category overlap ahead of unrelated products", () => {
    const catalog = [
      {
        id: "wax",
        name: "Spider wax",
        category: { id: "tela" },
        extraCategories: [{ id: "cabello" }],
        brand: { id: "level3" },
      },
      {
        id: "pomade",
        name: "Pomade",
        category: { id: "cabello" },
        extraCategories: [],
        brand: { id: "level3" },
      },
      {
        id: "clipper",
        name: "Clipper",
        category: { id: "maquinas" },
        extraCategories: [],
        brand: { id: "wahl" },
      },
    ];
    expect(
      sortRelatedProducts(catalog, catalog[0]).map((item) => item.id),
    ).toEqual(["pomade", "clipper"]);
  });
});

describe("sortByLocalizedName", () => {
  it("sorts category and brand names alphabetically in Spanish", () => {
    expect(
      sortByLocalizedName([
        { name: "Tela de araña" },
        { name: "After shave" },
        { name: "Productos para cabello" },
        { name: "4x4" },
      ]).map((item) => item.name),
    ).toEqual([
      "4x4",
      "After shave",
      "Productos para cabello",
      "Tela de araña",
    ]);
  });
});

describe("sortCatalogProducts", () => {
  it("sorts by price ascending", () => {
    expect(
      sortCatalogProducts(products, "price-asc").map((item) => item.name),
    ).toEqual([
      "Cross Category Wax",
      "Agiva 01 Orange",
      "After Shave MIDNIGHT",
      "Pomade",
    ]);
  });

  it("defaults to alphabetical name order", () => {
    expect(sortCatalogProducts(products).map((item) => item.name)).toEqual([
      "After Shave MIDNIGHT",
      "Agiva 01 Orange",
      "Cross Category Wax",
      "Pomade",
    ]);
  });
});

describe("paginateCatalog", () => {
  it("keeps the requested page within range", () => {
    expect(paginateCatalog(products, 2, 8)).toMatchObject({
      page: 2,
      total: 4,
      pageSize: 2,
    });
  });
});
