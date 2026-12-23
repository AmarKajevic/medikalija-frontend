// Kartica "Zalihe" na profilu korisnika: unos porodičnih zaliha i (uprava) lekovi tog korisnika u rezervi.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
vi.mock("@shared/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@features/medicine/hooks/useMedicineOptions", () => ({ useMedicineOptions: () => ({ options: [], isLoading: false }) }));
vi.mock("@features/articles/ui/useArticleOptions", () => ({ useArticleOptions: () => ({ options: [], isLoading: false }) }));
vi.mock("@features/medicine/hooks/useMedicines", () => ({ useMedicines: () => ({ data: [] }) }));
vi.mock("@features/articles/hooks/useGetArticles", () => ({ useGetArticles: () => ({ data: [] }) }));
vi.mock("@features/articles/hooks/useGetPatientStockArticles", () => ({ useGetPatientStockArticles: () => ({ data: [], isLoading: false }) }));

import FamilyStockPanel from "./FamilyStockPanel";

beforeEach(() => {
  vi.clearAllMocks();
  api.get.mockImplementation(async (url: string) => {
    if (url === "/api/medicine-reserve")
      return {
        data: {
          reserve: [
            { _id: "r1", name: "Brufen 400", amount: 12, source: "family", patient: "p1", createdAt: "2026-12-01" },
            { _id: "r2", name: "Andol", amount: 5, source: "family", patient: "p2", createdAt: "2026-12-01" },
            { _id: "r3", name: "Prazno", amount: 0, source: "family", patient: "p1", createdAt: "2026-12-01" },
          ],
        },
      };
    if (url.startsWith("/api/medicine/patient/p1/medicines")) return { data: { patientStock: [{ _id: "pm1", quantity: 20, medicine: { _id: "m1", name: "Concor 5" } }] } };
    return { data: {} };
  });
  api.post.mockResolvedValue({ data: {} });
});

describe("Zalihe na profilu korisnika", () => {
  it("uprava: unos, porodično stanje i samo lekovi ovog korisnika u rezervi, sa vraćanjem", async () => {
    const { user } = renderWithProviders(<FamilyStockPanel patientId="p1" patientName="Milica Jovanović" manager />);
    expect(screen.getByText("Novi unos")).toBeInTheDocument();
    expect(await screen.findByText("Concor 5")).toBeInTheDocument();
    expect(await screen.findByText("Brufen 400")).toBeInTheDocument();
    expect(screen.queryByText("Andol")).toBeNull();
    expect(screen.queryByText("Prazno")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Vrati" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("option", { name: "Pacijentu (Milica Jovanović)" })).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Kome se vraća")).toHaveValue("family");
    expect(within(dialog).getByLabelText("Količina")).toHaveValue("12");
    await user.click(within(dialog).getByRole("button", { name: "Vrati" }));
    expect(api.post).toHaveBeenCalledWith("/api/medicine-reserve/return", { reserveId: "r1", amount: 12, destination: "family" });
  });

  it("sestra: bez rezerve (samo uprava), otpuštenom korisniku nema novog unosa", async () => {
    renderWithProviders(<FamilyStockPanel patientId="p1" patientName="Milica Jovanović" manager={false} canAdd={false} />);
    expect(await screen.findByText("Concor 5")).toBeInTheDocument();
    expect(screen.getByText("Korisnik je otpušten")).toBeInTheDocument();
    expect(screen.queryByText("U rezervi")).toBeNull();
    expect(screen.queryByRole("button", { name: /U rezervu/ })).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalledWith("/api/medicine-reserve");
  });
});
