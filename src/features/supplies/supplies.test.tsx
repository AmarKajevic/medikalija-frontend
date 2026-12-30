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
const print = vi.hoisted(() => ({ printHygienePackage: vi.fn() }));
vi.mock("@features/supplies/hygienePackage", async (orig) => ({ ...(await orig<typeof import("./hygienePackage")>()), ...print }));

import SuppliesPage from "@pages/supplies/SuppliesPage";
import SupplyReview from "./ui/SupplyReview";
import PatientFacts from "./ui/PatientFacts";
import AddServiceDialog from "./ui/AddServiceDialog";
import { LaundryPricesSection } from "@pages/catalog/sections/SupplyPricesSection";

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
          hygiene: [{ _id: "h", kind: "hygiene", name: "Mesečni paket", amount: 1, unitPriceRSD: 3200, provider: "home", providerName: "", date: "2026-12-06T00:00:00Z", status: "accepted" }],
          physio: [{ _id: "f", kind: "physio", name: "2 puta nedeljno", amount: 1, unitPriceRSD: 0, provider: "home", providerName: "", date: "2026-12-01T00:00:00Z", status: "logged", note: "posle pada" }],
          physioDone: [{ _id: "n1", name: "Grupna fizikalna terapija (vanredna)", extra: true, status: "accepted", chargedPrice: 1500, performedAt: "2026-12-10T09:00:00Z" }],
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
    // Jedna stranica "Dodatne usluge", kartica za perionicu je izabrana
    expect(await screen.findByRole("heading", { name: "Dodatne usluge" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Usluge perionice veša" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Higijenski paket" })).toHaveAttribute("aria-selected", "false");
    await user.click(screen.getByLabelText("Korisnik"));
    await user.click(await screen.findByRole("option", { name: /Jovanović Milica/ }));
    await waitFor(() => expect(screen.getByLabelText("Paket")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Paket"), "o1");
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

  it("dva izbora: od doma i od porodice/drugo (polje Ko tačno); paketi i cene nisu ovde", async () => {
    const { user } = renderWithProviders(<SuppliesPage kind="laundry" />);
    await user.click(await screen.findByText("Od porodice, srodnika, staratelja ili drugo"));
    expect(screen.queryByText("Od srodnika")).toBeNull();
    expect(screen.getByLabelText("Ko tačno")).toBeInTheDocument();
    // Cene se vode u "Šabloni i cene"
    expect(screen.queryByLabelText("Nova opcija")).toBeNull();
    expect(screen.queryByLabelText("Cena (RSD)")).toBeNull();
  });

  it("Šabloni i cene → Perionica veša: nova opcija sa cenom", async () => {
    auth.user.role = "admin";
    const { user } = renderWithProviders(<LaundryPricesSection />);
    expect(await screen.findByRole("heading", { name: "Usluge perionice veša" })).toBeInTheDocument();
    expect(await screen.findByText("Pranje i peglanje")).toBeInTheDocument();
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
    auth.user.role = "admin";
    renderWithProviders(<PatientFacts patientId="p1" />);
    expect(await screen.findByText("Polupokretan, hoda uz hodalicu")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Dodaj" })).toBeNull();
    expect(screen.getByText(/950,00 € mesečno/)).toBeInTheDocument();
    expect(screen.getByText(/od srodnika \(ćerka Jovana\)/i)).toBeInTheDocument();
    // Cena: od doma iznos, od porodice "ne naplaćuje se"
    expect(screen.getByText(/od doma · 3\.200,00 RSD/i)).toBeInTheDocument();
    expect(screen.getByText(/ne naplaćuje se/)).toBeInTheDocument();
    // Fizikalna: dodeljene dodatne i poslednje urađene (vanredna sa stanjem i cenom)
    expect(screen.getByText("Fizikalna terapija")).toBeInTheDocument();
    expect(screen.getByText("Dodatne (dodeljeno)")).toBeInTheDocument();
    expect(await screen.findByText("Grupna fizikalna terapija")).toBeInTheDocument();
    expect(screen.getByText(/vanredna · 10\.12\.2026/)).toBeInTheDocument();
    expect(screen.getByText(/u specifikaciji/)).toBeInTheDocument();
    expect(screen.getByText(/1\.500,00 RSD/)).toBeInTheDocument();
  });

  it("socijalni radnik: kartice su samo obaveštajne, bez pokretljivosti i bez dugmadi Dodaj", async () => {
    renderWithProviders(<PatientFacts patientId="p1" />);
    expect(await screen.findByText(/od srodnika \(ćerka Jovana\)/i)).toBeInTheDocument();
    expect(screen.queryByText("Pokretljivost i samostalnost")).toBeNull();
    expect(screen.queryByText("Polupokretan, hoda uz hodalicu")).toBeNull();
    expect(screen.queryByRole("button", { name: "Dodaj" })).toBeNull();
    // Cena smeštaja i obaveštenje o fizikalnoj: dodeljeno (koliko nedeljno, od kada, napomena) i urađeno
    expect(screen.getByText(/950,00 € mesečno/)).toBeInTheDocument();
    expect(screen.getByText("2 puta nedeljno")).toBeInTheDocument();
    expect(screen.getByText(/od 01\.12\.2026/)).toBeInTheDocument();
    expect(screen.getByText("posle pada")).toBeInTheDocument();
    expect(screen.getByText("Poslednje urađeno")).toBeInTheDocument();
    expect(screen.getByText(/vanredna · 10\.12\.2026/)).toBeInTheDocument();
  });
});

describe("dodatne fizikalne terapije i mesečne usluge", () => {
  it("fizikalna: samo evidencija — bez cene, bez od koga je i bez naplate", async () => {
    const { user } = renderWithProviders(<SuppliesPage kind="physio" />);
    expect(await screen.findByRole("tab", { name: "Dodatne fizikalne terapije" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText(/ne ide u specifikaciju/)).toBeInTheDocument();
    expect(screen.queryByText("Od doma")).toBeNull();
    expect(screen.queryByLabelText(/Naplaćuje se svakog meseca/)).toBeNull();
    expect(screen.queryByLabelText("Cena (RSD)")).toBeNull();
    expect(screen.queryByText(/Mesečne usluge u toku/)).toBeNull();
    await user.click(screen.getByLabelText("Korisnik"));
    await user.click(await screen.findByRole("option", { name: /Jovanović Milica/ }));
    await waitFor(() => expect(screen.getByLabelText("Opcija")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Opcija"), "o1");
    expect(screen.queryByText(/Naplata:/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "physio", recurring: false })));
  });

  it("perionica: uprava vidi mesečne usluge u toku i obustavlja ih sa izabranim datumom", async () => {
    auth.user.role = "admin";
    const running = { ...pendingEntry, _id: "r1", kind: "laundry", name: "Pranje", status: "accepted", recurring: true, endDate: null, date: "2026-09-01T00:00:00Z" };
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/supplies/options")) return { data: { options: [option] } };
      if (url.startsWith("/api/supplies/entries")) return { data: { entries: url.includes("running=1") ? [running] : [] } };
      return { data: { patients: [] } };
    });
    api.post.mockResolvedValue({ data: { message: "Usluga je obustavljena.", entry: {} } });
    const { user } = renderWithProviders(<SuppliesPage kind="laundry" />);
    expect(await screen.findByText(/Mesečne usluge u toku \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/svakog meseca od 01\.09\.2026/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Obustavi" }));
    const dialog = await screen.findByRole("dialog", { name: /Obustaviti uslugu/ });
    await user.click(within(dialog).getByRole("button", { name: "Obustavi" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/supplies/entries/r1/stop", { endDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
  });

  it("uprava obustavlja mesečnu uslugu sa kartona korisnika, sa izabranim datumom", async () => {
    auth.user.role = "admin";
    const running = { _id: "r1", kind: "laundry", name: "Pranje", amount: 1, unitPriceRSD: 2500, provider: "home", providerName: "", date: "2026-09-01T00:00:00Z", status: "accepted", recurring: true, endDate: null };
    api.get.mockImplementation(async () => ({ data: { care: { mobility: "", selfCare: "", communication: "" }, contract: null, laundry: [running], hygiene: [], physio: [], canManage: true } }));
    api.post.mockResolvedValue({ data: { message: "Usluga je obustavljena.", entry: {} } });
    const { user } = renderWithProviders(<PatientFacts patientId="p1" />);
    expect(await screen.findByText(/svakog meseca od 01\.09\.2026/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Obustavi" }));
    const dialog = await screen.findByRole("dialog", { name: /Obustaviti uslugu/ });
    expect(within(dialog).getByLabelText(/Kada je korisnik prestao/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Obustavi" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/supplies/entries/r1/stop", { endDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }));
    expect(notify.success).toHaveBeenCalledWith("Usluga je obustavljena.");
  });
});

describe("dodavanje usluge postojećem korisniku", () => {
  it("perionica: paket i datum početka korišćenja", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/supplies/options")) return { data: { options: [option] } };
      return { data: { care: { mobility: "", selfCare: "", communication: "" }, contract: null, laundry: [], hygiene: [], physio: [], canManage: true } };
    });
    const { user } = renderWithProviders(<AddServiceDialog target={{ kind: "laundry", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Usluge perionice veša: Milica Jovanović" });
    await waitFor(() => expect(within(dialog).getByLabelText("Paket")).toBeEnabled());
    expect(within(dialog).getByLabelText("Paket")).toHaveValue("");
    await user.selectOptions(within(dialog).getByLabelText("Paket"), "o1");
    await user.click(within(dialog).getByText("Od doma"));
    expect(within(dialog).getByLabelText("Datum početka korišćenja")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "laundry", patientId: "p1", optionId: "o1", provider: "home", recurring: true, date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
    );
  });

  it("perionica: ako je usluga već dodavana, paket je unapred izabran", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/supplies/options")) return { data: { options: [option] } };
      return {
        data: {
          care: { mobility: "", selfCare: "", communication: "" },
          contract: null,
          laundry: [{ _id: "x", kind: "laundry", option: "o1", name: "Pranje i peglanje", amount: 1, provider: "relative", providerName: "ćerka Jovana", date: "2026-12-04T00:00:00Z", status: "logged" }],
          hygiene: [],
          physio: [],
          canManage: true,
        },
      };
    });
    renderWithProviders(<AddServiceDialog target={{ kind: "laundry", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Usluge perionice veša: Milica Jovanović" });
    await waitFor(() => expect(within(dialog).getByLabelText("Paket")).toHaveValue("o1"));
  });

  it("fizikalna: puta nedeljno", async () => {
    const { user } = renderWithProviders(<AddServiceDialog target={{ kind: "physio", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Dodatne fizikalne terapije: Milica Jovanović" });
    await user.type(within(dialog).getByLabelText("Koliko puta nedeljno"), "3");
    await user.click(within(dialog).getByRole("button", { name: "Sačuvaj" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "physio", optionId: "", timesPerWeek: 3 })));
  });
});

describe("cena od doma, štampa higijenskog paketa, izmena dodatne fizikalne", () => {
  it("kad se izabere paket, uz „Od doma” piše cena (perionica i higijena)", async () => {
    const { user } = renderWithProviders(<AddServiceDialog target={{ kind: "laundry", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: /Milica Jovanović/ });
    await waitFor(() => expect(within(dialog).getByLabelText("Paket")).toBeEnabled());
    expect(within(dialog).queryByText(/^Cena:/)).toBeNull();
    await user.selectOptions(within(dialog).getByLabelText("Paket"), "o1");
    expect(within(dialog).getByText(/Cena: 2\.500,00 RSD/)).toBeInTheDocument();
    await user.click(within(dialog).getByText("Od doma"));
    expect(within(dialog).getByText(/Cena: 2\.500,00 RSD mesečno/)).toBeInTheDocument();
  });

  it("stranica usluge: cena uz „Od doma” čim se izabere paket", async () => {
    const { user } = renderWithProviders(<SuppliesPage kind="laundry" />);
    await waitFor(() => expect(screen.getByLabelText("Paket")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Paket"), "o1");
    expect(screen.getByText(/^Cena: 2\.500,00 RSD/)).toBeInTheDocument();
  });

  it("higijenski paket: dugme za štampu sadržaja paketa, sa imenom korisnika", async () => {
    const { user } = renderWithProviders(<AddServiceDialog target={{ kind: "hygiene", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    await user.click(await screen.findByRole("button", { name: "Štampaj sadržaj paketa" }));
    expect(print.printHygienePackage).toHaveBeenCalledWith("Milica Jovanović");
  });

  it("profil korisnika: pri dodavanju fizikalne vide se trenutne terapije i menjaju se odmah", async () => {
    api.get.mockImplementation(async () => ({
      data: { care: { mobility: "", selfCare: "", communication: "" }, contract: null, laundry: [], hygiene: [], physio: [{ _id: "f1", kind: "physio", option: null, name: "2 puta nedeljno", amount: 1, unitPriceRSD: 0, provider: "home", providerName: "", date: "2026-12-05T00:00:00Z", note: "Posle operacije", status: "logged" }], canManage: true },
    }));
    api.put.mockResolvedValue({ data: { message: "Izmena je sačuvana." } });
    const { user } = renderWithProviders(<AddServiceDialog target={{ kind: "physio", patientId: "p1", patientName: "Milica Jovanović" }} onClose={() => {}} />);
    const current = await screen.findByRole("region", { name: "Trenutne terapije" });
    expect(within(current).getByText("2 puta nedeljno")).toBeInTheDocument();
    await user.click(within(current).getByRole("button", { name: "Izmeni terapiju: 2 puta nedeljno" }));
    const edit = await screen.findByRole("dialog", { name: "Izmena terapije: Milica Jovanović" });
    expect(within(edit).getByLabelText("Napomena")).toHaveValue("Posle operacije");
    await user.clear(within(edit).getByLabelText("Koliko puta nedeljno"));
    await user.type(within(edit).getByLabelText("Koliko puta nedeljno"), "4");
    await user.click(within(edit).getByRole("button", { name: "Sačuvaj izmene" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/api/supplies/entries/f1", { optionId: "", timesPerWeek: 4, date: "2026-12-05", note: "Posle operacije" }));
    expect(api.post).not.toHaveBeenCalled();
    expect(within(current).getByRole("button", { name: "Obriši terapiju: 2 puta nedeljno" })).toBeInTheDocument();
  });

  it("dodatna fizikalna: svako menja i briše terapiju", async () => {
    const physioEntry = { ...pendingEntry, _id: "f1", kind: "physio", name: "2 puta nedeljno", option: null, unitPriceRSD: 0, status: "logged", createdBy: { _id: "other", name: "Ana", lastName: "A", role: "admin" } };
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/supplies/options")) return { data: { options: [] } };
      if (url.startsWith("/api/supplies/entries")) return { data: { entries: [physioEntry] } };
      return { data: { patients: [] } };
    });
    api.put.mockResolvedValue({ data: { message: "Izmena je sačuvana." } });
    const { user } = renderWithProviders(<SuppliesPage kind="physio" />);
    await user.click(await screen.findByRole("button", { name: "Izmeni terapiju" }));
    const dialog = await screen.findByRole("dialog", { name: /Izmena terapije: Milica Jovanović/ });
    const weekly = within(dialog).getByLabelText("Koliko puta nedeljno");
    expect(weekly).toHaveValue("2");
    await user.clear(weekly);
    await user.type(weekly, "3");
    await user.click(within(dialog).getByRole("button", { name: "Sačuvaj izmene" }));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith("/api/supplies/entries/f1", expect.objectContaining({ optionId: "", timesPerWeek: 3, date: "2026-12-05" })));
    // Tuđi unos (uneo admin) socijalni radnik može da obriše — samo evidencija
    expect(screen.getByRole("button", { name: "Obriši terapiju" })).toBeInTheDocument();
  });
});
