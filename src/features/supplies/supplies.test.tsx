// Perionica veša i higijenski paket: unos (od koga je, naplata od doma), opcije, odobravanje
// uprave i "Osnovno" na kartonu korisnika.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const auth = vi.hoisted(() => ({ user: { _id: "u1", role: "social-worker", name: "Jelena", lastName: "S" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

import SuppliesPage from "@pages/supplies/SuppliesPage";
import SupplyReview from "./ui/SupplyReview";
import PatientFacts from "./ui/PatientFacts";

const option = { _id: "o1", kind: "laundry", name: "Pranje i peglanje", priceRSD: 2500, active: true };
const pendingEntry = {
  _id: "e1",
  kind: "hygiene",
  patient: { _id: "p1", name: "Milica", lastName: "Jovanović" },
  name: "Mesečni paket",
  unitPriceRSD: 3200,
  amount: 1,
  provider: "home",
  providerName: "",
  date: "2026-12-05T00:00:00Z",
  note: "",
  status: "pending",
  rejectReason: "",
  chargedPrice: 0,
  createdBy: { _id: "u1", name: "Jelena", lastName: "S", role: "social-worker" },
};

beforeEach(() => {
  vi.clearAllMocks();
  auth.user.role = "social-worker";
  api.get.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/supplies/options")) return { data: { options: [option] } };
    if (url.startsWith("/api/supplies/entries")) return { data: { entries: url.includes("status=pending") ? [pendingEntry] : [] } };
    if (url.startsWith("/api/supplies/patient/")) {
      return {
        data: {
          care: { mobility: "Polupokretan, hoda uz hodalicu", selfCare: "", communication: "" },
          contract: { priceEUR: 950, room: "dvokrevetna soba", categories: [] },
          laundry: [{ _id: "x", kind: "laundry", name: "Pranje i peglanje", amount: 1, provider: "relative", providerName: "ćerka Jovana", date: "2026-12-04T00:00:00Z", status: "logged" }],
          hygiene: [],
          canManage: true,
        },
      };
    }
    return { data: { patients: [{ _id: "p1", name: "Milica", lastName: "Jovanović" }] } };
  });
  api.post.mockResolvedValue({ data: { message: "Poslato upravi na odobrenje.", entry: {} } });
});

describe("Usluge perionice veša", () => {
  it("socijalni radnik: od doma ide upravi na odobrenje, sa iznosom", async () => {
    const { user } = renderWithProviders(<SuppliesPage kind="laundry" />);
    expect(await screen.findByRole("heading", { name: "Usluge perionice veša" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Korisnik"));
    await user.click(await screen.findByRole("option", { name: /Jovanović Milica/ }));
    await waitFor(() => expect(screen.getByLabelText("Opcija")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Opcija"), "o1");
    await user.click(screen.getByText("Od doma"));
    await user.clear(screen.getByLabelText("Količina"));
    await user.type(screen.getByLabelText("Količina"), "2");
    expect(screen.getByText(/ide upravi na odobrenje/)).toBeInTheDocument();
    expect(screen.getByText("5.000,00 RSD")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "laundry", patientId: "p1", optionId: "o1", amount: 2, provider: "home", providerName: "" }));
    expect(notify.success).toHaveBeenCalledWith("Poslato upravi na odobrenje.");
  });

  it("od srodnika: polje Ko tačno; nova opcija u cenovniku", async () => {
    const { user } = renderWithProviders(<SuppliesPage kind="laundry" />);
    await user.click(await screen.findByText("Od srodnika"));
    expect(screen.getByLabelText("Ko tačno (nije obavezno)")).toBeInTheDocument();

    api.post.mockResolvedValueOnce({ data: { option: { ...option, _id: "o2", name: "Hemijsko čišćenje" } } });
    await user.type(screen.getByLabelText("Nova opcija"), "Hemijsko čišćenje");
    await user.type(screen.getByLabelText("Cena (RSD)"), "1.500");
    await user.click(screen.getByRole("button", { name: "Dodaj" }));
    expect(api.post).toHaveBeenCalledWith("/api/supplies/options", { kind: "laundry", name: "Hemijsko čišćenje", priceRSD: 1500 });
  });
});

describe("odobravanje i karton", () => {
  it("uprava prihvata unos socijalnog radnika", async () => {
    auth.user.role = "admin";
    api.post.mockResolvedValue({ data: { message: "Dodato u specifikaciju." } });
    const { user } = renderWithProviders(<SupplyReview />);
    const row = (await screen.findByText(/Mesečni paket/)).closest("li")!;
    expect(within(row).getByText(/3\.200,00 RSD/)).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Prihvati" }));
    expect(api.post).toHaveBeenCalledWith("/api/supplies/entries/e1/accept", {});
  });

  it("Osnovno: pokretljivost, cena iz ugovora i od koga je usluga", async () => {
    renderWithProviders(<PatientFacts patientId="p1" />);
    expect(await screen.findByText("Polupokretan, hoda uz hodalicu")).toBeInTheDocument();
    expect(screen.getByText(/950,00 € mesečno/)).toBeInTheDocument();
    expect(screen.getByText(/od srodnika \(ćerka Jovana\)/i)).toBeInTheDocument();
    expect(screen.getByText("Nema unosa")).toBeInTheDocument();
  });
});
