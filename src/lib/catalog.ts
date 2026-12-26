import previewProducts from "@/data/catalog-preview.json";
import { cache } from "react";
import {
  applyCatalogQuery,
  paginateCatalog,
  sortByLocalizedName,
  sortCatalogProducts,
  sortRelatedProducts,
  type CatalogQuery,
  normalizeCatalogSlug,
} from "@/lib/catalog-query";
import { escapePostgrestSearchTerm } from "@/lib/postgrest-search";
import {
  uniqueProductIds,
  productSearchOrFilter,
} from "@/lib/category-product-ids";
import { MAX_EXTRA_CATEGORIES } from "@/lib/product-categories";
import { DEFAULT_SOCIAL_URLS } from "@/lib/site-links";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { sentryErrorReport } from "@/lib/sentry";
import { createClient } from "@/lib/supabase/server";

export type CatalogCategory = { id: string; name: string; slug: string };
export type CatalogBrand = { id: string; name: string; slug: string };
export type CatalogImage = {
  id: string;
  image_url: string;
  alt_text: string | null;
  sort_order: number;
};
export type CatalogProduct = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  detail_points: string[];
  consumer_price: number | null;
  price_3_plus: number | null;
  price_6_plus: number | null;
  box_price: number | null;
  main_image_url: string | null;
  is_available: boolean;
  category: CatalogCategory;
  extraCategories: CatalogCategory[];
  brand: CatalogBrand;
  images: CatalogImage[];
};
export type SiteSettings = {
  whatsappNumber: string | null;
  whatsappProductMessage: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
};

const extraCategorySelect =
  "product_categories(is_primary,category:categories(id,name,slug))";
const catalogSelect = `id,name,slug,description,short_description,detail_points,consumer_price,price_3_plus,price_6_plus,box_price,main_image_url,is_available,category:categories!products_category_id_fkey(id,name,slug),brand:brands(id,name,slug),images:product_images(id,image_url,alt_text,sort_order),${extraCategorySelect}`;
const catalogCardSelect = `id,name,slug,consumer_price,price_3_plus,price_6_plus,box_price,main_image_url,is_available,category:categories!products_category_id_fkey(id,name,slug),brand:brands(id,name,slug),${extraCategorySelect}`;

function categoryName(slug: string) {
  return slug
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const preview = previewProducts.map((product, index) => ({
  id: `preview-${index}`,
  name: product.name,
  slug: product.slug,
  description: product.description || null,
  short_description: product.shortDescription || null,
  detail_points: [],
  consumer_price: product.price ?? null,
  price_3_plus: null,
  price_6_plus: null,
  box_price: null,
  main_image_url: null,
  is_available: product.isAvailable,
  extraCategories: [],
  category: {
    id: product.category,
    slug: product.category,
    name: categoryName(product.category),
  },
  brand: {
    id: product.brandSlug,
    slug: product.brandSlug,
    name: product.brand,
  },
  images: [],
})) satisfies CatalogProduct[];

type CatalogCategoryRow = {
  is_primary: boolean;
  category: CatalogCategory | CatalogCategory[] | null;
};

type CatalogProductRow = Omit<CatalogProduct, "extraCategories"> & {
  extraCategories?: CatalogCategory[];
  product_categories?: CatalogCategoryRow[];
};

function asCategory(
  value: CatalogCategory | CatalogCategory[] | null | undefined,
): CatalogCategory | null {
  const item = Array.isArray(value) ? value[0] : value;
  if (!item?.id || !item.name || !item.slug) return null;
  return { id: item.id, name: item.name, slug: item.slug };
}

function extraCategoriesFromRow(product: CatalogProductRow) {
  if (product.extraCategories?.length) {
    return product.extraCategories.slice(0, MAX_EXTRA_CATEGORIES);
  }
  const extras: CatalogCategory[] = [];
  const seen = new Set<string>([product.category?.id]);
  for (const row of product.product_categories ?? []) {
    if (row.is_primary) continue;
    const category = asCategory(row.category);
    if (!category || seen.has(category.id)) continue;
    seen.add(category.id);
    extras.push(category);
    if (extras.length >= MAX_EXTRA_CATEGORIES) break;
  }
  return extras;
}

function normalizeProducts(data: CatalogProductRow[] | null) {
  return (data ?? []).map((product) => {
    const extraCategories = extraCategoriesFromRow(product);
    const { product_categories: _rows, ...rest } = product;
    return {
      ...rest,
      extraCategories,
      images: [...(product.images ?? [])].sort(
        (first, second) => first.sort_order - second.sort_order,
      ),
      detail_points: product.detail_points ?? [],
      main_image_url: product.main_image_url?.startsWith("/catalogo/")
        ? null
        : product.main_image_url,
    };
  });
}

export async function getCatalogProducts() {
  if (!isSupabaseConfigured()) return preview;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("products")
      .select(catalogCardSelect)
      .eq("is_active", true)
      .order("name");
    if (error) {
      sentryErrorReport(error, "PRODUCTS_QUERY - LIST");
      return [];
    }
    return normalizeProducts(data as CatalogProductRow[] | null);
  } catch (error) {
    sentryErrorReport(error, "PRODUCTS_QUERY - LIST");
    return [];
  }
}

export type { CatalogQuery };

function normalizeCards(data: unknown) {
  return normalizeProducts((data ?? []) as CatalogProductRow[]);
}

export async function getCatalogPage(query: CatalogQuery) {
  const pageSize = 30;
  const requestedPage = Math.max(1, query.page ?? 1);
  const brand = normalizeCatalogSlug(query.brand);
  const category = normalizeCatalogSlug(query.category);
  if (!isSupabaseConfigured()) {
    const filtered = applyCatalogQuery(preview, { ...query, brand, category });
    const sorted = sortCatalogProducts(filtered, query.sort);
    return paginateCatalog(sorted, pageSize, requestedPage);
  }
  try {
    const supabase = await createClient();
    let categoryId: string | undefined;
    let brandId: string | undefined;
    let categoryLinkedProductIds: string[] = [];
    if (category) {
      const { data, error } = await supabase
        .from("categories")
        .select("id")
        .eq("slug", category)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { products: [], total: 0, page: 1, pageSize };
      categoryId = data.id;
      const { data: linked, error: linkedError } = await supabase
        .from("product_categories")
        .select("product_id")
        .eq("category_id", categoryId);
      if (linkedError) throw linkedError;
      categoryLinkedProductIds = uniqueProductIds(linked);
    }
    if (brand) {
      const { data, error } = await supabase
        .from("brands")
        .select("id")
        .eq("slug", brand)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { products: [], total: 0, page: 1, pageSize };
      brandId = data.id;
    }
    const search = query.q?.trim();
    const escapedSearch = search ? escapePostgrestSearchTerm(search) : "";
    let searchProductIds: string[] = [];
    if (escapedSearch) {
      const { data: namedCategories, error: namedError } = await supabase
        .from("categories")
        .select("id")
        .ilike("name", `%${escapedSearch}%`);
      if (namedError) throw namedError;
      const namedIds = (namedCategories ?? []).map((row) => row.id);
      if (namedIds.length > 0) {
        const { data: namedLinks, error: namedLinksError } = await supabase
          .from("product_categories")
          .select("product_id")
          .in("category_id", namedIds);
        if (namedLinksError) throw namedLinksError;
        searchProductIds = uniqueProductIds(namedLinks);
      }
    }
    const searchFilter = escapedSearch
      ? productSearchOrFilter(escapedSearch, searchProductIds, ["name"])
      : "";
    let countQuery = supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);
    if (categoryId) {
      countQuery =
        categoryLinkedProductIds.length > 0
          ? countQuery.in("id", categoryLinkedProductIds)
          : countQuery.eq("category_id", categoryId);
    }
    if (brandId) countQuery = countQuery.eq("brand_id", brandId);
    if (searchFilter) countQuery = countQuery.or(searchFilter);
    const { count, error: countError } = await countQuery;
    if (countError) throw countError;
    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);

    let productsQuery = supabase
      .from("products")
      .select(catalogCardSelect)
      .eq("is_active", true);
    if (categoryId) {
      productsQuery =
        categoryLinkedProductIds.length > 0
          ? productsQuery.in("id", categoryLinkedProductIds)
          : productsQuery.eq("category_id", categoryId);
    }
    if (brandId) productsQuery = productsQuery.eq("brand_id", brandId);
    if (searchFilter) productsQuery = productsQuery.or(searchFilter);
    if (query.sort === "price-asc")
      productsQuery = productsQuery.order("consumer_price", {
        ascending: true,
        nullsFirst: false,
      });
    else if (query.sort === "price-desc")
      productsQuery = productsQuery.order("consumer_price", {
        ascending: false,
        nullsFirst: false,
      });
    else if (query.sort === "name-desc")
      productsQuery = productsQuery.order("name", { ascending: false });
    else productsQuery = productsQuery.order("name", { ascending: true });
    const { data, error } = await productsQuery.range(
      (page - 1) * pageSize,
      page * pageSize - 1,
    );
    if (error) throw error;
    return {
      products: normalizeCards(data),
      total,
      page,
      pageSize,
    };
  } catch (error) {
    sentryErrorReport(error, "PRODUCTS_QUERY - CATALOG_PAGE");
    return { products: [], total: 0, page: 1, pageSize };
  }
}

export async function getCatalogFilters() {
  if (!isSupabaseConfigured()) {
    return {
      categories: sortByLocalizedName([
        ...new Map(
          preview.map((product) => [product.category.slug, product.category]),
        ).values(),
      ]),
      brands: sortByLocalizedName([
        ...new Map(
          preview.map((product) => [product.brand.slug, product.brand]),
        ).values(),
      ]),
    };
  }
  try {
    const supabase = await createClient();
    const [categories, brands] = await Promise.all([
      supabase
        .from("categories")
        .select("name,slug")
        .eq("is_active", true)
        .order("name"),
      supabase
        .from("brands")
        .select("name,slug")
        .eq("is_active", true)
        .order("name"),
    ]);
    if (categories.error) {
      sentryErrorReport(categories.error, "CATALOG_QUERY - CATEGORIES");
    }
    if (brands.error) {
      sentryErrorReport(brands.error, "CATALOG_QUERY - BRANDS");
    }
    return {
      categories: sortByLocalizedName(
        categories.error ? [] : (categories.data ?? []),
      ),
      brands: sortByLocalizedName(brands.error ? [] : (brands.data ?? [])),
    };
  } catch (error) {
    sentryErrorReport(error, "CATALOG_QUERY - FILTERS");
    return { categories: [], brands: [] };
  }
}

export const getCatalogProduct = cache(async (slug: string) => {
  if (!isSupabaseConfigured()) {
    return preview.find((product) => product.slug === slug) ?? null;
  }
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("products")
      .select(catalogSelect)
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();
    if (error) {
      sentryErrorReport(error, "PRODUCTS_QUERY - DETAIL");
      return null;
    }
    if (!data) return null;
    return normalizeProducts([data as CatalogProductRow])[0] ?? null;
  } catch (error) {
    sentryErrorReport(error, "PRODUCTS_QUERY - DETAIL");
    return null;
  }
});

export async function getSiteSettings(): Promise<SiteSettings> {
  const fallback = {
    whatsappNumber: process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || null,
    whatsappProductMessage:
      'Hola, me interesa "{{product_name}}". Quisiera más información sobre este producto. {{product_url}}',
    instagramUrl:
      process.env.NEXT_PUBLIC_INSTAGRAM_URL || DEFAULT_SOCIAL_URLS.instagram,
    facebookUrl: DEFAULT_SOCIAL_URLS.facebook,
    tiktokUrl: DEFAULT_SOCIAL_URLS.tiktok,
  };
  if (!isSupabaseConfigured()) return fallback;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("site_settings")
      .select(
        "whatsapp_number,whatsapp_product_message,instagram_url,facebook_url,tiktok_url",
      )
      .eq("id", 1)
      .maybeSingle();
    if (error) {
      const missingColumn =
        error.code === "42703" ||
        /instagram_url|facebook_url|tiktok_url|does not exist/i.test(
          error.message,
        );
      if (!missingColumn) sentryErrorReport(error, "SITE_SETTINGS_QUERY");
      const legacy = await supabase
        .from("site_settings")
        .select("whatsapp_number,whatsapp_product_message")
        .eq("id", 1)
        .maybeSingle();
      if (legacy.error || !legacy.data) {
        if (legacy.error)
          sentryErrorReport(legacy.error, "SITE_SETTINGS_QUERY");
        return fallback;
      }
      return {
        ...fallback,
        whatsappNumber: legacy.data.whatsapp_number,
        whatsappProductMessage: legacy.data.whatsapp_product_message,
      };
    }
    return !data
      ? fallback
      : {
          whatsappNumber: data.whatsapp_number,
          whatsappProductMessage: data.whatsapp_product_message,
          instagramUrl: data.instagram_url || fallback.instagramUrl,
          facebookUrl: data.facebook_url || fallback.facebookUrl,
          tiktokUrl: data.tiktok_url || fallback.tiktokUrl,
        };
  } catch (error) {
    sentryErrorReport(error, "SITE_SETTINGS_QUERY");
    return fallback;
  }
}

export function getRelatedProducts(
  products: CatalogProduct[],
  product: CatalogProduct,
  limit = 4,
) {
  return sortRelatedProducts(products, product, limit);
}

export function getDiverseProducts(products: CatalogProduct[], limit = 4) {
  const selected: CatalogProduct[] = [];
  const ordered = [...products].sort(
    (first, second) =>
      Number(Boolean(second.main_image_url)) -
      Number(Boolean(first.main_image_url)),
  );
  for (const product of ordered) {
    if (!selected.some((item) => item.category.slug === product.category.slug))
      selected.push(product);
    if (selected.length === limit) break;
  }
  for (const product of ordered) {
    if (!selected.some((item) => item.id === product.id))
      selected.push(product);
    if (selected.length === limit) break;
  }
  return selected;
}
