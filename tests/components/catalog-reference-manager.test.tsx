import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CatalogReferenceManager } from "@/components/dashboard/catalog-reference-manager";

const manageBrandAction = vi.fn(
  async (_previous: unknown, _formData: FormData) => ({}),
);
const manageCategoryAction = vi.fn(
  async (_previous: unknown, _formData: FormData) => ({}),
);

vi.mock("@/actions/dashboard-references", () => ({
  manageBrandAction: (previous: unknown, formData: FormData) =>
    manageBrandAction(previous, formData),
  manageCategoryAction: (previous: unknown, formData: FormData) =>
    manageCategoryAction(previous, formData),
}));

const brands = [
  {
    id: "4046de1d-4e13-4efa-8fe5-e8e7ea2821f6",
    name: "Level3",
    slug: "level3",
    productCount: 4,
  },
];
const categories = [
  {
    id: "fdf1781c-a659-4ef2-ae6c-9693cc478e9c",
    name: "Afeitado",
    slug: "afeitado",
    productCount: 0,
  },
];

describe("CatalogReferenceManager", () => {
  beforeEach(() => {
    manageBrandAction.mockClear();
    manageCategoryAction.mockClear();
  });

  it("shows edit actions next to each brand and category", () => {
    render(<CatalogReferenceManager brands={brands} categories={categories} />);

    expect(
      screen.getByRole("button", { name: "Editar Level3" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Editar Afeitado" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Eliminar Level3" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Eliminar Afeitado" }),
    ).toBeEnabled();
  });

  it("lets an admin rename a brand from the inline editor", async () => {
    const user = userEvent.setup();
    manageBrandAction.mockResolvedValueOnce({ success: "updated" });

    render(<CatalogReferenceManager brands={brands} categories={categories} />);

    await user.click(screen.getByRole("button", { name: "Editar Level3" }));
    const input = screen.getByRole("textbox", { name: "Nuevo nombre" });
    expect(input).toHaveValue("Level3");

    await user.clear(input);
    await user.type(input, "Level 3");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(manageBrandAction).toHaveBeenCalledTimes(1);
    const formData = manageBrandAction.mock.calls[0][1] as FormData;
    expect(formData.get("intent")).toBe("update");
    expect(formData.get("id")).toBe(brands[0].id);
    expect(formData.get("name")).toBe("Level 3");
  });

  it("cancels an in-progress rename without submitting", async () => {
    const user = userEvent.setup();
    render(<CatalogReferenceManager brands={brands} categories={categories} />);

    await user.click(screen.getByRole("button", { name: "Editar Afeitado" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(
      screen.queryByRole("textbox", { name: "Nuevo nombre" }),
    ).not.toBeInTheDocument();
    expect(manageCategoryAction).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Editar Afeitado" }),
    ).toBeInTheDocument();
  });
});
