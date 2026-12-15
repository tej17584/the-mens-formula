import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { ProductActions } from "@/components/dashboard/dashboard-product-actions";
import { DashboardFlashBanner } from "@/components/dashboard/dashboard-flash-banner";
import { DashboardProductFilters } from "@/components/dashboard/dashboard-product-filters";
import { NavigationLoadingRegion } from "@/components/dashboard/navigation-loading";
import { translate } from "@/i18n";
import { requireAdmin } from "@/lib/admin-auth";
import {
  getDashboardProductPage,
  getDashboardReferences,
} from "@/lib/dashboard";
import {
  dashboardProductsListPath,
  parseDashboardProductsSearchParams,
} from "@/lib/dashboard/products-list-query";
import { formatPrice } from "@/lib/site-config";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DashboardProductsPage({
  searchParams,
}: PageProps) {
  await requireAdmin();
  const raw = await searchParams;
  const filters = parseDashboardProductsSearchParams(raw);
  const [references, result] = await Promise.all([
    getDashboardReferences(),
    getDashboardProductPage(filters),
  ]);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const page = Math.min(result.page, totalPages);
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;
  const firstProduct = result.total ? (page - 1) * result.pageSize + 1 : 0;
  const inventoryListPath = dashboardProductsListPath(raw, { page });
  const hrefForPage = (number: number) =>
    dashboardProductsListPath(raw, { page: number });
  const returnToQuery = encodeURIComponent(inventoryListPath);
  const editHref = (productId: string) => {
    return `/dashboard/products/${productId}?returnTo=${returnToQuery}`;
  };
  const newProductHref = `/dashboard/products/new?returnTo=${returnToQuery}`;
  return (
    <DashboardLayout>
      <header className="dashboard-heading dashboard-heading-row">
        <div>
          <p className="eyebrow">{translate("dashboard.title")}</p>
          <h1>{translate("dashboard.products")}</h1>
          <p>{translate("dashboard.productsSubtitle")}</p>
        </div>
        <Link className="button button-primary" href={newProductHref}>
          {translate("dashboard.newProduct")}
        </Link>
      </header>
      <Suspense fallback={null}>
        <DashboardFlashBanner />
      </Suspense>
      <Suspense
        fallback={
          <section
            className="dashboard-inventory-toolbar"
            aria-busy="true"
            aria-label={translate("dashboard.filters")}
          />
        }
      >
        <DashboardProductFilters
          brands={references.brands}
          categories={references.categories}
          resultCount={result.total}
        />
      </Suspense>
      <NavigationLoadingRegion className="dashboard-inventory-results">
      <div className="dashboard-table-wrap">
        <table className="dashboard-table dashboard-inventory-table">
          <colgroup>
            <col className="inventory-col-name" />
            <col className="inventory-col-brand" />
            <col className="inventory-col-category" />
            <col className="inventory-col-price" />
            <col className="inventory-col-price" />
            <col className="inventory-col-status" />
            <col className="inventory-col-actions" />
          </colgroup>
          <thead>
            <tr>
              <th>{translate("dashboard.productName")}</th>
              <th>{translate("catalog.brand")}</th>
              <th>{translate("catalog.category")}</th>
              <th>{translate("dashboard.publicPrice")}</th>
              <th>{translate("dashboard.distributorPrice")}</th>
              <th>{translate("dashboard.status")}</th>
              <th>{translate("dashboard.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {result.products.map((product) => (
              <tr key={product.id}>
                <td
                  className="inventory-cell inventory-product-cell"
                  data-label={translate("dashboard.productName")}
                >
                  <div className="dashboard-table-image">
                    {product.main_image_url ? (
                      <Image
                        src={product.main_image_url}
                        alt=""
                        fill
                        sizes="52px"
                        unoptimized
                      />
                    ) : (
                      "TMF"
                    )}
                  </div>
                  <Link href={editHref(product.id)}>
                    <strong>{product.name}</strong>
                    <small>{product.sku ?? product.slug}</small>
                  </Link>
                </td>
                <td
                  className="inventory-cell"
                  data-label={translate("catalog.brand")}
                >
                  {product.brand?.name ?? "—"}
                </td>
                <td
                  className="inventory-cell"
                  data-label={translate("catalog.category")}
                >
                  {[
                    product.category?.name,
                    ...product.extraCategories.map((category) => category.name),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </td>
                <td
                  className="inventory-cell inventory-price-cell"
                  data-label={translate("dashboard.publicPrice")}
                >
                  {formatPrice(product.consumer_price)}
                </td>
                <td
                  className="inventory-cell inventory-price-cell"
                  data-label={translate("dashboard.distributorPrice")}
                >
                  {formatPrice(
                    product.internal?.distributor_unit_price ?? null,
                  )}
                </td>
                <td
                  className="inventory-cell inventory-status-cell"
                  data-label={translate("dashboard.status")}
                >
                  <div className="inventory-status-stack">
                    <span
                      className={`status-pill ${product.is_active ? "active" : ""}`}
                    >
                      {product.is_active
                        ? translate("dashboard.visible")
                        : translate("dashboard.hidden")}
                    </span>
                    {!product.is_available ? (
                      <span className="status-pill status-pill-muted">
                        {translate("catalog.unavailable")}
                      </span>
                    ) : null}
                  </div>
                </td>
                <td
                  className="inventory-cell inventory-actions-cell"
                  data-label={translate("dashboard.actions")}
                >
                  <ProductActions
                    editHref={editHref(product.id)}
                    id={product.id}
                    inventoryListPath={inventoryListPath}
                    isActive={product.is_active}
                    isAvailable={product.is_available}
                    productHref={`/catalogo/${product.slug}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.products.length === 0 ? (
        <p className="empty-state">{translate("common.noResults")}</p>
      ) : null}
      <div className="dashboard-pagination-bar">
        <p>
          {translate("dashboard.showing")} {firstProduct}–
          {Math.min(page * result.pageSize, result.total)}{" "}
          {translate("catalog.of")} {result.total}
        </p>
        <nav className="pagination" aria-label={translate("catalog.page")}>
          {hasPrevious ? (
            <Link
              href={hrefForPage(page - 1)}
              rel="prev"
            >
              {translate("catalog.previous")}
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="disabled is-disabled"
            >
              {translate("catalog.previous")}
            </span>
          )}
          <span className="pagination-status">
            {page} {translate("catalog.of")} {totalPages}
          </span>
          {hasNext ? (
            <Link href={hrefForPage(page + 1)} rel="next">
              {translate("catalog.next")}
            </Link>
          ) : (
            <span
              aria-disabled="true"
              className="disabled is-disabled"
            >
              {translate("catalog.next")}
            </span>
          )}
        </nav>
      </div>
      </NavigationLoadingRegion>
    </DashboardLayout>
  );
}
