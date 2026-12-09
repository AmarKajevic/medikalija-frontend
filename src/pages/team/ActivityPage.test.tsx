// Aktivnosti: šta je ko od osoblja dodao, filter po osobi i vrsti.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const auth = vi.hoisted(() => ({ user: { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

import ActivityPage from "./ActivityPage";

const sanja = { _id: "u1", name: "Sanja", lastName: "Sestra", role: "nurse" };
const fica = { _id: "u2", name: "Fica", lastName: "Fizio", role: "physiotherapist" };
const milica = { _id: "p1", name: "Milica", lastName: "Jovanović" };
const at = (h: number) => new Date(2026, 10, 9, h, 0).toISOString();

beforeEach(() => {
  api.get.mockReset();
  api.get.mockResolvedValue({
    data: {
      activity: [
        { id: "a1", kind: "physio", at: at(12), patient: milica, by: fica, title: "Grupna fizikalna terapija", detail: "", status: "logged" },
        { id: "a2", kind: "note", at: at(10), patient: milica, by: sanja, title: "Učinak rada / dijagnoza", detail: "Pritisak 130/80", status: "note" },
        { id: "a3", kind: "medicine", at: at(9), patient: milica, by: sanja, title: "Andol × 2", detail: "posle ručka", status: "pending" },
      ],
    },
  });
});

const tableRows = () => screen.getAllByRole("row").slice(1);

describe("ActivityPage", () => {
  it("prikazuje ko je šta dodao, sa statusom; ko koliko", async () => {
    renderWithProviders(<ActivityPage />);
    expect(await screen.findByText("Pritisak 130/80")).toBeInTheDocument();
    expect(tableRows()).toHaveLength(3);
    expect(screen.getByText("Zabeleženo · ne naplaćuje se")).toBeInTheDocument();
    expect(screen.getByText("Čeka odobrenje")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "Milica Jovanović" })[0]).toHaveAttribute("href", "/patients/p1");
    const people = within(screen.getByRole("group", { name: "Osoblje" })).getAllByRole("button");
    expect(people.map((b) => b.textContent)).toEqual([expect.stringMatching(/^Sanja Sestra.*2$/), expect.stringMatching(/^Fica Fizio.*1$/)]);
    // Podrazumevano poslednjih 7 dana
    const p = new URLSearchParams(String(api.get.mock.calls[0]![0]).split("?")[1]);
    expect(Date.now() - new Date(p.get("from")!).getTime()).toBeLessThanOrEqual(7 * 86_400_000);
  });

  it("filter po osobi i vrsti", async () => {
    const { user } = renderWithProviders(<ActivityPage />);
    await screen.findByText("Pritisak 130/80");
    await user.click(screen.getByRole("button", { name: /Fica Fizio/ }));
    expect(tableRows()).toHaveLength(1);
    expect(screen.getByText(/Grupna fizikalna terapija/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Fica Fizio/ }));
    await user.selectOptions(screen.getByLabelText("Vrsta unosa"), "Lek");
    expect(tableRows()).toHaveLength(1);
    expect(screen.getByText(/Andol × 2/)).toBeInTheDocument();
  });

  it("sestra vidi rad doktora: lekarski izveštaj sa vrstom pregleda i linkom", async () => {
    auth.user = { _id: "n1", name: "Sanja", lastName: "Sestra", role: "nurse" };
    api.get.mockResolvedValue({
      data: {
        activity: [
          { id: "r1", kind: "medical", at: at(11), patient: milica, by: { _id: "d1", name: "Petar", lastName: "Doktor", role: "doctor" }, title: "Redovna vizita, Nalog za laboratoriju", detail: "I10 Hipertenzija", status: "note" },
        ],
      },
    });
    renderWithProviders(<ActivityPage />);
    expect(await screen.findByRole("heading", { name: "Rad doktora" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Redovna vizita, Nalog za laboratoriju" })).toHaveAttribute("href", "/reports/r1");
    expect(screen.getByText("I10 Hipertenzija")).toBeInTheDocument();
    auth.user = { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" };
  });

  it("prikazuje i ostale radnje osoblja (novi korisnik, zalihe), sa filterom po vrsti", async () => {
    api.get.mockResolvedValue({
      data: {
        activity: [
          { id: "l1", kind: "patients", at: at(13), patient: milica, by: { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" }, title: "Novi korisnik", detail: "", status: "log" },
          { id: "l2", kind: "inventory", at: at(12), patient: null, by: { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" }, title: "Lek dodat na stanje", detail: "Brufen", status: "log" },
          { id: "l3", kind: "nesto-novo", at: at(11), patient: null, by: { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" }, title: "Izmena (POST /x)", detail: "", status: "log" },
        ],
      },
    });
    const { user } = renderWithProviders(<ActivityPage />);
    expect(await screen.findByText(/Novi korisnik/)).toBeInTheDocument();
    expect(screen.getByText("Brufen")).toBeInTheDocument();
    expect(screen.getByText(/Izmena \(POST/)).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Vrsta unosa"), "Zalihe");
    expect(tableRows()).toHaveLength(1);
    expect(screen.getByText(/Lek dodat na stanje/)).toBeInTheDocument();
  });

  it("cenovnik analiza se vidi kao Analize (ne Šabloni i cene); filter Analize obuhvata i analize za korisnike", async () => {
    const ana = { _id: "a1", name: "Ana", lastName: "Admin", role: "admin" };
    api.get.mockResolvedValue({
      data: {
        activity: [
          { id: "c1", kind: "catalog", area: "Analize", at: at(13), patient: null, by: ana, title: "Nova analiza u cenovniku", detail: "CRP", status: "log" },
          { id: "c2", kind: "analysis", at: at(12), patient: milica, by: ana, title: "Krvna slika", detail: "Leukociti, Eritrociti", status: "direct" },
          { id: "c3", kind: "catalog", area: "Smeštaj", at: at(11), patient: null, by: ana, title: "Nova cena smeštaja", detail: "30 dana", status: "log" },
        ],
      },
    });
    const { user } = renderWithProviders(<ActivityPage />);
    expect(await screen.findByText(/Nova analiza u cenovniku/)).toBeInTheDocument();
    expect(screen.queryByText("Šabloni i cene")).toBeNull();
    const options = Array.from((screen.getByLabelText("Vrsta unosa") as HTMLSelectElement).options).map((o) => o.textContent);
    expect(options).toEqual(["Sve vrste", "Analize", "Smeštaj"]);
    await user.selectOptions(screen.getByLabelText("Vrsta unosa"), "Analize");
    expect(tableRows()).toHaveLength(2);
  });
});
