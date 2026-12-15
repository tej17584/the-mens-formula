export function uniqueProductIds(
  rows: { product_id: string }[] | null | undefined,
) {
  return [...new Set((rows ?? []).map((row) => row.product_id))];
}

export function productSearchOrFilter(
  escapedTerm: string,
  extraProductIds: string[],
  fields: string[],
) {
  const clauses = fields.map((field) => `${field}.ilike.%${escapedTerm}%`);
  if (extraProductIds.length > 0) {
    clauses.push(`id.in.(${extraProductIds.join(",")})`);
  }
  return clauses.join(",");
}
