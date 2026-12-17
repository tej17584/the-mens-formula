import { describe, expect, it } from "vitest";
import {
  parseReferenceName,
  slugifyReferenceName,
} from "@/lib/dashboard/reference-name";

describe("slugifyReferenceName", () => {
  it("normalizes accents, case, and punctuation for catalog filters", () => {
    expect(slugifyReferenceName("LÁPIZ BLANCO")).toBe("lapiz-blanco");
    expect(slugifyReferenceName("GAMMA+")).toBe("gamma");
    expect(slugifyReferenceName("GILLETTE DORCO ROJO")).toBe(
      "gillette-dorco-rojo",
    );
  });

  it("collapses extra separators and trims edges", () => {
    expect(slugifyReferenceName("  Beauty   Style  ")).toBe("beauty-style");
    expect(slugifyReferenceName("---Wahl---")).toBe("wahl");
  });
});

describe("parseReferenceName", () => {
  it("accepts a valid name and returns its slug", () => {
    expect(parseReferenceName("  Level3  ")).toEqual({
      ok: true,
      name: "Level3",
      slug: "level3",
    });
  });

  it("rejects names that are too short or empty after trim", () => {
    expect(parseReferenceName("A")).toEqual({ ok: false });
    expect(parseReferenceName("   ")).toEqual({ ok: false });
    expect(parseReferenceName(null)).toEqual({ ok: false });
  });

  it("rejects names that cannot produce a slug", () => {
    expect(parseReferenceName("++")).toEqual({ ok: false });
    expect(parseReferenceName("***")).toEqual({ ok: false });
  });
});
