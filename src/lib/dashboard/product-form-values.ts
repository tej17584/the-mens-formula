import { z } from "zod";
import { MAX_EXTRA_CATEGORIES } from "@/lib/product-categories";

const textField = z.string().trim();

function optionalNonNegativeNumber(value: string) {
  if (!value.trim()) return true;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0;
}

function optionalWholeNumber(value: string) {
  if (!value.trim()) return true;
  const number = Number(value);
  return Number.isFinite(number) && Number.isInteger(number) && number >= 0;
}

const optionalAmountField = z
  .string()
  .trim()
  .max(64)
  .refine(optionalNonNegativeNumber, {
    message: "Ingresa un monto numérico válido (0 o mayor).",
  });

const optionalStockField = z
  .string()
  .trim()
  .max(32)
  .refine(optionalWholeNumber, {
    message: "Ingresa un número entero válido para el inventario.",
  });

export const MAX_PRODUCT_NAME = 80;
export const MAX_PRODUCT_DESCRIPTION = 400;

export const productFormSchema = z.object({
  name: textField.min(2).max(MAX_PRODUCT_NAME),
  brandId: z.string().uuid(),
  categoryId: z.string().uuid(),
  description: textField.max(MAX_PRODUCT_DESCRIPTION),
  shortDescription: textField.max(280),
  details: textField.max(5000),
  stock: optionalStockField,
  consumerPrice: optionalAmountField,
  distributorPrice: optionalAmountField,
  price3Plus: optionalAmountField,
  price6Plus: optionalAmountField,
  boxPrice: optionalAmountField,
  isAvailable: z.boolean(),
  isActive: z.boolean(),
});

export type ProductFormInput = z.infer<typeof productFormSchema>;

export type ParsedProductForm = ProductFormInput & {
  extraCategoryIds: string[];
};

const uuidField = z.string().uuid();

export function extraCategoryIdsFromForm(
  formData: FormData,
  primaryCategoryId: string,
) {
  const seen = new Set<string>();
  const extras: string[] = [];
  for (const value of formData.getAll("extraCategoryId")) {
    if (typeof value !== "string") continue;
    const id = value.trim();
    if (!id || id === primaryCategoryId || seen.has(id)) continue;
    if (!uuidField.safeParse(id).success) continue;
    seen.add(id);
    extras.push(id);
    if (extras.length >= MAX_EXTRA_CATEGORIES) break;
  }
  return extras;
}

export function numberOrNull(value: string) {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function moneyOrNull(value: string) {
  if (!value.trim()) return null;
  const number = Number(value.trim().replace(",", "."));
  if (!Number.isFinite(number)) return null;
  return Math.round(number * 100) / 100;
}

export function formatMoneyInput(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "";
  const number =
    typeof value === "number"
      ? value
      : Number(String(value).trim().replace(",", "."));
  if (!Number.isFinite(number)) {
    return typeof value === "string" ? value : "";
  }
  return (Math.round(number * 100) / 100).toFixed(2);
}

export function parseCheckbox(formData: FormData, name: string) {
  return formData.get(name) === "on";
}

export function parseProductFormData(
  formData: FormData,
):
  | { success: true; data: ParsedProductForm }
  | { success: false; error: z.ZodError<ProductFormInput> } {
  const parsed = productFormSchema.safeParse({
    name: formData.get("name"),
    brandId: formData.get("brandId"),
    categoryId: formData.get("categoryId"),
    description: formData.get("description") ?? "",
    shortDescription: formData.get("shortDescription") ?? "",
    details: formData.get("details") ?? "",
    stock: formData.get("stock") ?? "",
    consumerPrice: formData.get("consumerPrice") ?? "",
    distributorPrice: formData.get("distributorPrice") ?? "",
    price3Plus: formData.get("price3Plus") ?? "",
    price6Plus: formData.get("price6Plus") ?? "",
    boxPrice: formData.get("boxPrice") ?? "",
    isAvailable: parseCheckbox(formData, "isAvailable"),
    isActive: parseCheckbox(formData, "isActive"),
  });
  if (!parsed.success) return parsed;
  return {
    success: true,
    data: {
      ...parsed.data,
      extraCategoryIds: extraCategoryIdsFromForm(
        formData,
        parsed.data.categoryId,
      ),
    },
  };
}

export function parseMainImageSelection(formData: FormData) {
  const mainImageId = formData.get("mainImageId");
  const mainImageIndex = formData.get("mainImageIndex");
  const parsedIndex =
    typeof mainImageIndex === "string" && mainImageIndex.trim() !== ""
      ? Number(mainImageIndex)
      : null;
  return {
    mainImageId:
      typeof mainImageId === "string" &&
      mainImageId.trim() &&
      uuidField.safeParse(mainImageId).success
        ? mainImageId
        : null,
    mainImageIndex:
      parsedIndex !== null && Number.isInteger(parsedIndex) && parsedIndex >= 0
        ? parsedIndex
        : null,
  };
}

export const MAX_DETAIL_POINTS = 5;

export function capDetailLines(value: string) {
  const lines = value.split("\n");
  if (lines.length <= MAX_DETAIL_POINTS) return value;
  return lines.slice(0, MAX_DETAIL_POINTS).join("\n");
}

export function productRowValues(input: ProductFormInput) {
  return {
    name: input.name,
    brand_id: input.brandId,
    category_id: input.categoryId,
    description: input.description || null,
    short_description: input.shortDescription || null,
    detail_points: input.details
      .split("\n")
      .map((point) => point.trim())
      .filter(Boolean)
      .slice(0, MAX_DETAIL_POINTS),
    stock: numberOrNull(input.stock),
    consumer_price: moneyOrNull(input.consumerPrice),
    price: moneyOrNull(input.consumerPrice),
    price_3_plus: moneyOrNull(input.price3Plus),
    price_6_plus: moneyOrNull(input.price6Plus),
    box_price: moneyOrNull(input.boxPrice),
    is_available: input.isAvailable,
    is_active: input.isActive,
  };
}
