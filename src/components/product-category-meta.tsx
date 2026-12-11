import Link from "next/link";
import { listedCategories } from "@/lib/product-categories";
import type { CatalogProduct } from "@/lib/catalog";

export function ProductCategoryMeta({
  product,
  className,
}: {
  product: Pick<CatalogProduct, "brand" | "category" | "extraCategories">;
  className?: string;
}) {
  const categories = listedCategories(
    product.category,
    product.extraCategories,
  );
  return (
    <p className={className}>
      <Link
        className="product-brand-link"
        href={`/catalogo?marca=${product.brand.slug}`}
      >
        {product.brand.name}
      </Link>
      {categories.map((category) => (
        <span key={category.id}>
          {" · "}
          <Link
            className="product-brand-link"
            href={`/catalogo?categoria=${category.slug}`}
          >
            {category.name}
          </Link>
        </span>
      ))}
    </p>
  );
}