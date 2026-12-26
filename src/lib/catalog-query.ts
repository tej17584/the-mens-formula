export type CatalogQuery = {
  q?: string;
  category?: string;
  brand?: string;
  sort?: string;
  page?: number;
};

export function catalogSearchParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === "string" && item.trim());
    return first?.trim() || undefined;
  }
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function normalizeCatalogSlug(value: string | undefined) {
  const slug = value?.trim().toLowerCase();
  return slug || undefined;
}

function catalogSearchHaystack<
  T extends {
    name: string;
    category: { name?: string; slug: string };
    extraCategories?: { name?: string; slug: string }[];
    extraCategorySlugs?: string[];
  },
>(product: T) {
  return [
    product.name,
    product.category.name,
    product.category.slug,
    ...(product.extraCategories ?? []).flatMap((item) => [
      item.name,
      item.slug,
    ]),
    ...(product.extraCategorySlugs ?? []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function applyCatalogQuery<
  T extends {
    name: string;
    category: { name?: string; slug: string };
    brand: { slug: string };
    extraCategories?: { name?: string; slug: string }[];
    extraCategorySlugs?: string[];
  },
>(products: T[], query: CatalogQuery) {
  const search = query.q?.trim().toLowerCase();
  const category = normalizeCatalogSlug(query.category);
  const brand = normalizeCatalogSlug(query.brand);
  return products.filter((product) => {
    if (category) {
      const slugs = new Set([
        product.category.slug,
        ...(product.extraCategories ?? []).map((item) => item.slug),
        ...(product.extraCategorySlugs ?? []),
      ]);
      if (!slugs.has(category)) return false;
    }
    if (brand && product.brand.slug !== brand) return false;
    if (search && !catalogSearchHaystack(product).includes(search))
      return false;
    return true;
  });
}

export function sortRelatedProducts<
  T extends {
    id: string;
    name: string;
    category: { id: string };
    extraCategories?: { id: string }[];
    brand: { id: string };
  },
>(products: T[], product: T, limit = 4) {
  const targetIds = new Set([
    product.category.id,
    ...(product.extraCategories ?? []).map((item) => item.id),
  ]);
  const sharedCount = (candidate: T) =>
    [
      candidate.category.id,
      ...(candidate.extraCategories ?? []).map((item) => item.id),
    ].filter((id) => targetIds.has(id)).length;

  return products
    .filter((candidate) => candidate.id !== product.id)
    .sort(
      (first, second) =>
        sharedCount(second) - sharedCount(first) ||
        Number(second.brand.id === product.brand.id) -
          Number(first.brand.id === product.brand.id) ||
        first.name.localeCompare(second.name, "es"),
    )
    .slice(0, limit);
}

export function compareLocalizedNames(first: string, second: string) {
  return first.localeCompare(second, "es", {
    numeric: true,
    sensitivity: "base",
  });
}

export function sortByLocalizedName<T extends { name: string }>(items: T[]) {
  return [...items].sort((first, second) =>
    compareLocalizedNames(first.name, second.name),
  );
}

export function sortCatalogProducts<
  T extends { name: string; consumer_price: number | null },
>(products: T[], sort?: string) {
  const sorted = [...products];
  if (sort === "price-asc") {
    sorted.sort(
      (first, second) =>
        (first.consumer_price ?? Number.POSITIVE_INFINITY) -
        (second.consumer_price ?? Number.POSITIVE_INFINITY),
    );
  } else if (sort === "price-desc") {
    sorted.sort(
      (first, second) =>
        (second.consumer_price ?? Number.NEGATIVE_INFINITY) -
        (first.consumer_price ?? Number.NEGATIVE_INFINITY),
    );
  } else if (sort === "name-desc") {
    sorted.sort((first, second) =>
      compareLocalizedNames(second.name, first.name),
    );
  } else {
    sorted.sort((first, second) =>
      compareLocalizedNames(first.name, second.name),
    );
  }
  return sorted;
}

export function paginateCatalog<T>(
  products: T[],
  pageSize: number,
  requestedPage: number,
) {
  const total = products.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  return {
    products: products.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
  };
}
