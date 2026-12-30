// Početna uprave: prioritetni korisnici (specifikacija ističe), aktivnosti osoblja i prečice.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const auth = vi.hoisted(() => ({ role: "admin" }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: { _id: "u1", name: "Ana", lastName: "A", role: auth.role } }) }));
const dock = vi.hoisted(() => ({ openSpecification: vi.fn() }));
vi.mock("@features/specification/ui/dock/useSpecificationDock", () => ({ useSpecificationDock: () => dock }));

import ManagerHome from "./ManagerHome";

const stats = {
  scope: "facility",
  patients: { active: 42, discharged: 3, admittedLast30Days: 2 },
  staffByRole: [{ role: "nurse", count: 5 }],
  lowStockMedicines: [],
  upcomingEvents: [],
  unreadNotifications: 1,
  expiryWarningDays: 5,
  expiringSpecifications: [
    { patientId: "p1", name: "Stevan", lastName: "Đurić", dossierNumber: "7", specificationId: "s1", startDate: "2026-11-30T00:00:00Z", endDate: "2026-12-29T00:00:00Z", daysLeft: 0, totalPrice: 5400, itemsCount: 3 },
    { patientId: "p2", name: "Milica", lastName: "Jovanović", dossierNumber: "12", specificationId: null, startDate: "2026-12-04T00:00:00Z", endDate: "2027-01-02T00:00:00Z", daysLeft: 3, totalPrice: 0, itemsCount: 0 },
  ],
  staffActivity: [
    {
      id: "a1",
      kind: "physio",
      at: new Date().toISOString(),
      patient: { _id: "p2", name: "Milica", lastName: "Jovanović" },
      by: { _id: "f1", name: "Marko", lastName: "Fizić", role: "physiotherapist" },
      title: "Grupna fizikalna terapija",
      detail: "posle pada",
      status: "pending",
    },
  ],
};

beforeEach(() => {
  auth.role = "admin";
  dock.openSpecification.mockReset();
  api.get.mockImplementation(async (url: string) => {
    if (url === "/api/dashboard/stats") return { data: { stats } };
    if (url === "/api/nurse-entries/pending-summary") return { data: { total: 4, byPatient: [{ patientId: "p1", count: 2, oldest: "2026-12-28" }] } };
    return { data: {} };
  });
});

describe("Početna uprave", () => {
  it("prioritetni korisnici: najhitniji prvi, rok, unosi na čekanju i otvaranje specifikacije", async () => {
    const { user } = renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    const list = await screen.findByRole("list", { name: "Prioritetni korisnici" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Stevan Đurić");
    expect(rows[0]).toHaveTextContent("Ističe danas");
    expect(rows[0]).toHaveTextContent("2 čeka odobrenje");
    expect(rows[0]).toHaveTextContent("Dosije 7");
    expect(rows[1]).toHaveTextContent("Još 3 dana");
    expect(rows[1]).toHaveTextContent("Još ništa nije dodato");
    await user.click(within(rows[1]!).getByRole("button", { name: /Otvori specifikaciju: Milica Jovanović/ }));
    expect(dock.openSpecification).toHaveBeenCalledWith({ patientId: "p2", patientName: "Milica Jovanović" });
  });

  it("prioritetni: svi korisnici su u listi (bez skrivanja), sa ukupnim brojem", async () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...stats.expiringSpecifications[1]!, patientId: `x${i}`, name: `Korisnik${i}`, daysLeft: Math.min(i, 5) }));
    api.get.mockImplementation(async (url: string) =>
      url === "/api/dashboard/stats" ? { data: { stats: { ...stats, expiringSpecifications: many } } } : { data: { total: 0, byPatient: [] } }
    );
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    const list = await screen.findByRole("list", { name: "Prioritetni korisnici" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(9);
    expect(screen.getByText(/Ukupno 9 korisnika/)).toBeInTheDocument();
  });

  it("gore: niske zalihe lekova, odobrenje, korisnici i termini", async () => {
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    expect(await screen.findByRole("link", { name: /Niske zalihe lekova/ })).toHaveAttribute("href", "/medicines");
    expect(screen.getByRole("link", { name: /^Termini/ })).toHaveAttribute("href", "/calendar");
    expect(screen.queryByText("Specifikacije za obračun")).toBeNull();
    expect(screen.queryByText("Lekovi pri kraju")).toBeNull();
  });

  it("nedavne aktivnosti: isti podaci kao stranica aktivnosti (ko, korisnik, status) i link na sve", async () => {
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    const list = await screen.findByRole("list", { name: "Nedavne aktivnosti" });
    expect(list).toHaveTextContent("Grupna fizikalna terapija");
    expect(list).toHaveTextContent("Marko Fizić");
    expect(within(list).getByText("Čeka odobrenje")).toBeInTheDocument();
    expect(within(list).getByRole("link", { name: "Milica Jovanović" })).toHaveAttribute("href", "/patients/p2");
    expect(screen.getByRole("link", { name: /Sve aktivnosti/ })).toHaveAttribute("href", "/activity");
  });

  it("prečice sa objašnjenjem, samo stranice koje uloga sme da otvori", async () => {
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    const approvals = await screen.findByRole("link", { name: /Za odobrenje.*Unosi sestara i fizioterapeuta koji čekaju/ });
    expect(approvals).toHaveAttribute("href", "/approvals");
    expect(screen.getByRole("link", { name: /Podešavanja/ })).toBeInTheDocument();
  });

  it("glavna sestra nema prečicu za podešavanja", async () => {
    auth.role = "main-nurse";
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    await screen.findByRole("list", { name: "Prioritetni korisnici" });
    expect(screen.queryByRole("link", { name: /Podešavanja/ })).toBeNull();
  });

  it("bez rokova: poruka da je sve u roku", async () => {
    api.get.mockImplementation(async (url: string) =>
      url === "/api/dashboard/stats" ? { data: { stats: { ...stats, expiringSpecifications: [] } } } : { data: { total: 0, byPatient: [] } }
    );
    renderWithProviders(<ManagerHome greeting="Dobar dan" today="sreda" />);
    expect(await screen.findByText("Sve specifikacije su u roku")).toBeInTheDocument();
  });
});
