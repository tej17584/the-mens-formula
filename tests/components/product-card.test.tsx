import { render, screen } from "@testing-library/react";
import { ProductCard } from "@/components/product-card";
import type { CatalogProduct } from "@/lib/catalog";

function catalogProduct(
  overrides: Partial<CatalogProduct> = {},
): CatalogProduct {
  return {
    id: "1",
    name: "Cera Telaraña Aroma Chicle",
    slug: "cera-telarana-aroma-chicle",
    description: "Cera de fijación.",
    short_description: null,
    detail_points: [],
    consumer_price: 60,
    price_3_plus: 55,
    price_6_plus: null,
    box_price: null,
    main_image_url: null,
    is_available: true,
    extraCategories: [],
    category: { id: "c1", name: "Tela de araña", slug: "tela-de-arana" },
    brand: { id: "b1", name: "4x4", slug: "4x4" },
    images: [],
    ...overrides,
  };
}

describe("ProductCard", () => {
  it("keeps the same price slot when a product is unavailable", () => {
    const { rerender } = render(<ProductCard product={catalogProduct()} />);
    expect(screen.getByText("Precio unitario")).toBeInTheDocument();
    expect(screen.getByText("Precios por volumen")).toBeInTheDocument();

    rerender(<ProductCard product={catalogProduct({ is_available: false })} />);
    expect(screen.getByText("Agotado")).toBeInTheDocument();
    expect(screen.getByText("Consultar precio")).toBeInTheDocument();
    expect(screen.queryByText("Precio unitario")).not.toBeInTheDocument();
    expect(screen.queryByText("Precios por volumen")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /ver producto/i }),
    ).toBeInTheDocument();
  });
});
