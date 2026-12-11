export const MAX_PRODUCT_CATEGORIES = 3;
export const MAX_EXTRA_CATEGORIES = MAX_PRODUCT_CATEGORIES - 1;

export type NamedCategory = {
  id: string;
  name: string;
  slug: string;
};

export function listedCategories<T extends NamedCategory>(
  primary: T,
  extras: T[] = [],
) {
  const seen = new Set<string>([primary.id]);
  const categories = [primary];
  for (const extra of extras) {
    if (categories.length >= MAX_PRODUCT_CATEGORIES) break;
    if (!extra.id || seen.has(extra.id)) continue;
    seen.add(extra.id);
    categories.push(extra);
  }
  return categories;
}

export function productCategoryLine<T extends NamedCategory>(
  primary: T,
  extras: T[] = [],
) {
  return listedCategories(primary, extras)
    .map((category) => category.name)
    .join(" · ");
}
