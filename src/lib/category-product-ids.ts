export function uniqueProductIds(
  rows: { product_id: string }[] | null | undefined,
) {
  return [...new Set((rows ?? []).map((row) => row.product_id))];
}
