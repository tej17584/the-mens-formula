import { z } from "zod";

export const referenceNameSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export function slugifyReferenceName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function parseReferenceName(raw: unknown) {
  const parsed = referenceNameSchema.safeParse({ name: raw });
  if (!parsed.success) return { ok: false as const };
  const slug = slugifyReferenceName(parsed.data.name);
  if (!slug) return { ok: false as const };
  return { ok: true as const, name: parsed.data.name, slug };
}
