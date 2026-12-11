"use server";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { guardAdminAction } from "@/lib/admin-auth";
import {
  moneyOrNull,
  parseMainImageSelection,
  parseProductFormData,
  productRowValues,
} from "@/lib/dashboard/product-form-values";
import { MAX_EXTRA_CATEGORIES } from "@/lib/product-categories";
import { sentryErrorReport } from "@/lib/sentry";
import { createAdminClient } from "@/lib/supabase/admin";

export type DashboardActionState = {
  success?: boolean;
  error?: string;
};

const maxUploadBytes = 5 * 1024 * 1024;

function message(): DashboardActionState {
  return {
    error: "No se pudo guardar. Revisa los campos e inténtalo otra vez.",
  };
}

function getFiles(formData: FormData) {
  return formData
    .getAll("images")
    .filter((value): value is File => value instanceof File && value.size > 0);
}

function hasInvalidImage(files: File[]) {
  return files.some(
    (file) =>
      file.size > maxUploadBytes ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type),
  );
}

function storagePath(productId: string, imageUrl: string) {
  try {
    const marker = "/products/";
    const path = new URL(imageUrl).pathname;
    const start = path.indexOf(marker);
    const candidate = start >= 0 ? path.slice(start + marker.length) : "";
    return candidate.startsWith(`${productId}/`) ? candidate : null;
  } catch {
    return null;
  }
}

type UploadedImage = {
  id: string;
  product_id: string;
  image_url: string;
  alt_text: string;
  sort_order: number;
};

async function removeUploadedAssets(
  productId: string,
  images: Pick<UploadedImage, "image_url">[],
) {
  if (!images.length) return;
  const supabase = createAdminClient();
  const paths = images
    .map((image) => storagePath(productId, image.image_url))
    .filter((path): path is string => Boolean(path));
  if (paths.length) {
    const { error } = await supabase.storage.from("products").remove(paths);
    if (error) sentryErrorReport(error, "PRODUCT_IMAGES - ROLLBACK_STORAGE");
  }
  const urls = images.map((image) => image.image_url);
  const { error: deleteError } = await supabase
    .from("product_images")
    .delete()
    .eq("product_id", productId)
    .in("image_url", urls);
  if (deleteError) {
    sentryErrorReport(deleteError, "PRODUCT_IMAGES - ROLLBACK_RECORDS");
  }
}

async function uploadImages(productId: string, files: File[], offset: number) {
  const supabase = createAdminClient();
  const images: UploadedImage[] = [];
  const stagedPaths: string[] = [];

  try {
    for (const [index, file] of files.entries()) {
      const bytes = Buffer.from(await file.arrayBuffer());
      const optimized = await sharp(bytes)
        .rotate()
        .resize({
          width: 1800,
          height: 1800,
          fit: "inside",
          withoutEnlargement: true,
        })
        .webp({ quality: 86 })
        .toBuffer();
      // UUID keys avoid collisions on replace: upload runs before old objects
      // are deleted, so sequential names like `1.webp` fail with upsert:false.
      const path = `${productId}/${randomUUID()}.webp`;
      const { error: uploadError } = await supabase.storage
        .from("products")
        .upload(path, optimized, {
          contentType: "image/webp",
          cacheControl: "31536000",
          upsert: false,
        });
      if (uploadError) {
        sentryErrorReport(uploadError, "PRODUCT_IMAGES - UPLOAD");
        throw new Error("UPLOAD_FAILED");
      }
      stagedPaths.push(path);
      const { data } = supabase.storage.from("products").getPublicUrl(path);
      images.push({
        id: "",
        product_id: productId,
        image_url: data.publicUrl,
        alt_text: file.name.slice(0, 220),
        sort_order: offset + index,
      });
    }
  } catch (error) {
    if (stagedPaths.length) {
      const { error: rollbackError } = await supabase.storage
        .from("products")
        .remove(stagedPaths);
      if (rollbackError) {
        sentryErrorReport(rollbackError, "PRODUCT_IMAGES - UPLOAD_ROLLBACK");
      }
    }
    if (!(error instanceof Error && error.message === "UPLOAD_FAILED")) {
      sentryErrorReport(error, "PRODUCT_IMAGES - PROCESS");
    }
    throw error;
  }

  if (!images.length) return [];
  const { data: inserted, error } = await supabase
    .from("product_images")
    .insert(
      images.map(({ id: _id, ...row }) => row),
    )
    .select("id,product_id,image_url,alt_text,sort_order");
  if (error) {
    sentryErrorReport(error, "PRODUCT_IMAGES - CREATE_RECORDS");
    if (stagedPaths.length) {
      await supabase.storage.from("products").remove(stagedPaths);
    }
    throw new Error("IMAGE_RECORDS_FAILED");
  }
  return (inserted ?? []) as UploadedImage[];
}

async function syncProductCategories(
  productId: string,
  primaryCategoryId: string,
  extraCategoryIds: string[],
) {
  const supabase = createAdminClient();
  const extras = extraCategoryIds
    .filter((id) => id !== primaryCategoryId)
    .slice(0, MAX_EXTRA_CATEGORIES);
  const keep = new Set([primaryCategoryId, ...extras]);
  const rows = [
    {
      product_id: productId,
      category_id: primaryCategoryId,
      is_primary: true,
    },
    ...extras.map((category_id) => ({
      product_id: productId,
      category_id,
      is_primary: false,
    })),
  ];
  // Clear the one-primary unique index before swapping which category is primary.
  const { error: demoteError } = await supabase
    .from("product_categories")
    .update({ is_primary: false })
    .eq("product_id", productId);
  if (demoteError) {
    sentryErrorReport(demoteError, "PRODUCT_CATEGORIES - DEMOTE");
    throw demoteError;
  }
  const { error: upsertError } = await supabase
    .from("product_categories")
    .upsert(rows, { onConflict: "product_id,category_id" });
  if (upsertError) {
    sentryErrorReport(upsertError, "PRODUCT_CATEGORIES - UPSERT");
    throw upsertError;
  }
  const { data: existing, error: listError } = await supabase
    .from("product_categories")
    .select("category_id")
    .eq("product_id", productId);
  if (listError) {
    sentryErrorReport(listError, "PRODUCT_CATEGORIES - LIST");
    throw listError;
  }
  const stale = (existing ?? [])
    .map((row) => row.category_id)
    .filter((categoryId) => !keep.has(categoryId));
  if (!stale.length) return;
  const { error: deleteError } = await supabase
    .from("product_categories")
    .delete()
    .eq("product_id", productId)
    .in("category_id", stale);
  if (deleteError) {
    sentryErrorReport(deleteError, "PRODUCT_CATEGORIES - DELETE_STALE");
    throw deleteError;
  }
}

async function reorderProductImages(
  productId: string,
  mainImageId: string | null,
  mainImageIndex: number | null,
  newImageIdsInUploadOrder: string[],
) {
  const supabase = createAdminClient();
  const { data: rows, error } = await supabase
    .from("product_images")
    .select("id,sort_order")
    .eq("product_id", productId)
    .order("sort_order");
  if (error) {
    sentryErrorReport(error, "PRODUCT_IMAGES - REORDER_QUERY");
    throw error;
  }
  if (!rows?.length) return;

  const orderedIds = rows.map((row) => row.id);
  let mainId: string | undefined;
  if (mainImageId && orderedIds.includes(mainImageId)) {
    mainId = mainImageId;
  } else if (
    mainImageIndex !== null &&
    mainImageIndex >= 0 &&
    mainImageIndex < newImageIdsInUploadOrder.length
  ) {
    const candidate = newImageIdsInUploadOrder[mainImageIndex];
    if (orderedIds.includes(candidate)) mainId = candidate;
  }
  if (!mainId) mainId = orderedIds[0];
  const finalOrder = [mainId, ...orderedIds.filter((id) => id !== mainId)];

  for (const [index, id] of finalOrder.entries()) {
    const { error: tempError } = await supabase
      .from("product_images")
      .update({ sort_order: 1000 + index })
      .eq("id", id)
      .eq("product_id", productId);
    if (tempError) {
      sentryErrorReport(tempError, "PRODUCT_IMAGES - REORDER_TEMP");
      throw tempError;
    }
  }
  for (const [index, id] of finalOrder.entries()) {
    const { error: finalError } = await supabase
      .from("product_images")
      .update({ sort_order: index })
      .eq("id", id)
      .eq("product_id", productId);
    if (finalError) {
      sentryErrorReport(finalError, "PRODUCT_IMAGES - REORDER_FINAL");
      throw finalError;
    }
  }
}

const productSnapshotSelect =
  "name, brand_id, category_id, description, short_description, detail_points, stock, consumer_price, price, price_3_plus, price_6_plus, box_price, is_available, is_active, main_image_url";

type ProductSnapshot = {
  name: string;
  brand_id: string;
  category_id: string;
  description: string | null;
  short_description: string | null;
  detail_points: string[];
  stock: number | null;
  consumer_price: number | null;
  price: number | null;
  price_3_plus: number | null;
  price_6_plus: number | null;
  box_price: number | null;
  is_available: boolean;
  is_active: boolean;
  main_image_url: string | null;
};

async function updateMainImage(productId: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("product_images")
    .select("image_url")
    .eq("product_id", productId)
    .order("sort_order")
    .limit(1)
    .maybeSingle();
  if (error) {
    sentryErrorReport(error, "PRODUCT_IMAGES - MAIN_QUERY");
    throw error;
  }
  const { error: updateError } = await supabase
    .from("products")
    .update({ main_image_url: data?.image_url ?? null })
    .eq("id", productId);
  if (updateError) {
    sentryErrorReport(updateError, "PRODUCT_IMAGES - MAIN_UPDATE");
    throw updateError;
  }
}

function refreshProductPaths(slug?: string) {
  revalidatePath("/");
  revalidatePath("/catalogo");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/products");
  if (slug) revalidatePath(`/catalogo/${slug}`);
}

export async function createProductAction(
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const authError = await guardAdminAction();
  if (authError) return { error: authError };
  const parsed = parseProductFormData(formData);
  const mainImageSelection = parseMainImageSelection(formData);
  const files = getFiles(formData);
  if (
    !parsed.success ||
    !files.length ||
    files.length > 3 ||
    hasInvalidImage(files)
  )
    return message();

  const supabase = createAdminClient();
  const values = {
    ...productRowValues(parsed.data),
    // The database trigger replaces both temporary values with the next
    // immutable, short SKU and its matching public slug.
    sku: "TMF-PENDING",
    slug: "pending",
  };
  const { data: product, error } = await supabase
    .from("products")
    .insert(values)
    .select("id,slug")
    .single();
  if (error || !product) {
    if (error) sentryErrorReport(error, "PRODUCT_ACTION - CREATE");
    return message();
  }

  const distributorPrice = moneyOrNull(parsed.data.distributorPrice);
  if (distributorPrice !== null) {
    const { error: internalError } = await supabase
      .from("product_internal")
      .insert({
        product_id: product.id,
        distributor_unit_price: distributorPrice,
      });
    if (internalError) {
      sentryErrorReport(internalError, "PRODUCT_ACTION - CREATE_INTERNAL");
      await supabase.from("products").delete().eq("id", product.id);
      return message();
    }
  }

  try {
    const uploaded = await uploadImages(product.id, files, 0);
    await syncProductCategories(
      product.id,
      parsed.data.categoryId,
      parsed.data.extraCategoryIds,
    );
    await reorderProductImages(
      product.id,
      mainImageSelection.mainImageId,
      mainImageSelection.mainImageIndex,
      uploaded.map((image) => image.id),
    );
    await updateMainImage(product.id);
  } catch {
    await supabase.from("products").delete().eq("id", product.id);
    return message();
  }

  refreshProductPaths(product.slug);
  return { success: true };
}

export async function updateProductAction(
  productId: string,
  _previous: DashboardActionState,
  formData: FormData,
): Promise<DashboardActionState> {
  const authError = await guardAdminAction();
  if (authError) return { error: authError };
  const parsed = parseProductFormData(formData);
  const mainImageSelection = parseMainImageSelection(formData);
  const files = getFiles(formData);
  const removedIds = formData
    .getAll("removeImageId")
    .filter((value): value is string => typeof value === "string");
  if (!parsed.success || files.length > 3 || hasInvalidImage(files))
    return message();

  const supabase = createAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("product_images")
    .select("id,image_url,sort_order")
    .eq("product_id", productId)
    .order("sort_order");
  if (existingError) {
    sentryErrorReport(existingError, "PRODUCT_IMAGES - QUERY");
    return message();
  }
  const retained = (existing ?? []).filter(
    (image) => !removedIds.includes(image.id),
  );
  if (!retained.length && !files.length) return message();
  if (retained.length + files.length > 3) return message();

  // Include rows pending removal so new sort_order values do not collide with
  // the unique (product_id, sort_order) index before those rows are deleted.
  const uploadOffset =
    (existing ?? []).length > 0
      ? Math.max(...(existing ?? []).map((image) => image.sort_order)) + 1
      : 0;

  let stagedUploads: UploadedImage[] = [];
  try {
    if (files.length) {
      stagedUploads = await uploadImages(productId, files, uploadOffset);
    }
  } catch {
    return message();
  }

  const { data: snapshot, error: snapshotError } = await supabase
    .from("products")
    .select(productSnapshotSelect)
    .eq("id", productId)
    .single();
  if (snapshotError || !snapshot) {
    if (snapshotError) {
      sentryErrorReport(snapshotError, "PRODUCT_ACTION - SNAPSHOT");
    }
    await removeUploadedAssets(productId, stagedUploads);
    return message();
  }

  const values = productRowValues(parsed.data);
  const { data: product, error } = await supabase
    .from("products")
    .update(values)
    .eq("id", productId)
    .select("slug")
    .single();
  if (error || !product) {
    if (error) sentryErrorReport(error, "PRODUCT_ACTION - UPDATE");
    await removeUploadedAssets(productId, stagedUploads);
    return message();
  }

  const distributorPrice = moneyOrNull(parsed.data.distributorPrice);
  const { error: internalError } = await supabase
    .from("product_internal")
    .upsert({
      product_id: productId,
      distributor_unit_price: distributorPrice,
    });
  if (internalError) {
    sentryErrorReport(internalError, "PRODUCT_ACTION - UPDATE_INTERNAL");
    await supabase
      .from("products")
      .update(snapshot as ProductSnapshot)
      .eq("id", productId);
    await removeUploadedAssets(productId, stagedUploads);
    return message();
  }

  const removed = (existing ?? []).filter((image) =>
    removedIds.includes(image.id),
  );
  if (removed.length) {
    const paths = removed
      .map((image) => storagePath(productId, image.image_url))
      .filter((path): path is string => Boolean(path));
    if (paths.length) {
      const { error: storageError } = await supabase.storage
        .from("products")
        .remove(paths);
      if (storageError) {
        sentryErrorReport(storageError, "PRODUCT_IMAGES - DELETE");
        return message();
      }
    }
    const { error: deleteError } = await supabase
      .from("product_images")
      .delete()
      .in("id", removedIds)
      .eq("product_id", productId);
    if (deleteError) {
      sentryErrorReport(deleteError, "PRODUCT_IMAGES - DELETE_RECORDS");
      return message();
    }
  }

  try {
    await reorderProductImages(
      productId,
      mainImageSelection.mainImageId,
      mainImageSelection.mainImageIndex,
      stagedUploads.map((image) => image.id),
    );
    await updateMainImage(productId);
    await syncProductCategories(
      productId,
      parsed.data.categoryId,
      parsed.data.extraCategoryIds,
    );
  } catch {
    return message();
  }
  refreshProductPaths(product.slug);
  revalidatePath(`/dashboard/products/${productId}`);
  return { success: true };
}

export async function setProductAvailability(
  productId: string,
  isAvailable: boolean,
) {
  const authError = await guardAdminAction();
  if (authError) return { error: authError };
  const { data, error } = await createAdminClient()
    .from("products")
    .update({ is_available: isAvailable })
    .eq("id", productId)
    .select("slug")
    .single();
  if (error) {
    sentryErrorReport(error, "PRODUCT_ACTION - AVAILABILITY");
    return { error: "No se pudo actualizar la disponibilidad." };
  }
  refreshProductPaths(data.slug);
  return { success: true };
}

export async function setProductVisibility(
  productId: string,
  isActive: boolean,
) {
  const authError = await guardAdminAction();
  if (authError) return { error: authError };
  const { data, error } = await createAdminClient()
    .from("products")
    .update({ is_active: isActive })
    .eq("id", productId)
    .select("slug")
    .single();
  if (error) {
    sentryErrorReport(error, "PRODUCT_ACTION - VISIBILITY");
    return { error: "No se pudo actualizar la visibilidad." };
  }
  refreshProductPaths(data.slug);
  return { success: true };
}

export async function deleteProductAction(productId: string) {
  const authError = await guardAdminAction();
  if (authError) return { error: authError };
  const supabase = createAdminClient();
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("slug,images:product_images(image_url)")
    .eq("id", productId)
    .maybeSingle();
  if (productError) {
    sentryErrorReport(productError, "PRODUCT_ACTION - DELETE_QUERY");
    return { error: "No se pudo eliminar el producto." };
  }
  if (!product) return { error: "No se encontró el producto." };
  const paths = (product.images ?? [])
    .map((image) => storagePath(productId, image.image_url))
    .filter((path): path is string => Boolean(path));
  const slug = product.slug;
  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId);
  if (error) {
    sentryErrorReport(error, "PRODUCT_ACTION - DELETE");
    return { error: "No se pudo eliminar el producto." };
  }
  if (paths.length) {
    const { error: storageError } = await supabase.storage
      .from("products")
      .remove(paths);
    if (storageError) {
      sentryErrorReport(storageError, "PRODUCT_IMAGES - DELETE");
    }
  }
  refreshProductPaths(slug);
  return { success: true };
}
