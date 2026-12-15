import "server-only";

import { escapePostgrestSearchTerm } from "@/lib/postgrest-search";
import { sentryErrorReport } from "@/lib/sentry";
import {
  productSearchOrFilter,
  uniqueProductIds,
} from "@/lib/category-product-ids";
import {
  countBrandUsage,
  countCategoryUsage,
} from "@/lib/dashboard/reference-usage";
import { MAX_EXTRA_CATEGORIES } from "@/lib/product-categories";
import { createAdminClient } from "@/lib/supabase/admin";

export type DashboardProductFilters = {
  page?: number;
  q?: string;
  brand?: string;
  category?: string;
  visible?: string;
  minPrice?: string;
  maxPrice?: string;
  minDistributor?: string;
  maxDistributor?: string;
};

export type DashboardProduct = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  stock: number | null;
  consumer_price: number | null;
  is_active: boolean;
  is_available: boolean;
  main_image_url: string | null;
  brand: { id: string; name: string; slug: string } | null;
  category: { id: string; name: string; slug: string } | null;
  extraCategories: { name: string }[];
  internal: { distributor_unit_price: number | null } | null;
};

const productSelect =
  "id,slug,name,sku,stock,consumer_price,is_active,is_available,main_image_url,brand:brands(id,name,slug),category:categories!products_category_id_fkey(id,name,slug),internal:product_internal(distributor_unit_price)";
const productListSelect = `${productSelect},product_categories(is_primary,category:categories(name))`;

type DashboardProductRow = Omit<DashboardProduct, "extraCategories"> & {
  extraCategories?: { name: string }[];
  product_categories?: {
    is_primary: boolean;
    category: { name: string } | { name: string }[] | null;
  }[];
};

function extraCategoriesFromRow(row: DashboardProductRow) {
  const extras: { name: string }[] = [];
  for (const link of row.product_categories ?? []) {
    if (link.is_primary) continue;
    const category = Array.isArray(link.category)
      ? link.category[0]
      : link.category;
    if (!category?.name) continue;
    extras.push({ name: category.name });
    if (extras.length >= MAX_EXTRA_CATEGORIES) break;
  }
  return extras;
}

function normalizeDashboardProduct(row: DashboardProductRow): DashboardProduct {
  const { product_categories: _links, extraCategories: _extra, ...product } =
    row;
  return {
    ...product,
    extraCategories: extraCategoriesFromRow(row),
  };
}

export async function getDashboardStats() {
  const supabase = createAdminClient();
  const [total, visible, unread] = await Promise.all([
    supabase.from("products").select("id", { count: "exact", head: true }),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "new"),
  ]);
  const error = total.error ?? visible.error ?? unread.error;
  if (error) {
    sentryErrorReport(error, "DASHBOARD_QUERY - STATS");
    return { total: 0, visible: 0, unread: 0 };
  }
  return {
    total: total.count ?? 0,
    visible: visible.count ?? 0,
    unread: unread.count ?? 0,
  };
}

export async function getDashboardProductPage(
  filters: DashboardProductFilters,
) {
  const supabase = createAdminClient();
  const pageSize = 20;
  const page = Math.max(1, Number(filters.page) || 1);
  const hasDistributorRange = Boolean(
    filters.minDistributor || filters.maxDistributor,
  );
  const select = hasDistributorRange
    ? productListSelect.replace(
        "internal:product_internal(",
        "internal:product_internal!inner(",
      )
    : productListSelect;
  let query = supabase
    .from("products")
    .select(select, { count: "exact" })
    .order("name", { ascending: true });

  if (filters.brand) query = query.eq("brand_id", filters.brand);
  if (filters.category) {
    const { data: linked, error: linkedError } = await supabase
      .from("product_categories")
      .select("product_id")
      .eq("category_id", filters.category);
    if (linkedError) {
      sentryErrorReport(linkedError, "DASHBOARD_QUERY - CATEGORY_LINKS");
      query = query.eq("category_id", filters.category);
    } else {
      const linkedIds = uniqueProductIds(linked);
      query =
        linkedIds.length > 0
          ? query.in("id", linkedIds)
          : query.eq("category_id", filters.category);
    }
  }
  if (filters.visible === "true") query = query.eq("is_active", true);
  if (filters.visible === "false") query = query.eq("is_active", false);
  if (filters.minPrice)
    query = query.gte("consumer_price", Number(filters.minPrice));
  if (filters.maxPrice)
    query = query.lte("consumer_price", Number(filters.maxPrice));
  if (filters.minDistributor)
    query = query.gte(
      "product_internal.distributor_unit_price",
      Number(filters.minDistributor),
    );
  if (filters.maxDistributor)
    query = query.lte(
      "product_internal.distributor_unit_price",
      Number(filters.maxDistributor),
    );
  if (filters.q?.trim()) {
    const term = filters.q.trim().replaceAll(/\s+/g, " ");
    const escaped = escapePostgrestSearchTerm(term);
    const { data: namedCategories, error: namedError } = await supabase
      .from("categories")
      .select("id")
      .ilike("name", `%${escaped}%`);
    if (namedError) {
      sentryErrorReport(namedError, "DASHBOARD_QUERY - CATEGORY_SEARCH");
    }
    const namedIds = (namedCategories ?? []).map((row) => row.id);
    let searchProductIds: string[] = [];
    if (namedIds.length > 0) {
      const { data: namedLinks, error: namedLinksError } = await supabase
        .from("product_categories")
        .select("product_id")
        .in("category_id", namedIds);
      if (namedLinksError) {
        sentryErrorReport(
          namedLinksError,
          "DASHBOARD_QUERY - CATEGORY_SEARCH_LINKS",
        );
      } else {
        searchProductIds = uniqueProductIds(namedLinks);
      }
    }
    query = query.or(
      productSearchOrFilter(escaped, searchProductIds, [
        "name",
        "slug",
        "sku",
      ]),
    );
  }
  const { data, error, count } = await query.range(
    (page - 1) * pageSize,
    page * pageSize - 1,
  );
  if (error) {
    sentryErrorReport(error, "PRODUCTS_QUERY - DASHBOARD_LIST");
    return { products: [], total: 0, page, pageSize };
  }

  return {
    products: ((data ?? []) as unknown as DashboardProductRow[]).map(
      normalizeDashboardProduct,
    ),
    total: count ?? 0,
    page,
    pageSize,
  };
}

export async function getDashboardReferences() {
  const supabase = createAdminClient();
  const [brands, categories, productReferences, categoryLinks] =
    await Promise.all([
      supabase.from("brands").select("id,name,slug").order("name"),
      supabase.from("categories").select("id,name,slug").order("sort_order"),
      supabase.from("products").select("id,brand_id,category_id"),
      supabase.from("product_categories").select("product_id,category_id"),
    ]);
  if (brands.error) sentryErrorReport(brands.error, "DASHBOARD_QUERY - BRANDS");
  if (categories.error)
    sentryErrorReport(categories.error, "DASHBOARD_QUERY - CATEGORIES");
  if (productReferences.error) {
    sentryErrorReport(
      productReferences.error,
      "DASHBOARD_QUERY - REFERENCE_USAGE",
    );
  }
  if (categoryLinks.error) {
    sentryErrorReport(
      categoryLinks.error,
      "DASHBOARD_QUERY - CATEGORY_LINKS",
    );
  }

  const brandUsage = countBrandUsage(productReferences.data ?? []);
  const categoryUsage = countCategoryUsage(
    productReferences.data ?? [],
    categoryLinks.data ?? [],
  );

  return {
    brands: (brands.data ?? []).map((brand) => ({
      ...brand,
      productCount: brandUsage.get(brand.id) ?? 0,
    })),
    categories: (categories.data ?? []).map((category) => ({
      ...category,
      productCount: categoryUsage.get(category.id) ?? 0,
    })),
  };
}

export async function getDashboardSiteSettings() {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("site_settings")
    .select(
      "whatsapp_number,whatsapp_product_message,instagram_url,facebook_url,tiktok_url",
    )
    .eq("id", 1)
    .maybeSingle();
  if (!error) return data;
  const missingColumn =
    error.code === "42703" ||
    /instagram_url|facebook_url|tiktok_url|does not exist/i.test(error.message);
  if (!missingColumn)
    sentryErrorReport(error, "SITE_SETTINGS_QUERY - DASHBOARD");
  const legacy = await supabase
    .from("site_settings")
    .select("whatsapp_number,whatsapp_product_message")
    .eq("id", 1)
    .maybeSingle();
  if (legacy.error) {
    sentryErrorReport(legacy.error, "SITE_SETTINGS_QUERY - DASHBOARD_LEGACY");
    return null;
  }
  return legacy.data
    ? {
        ...legacy.data,
        instagram_url: null,
        facebook_url: null,
        tiktok_url: null,
      }
    : null;
}

export async function getDashboardProduct(id: string) {
  const { data, error } = await createAdminClient()
    .from("products")
    .select(
      `${productSelect},description,short_description,detail_points,price_3_plus,price_6_plus,box_price,images:product_images(id,image_url,sort_order,alt_text),product_categories(category_id,is_primary)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) sentryErrorReport(error, "PRODUCTS_QUERY - DASHBOARD_DETAIL");
  if (!data) return null;
  const { product_categories, images, ...product } = data as typeof data & {
    product_categories?: { category_id: string; is_primary: boolean }[];
    images?: { id: string; image_url: string; sort_order: number; alt_text: string | null }[];
  };
  return {
    ...product,
    images: [...(images ?? [])].sort(
      (first, second) => first.sort_order - second.sort_order,
    ),
    extraCategoryIds: (
      product_categories
        ?.filter((row) => !row.is_primary)
        .map((row) => row.category_id) ?? []
    ).slice(0, MAX_EXTRA_CATEGORIES),
  };
}

export const CONTACT_MESSAGES_PAGE_SIZE = 20;

export async function getContactMessages(page = 1, status?: string) {
  const pageSize = CONTACT_MESSAGES_PAGE_SIZE;
  let query = createAdminClient()
    .from("contact_messages")
    .select(
      "id,name,contact,message,status,created_at,product:products(name,slug)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false });
  if (status === "new" || status === "read") query = query.eq("status", status);
  const { data, error, count } = await query.range(
    (page - 1) * pageSize,
    page * pageSize - 1,
  );
  if (error) {
    sentryErrorReport(error, "CONTACT_QUERY - LIST");
    return { messages: [], total: 0, page, pageSize };
  }
  return { messages: data ?? [], total: count ?? 0, page, pageSize };
}
