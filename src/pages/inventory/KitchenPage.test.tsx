// Kuhinja: izdavanje lekova i potrošnog materijala sa stanja doma i poništavanje.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
vi.mock("@shared/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@shared/lib/dateText", async (orig) => ({ ...(await orig<typeof import("@shared/lib/dateText")>()), todayIso: () => "2026-12-24" }));

import KitchenPage from "./KitchenPage";

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (url: string) => {
    if (url === "/api/stock-issues")
      return {
        data: {
          issues: [{ _id: "i1", kind: "article", item: "a1", name: "Rukavice", amount: 30, unitPrice: 12, date: "2026-12-20T00:00:00.000Z", note: "za podelu obroka", createdBy: { name: "Ana", lastName: "A" } }],
        },
      };
    if (url === "/api/articles") return { data: { articles: [{ _id: "a1", name: "Rukavice", price: 12, quantity: 70, unitsPerPackage: 50 }, { _id: "a2", name: "Kese", price: 3, quantity: 5 }] } };
    if (url === "/api/medicine") return { data: { medicines: [] } };
    return { data: {} };
  });
  api.post.mockResolvedValue({ data: { issue: {} } });
  api.delete.mockResolvedValue({ data: { message: "Vraćeno na stanje: Rukavice (30)." } });
});

describe("Kuhinja", () => {
  it("spisak izdatog za tekući mesec, sa vrednošću", async () => {
    renderWithProviders(<KitchenPage />);
    expect(await screen.findByText("za podelu obroka")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/stock-issues", { params: { from: "2026-12-01", to: "2026-12-24" } });
    expect(screen.getAllByText(/360,00 RSD/).length).toBeGreaterThan(0);
  });

  it("Izdaj kuhinji: pakovanja + komadi, šalje se ukupna količina; previše → dugme isključeno", async () => {
    const { user } = renderWithProviders(<KitchenPage />);
    await user.click(screen.getByRole("button", { name: "Izdaj kuhinji" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Potrošni materijal"), "Ruk");
    await user.click(await screen.findByRole("option", { name: /Rukavice/ }));
    await user.type(within(dialog).getByLabelText("Pakovanja"), "2");
    expect(within(dialog).getByText("Na stanju doma ima 70 kom.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Izdaj" })).toBeDisabled();
    await user.clear(within(dialog).getByLabelText("Pakovanja"));
    await user.type(within(dialog).getByLabelText("Pakovanja"), "1");
    await user.type(within(dialog).getByLabelText("Pojedinačno"), "5");
    await user.type(within(dialog).getByLabelText("Napomena (nije obavezno)"), "doručak");
    await user.click(within(dialog).getByRole("button", { name: "Izdaj" }));
    expect(api.post).toHaveBeenCalledWith("/api/stock-issues", { kind: "article", itemId: "a1", amount: 55, date: "2026-12-24", note: "doručak" });
  });

  it("poništavanje traži potvrdu i vraća na stanje", async () => {
    const { user } = renderWithProviders(<KitchenPage />);
    await user.click(await screen.findByRole("button", { name: "Akcije za Rukavice" }));
    await user.click(screen.getByRole("menuitem", { name: /Poništi/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Poništi" }));
    expect(api.delete).toHaveBeenCalledWith("/api/stock-issues/i1");
  });
});
