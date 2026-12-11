export function countBrandUsage(products: { brand_id: string }[]) {
  const usage = new Map<string, number>();
  for (const product of products) {
    usage.set(product.brand_id, (usage.get(product.brand_id) ?? 0) + 1);
  }
  return usage;
}

export function countCategoryUsage(
  products: { id: string; category_id: string }[],
  links: { product_id: string; category_id: string }[],
) {
  const productsByCategory = new Map<string, Set<string>>();
  const add = (categoryId: string, productId: string) => {
    const set = productsByCategory.get(categoryId) ?? new Set();
    set.add(productId);
    productsByCategory.set(categoryId, set);
  };
  for (const product of products) {
    add(product.category_id, product.id);
  }
  for (const link of links) {
    add(link.category_id, link.product_id);
  }
  return new Map(
    [...productsByCategory].map(([categoryId, productIds]) => [
      categoryId,
      productIds.size,
    ]),
  );
}
