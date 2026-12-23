// "Dodaj za korisnika" na profilu: dugmad po ulozi, svako otvara unos za ovog korisnika (bez biranja iz liste).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../../../test/render";

const facts = vi.hoisted(() => ({ canManage: true }));
vi.mock("@features/supplies/model", async (orig) => ({
  ...(await orig<typeof import("@features/supplies/model")>()),
  usePatientFacts: () => ({ data: { canManage: facts.canManage } }),
}));
vi.mock("@features/inventory/ui/FamilyStockPanel", () => ({
  AddFamilyStockForm: ({ patientId, onAdded }: { patientId: string; onAdded: () => void }) => (
    <button type="button" onClick={onAdded}>
      unos zaliha za {patientId}
    </button>
  ),
}));
vi.mock("@features/supplies/ui/AddServiceDialog", () => ({
  default: ({ target }: { target: { kind: string; patientId: string } | null }) => (target ? <p>usluga {target.kind} za {target.patientId}</p> : null),
}));
vi.mock("@features/calendar/ui/EventDialog", () => ({ default: ({ draft }: { draft: { patientId: string } }) => <p>termin za {draft.patientId}</p> }));
vi.mock("@features/physio/ui/PhysioEntryForm", () => ({ default: ({ patientId }: { patientId: string }) => <p>fizikalna za {patientId}</p> }));
vi.mock("@features/social/ui/SocialNoteDialog", () => ({ default: ({ open, patientId }: { open: boolean; patientId: string }) => (open ? <p>beleška za {patientId}</p> : null) }));

import PatientQuickActions from "./PatientQuickActions";

// Dugmad i link redom kako stoje u traci
const names = () => [...screen.getByRole("region", { name: "Dodaj za korisnika" }).querySelectorAll("button, a")].map((b) => b.textContent);

beforeEach(() => {
  facts.canManage = true;
});

describe("Dodaj za korisnika", () => {
  it("administrator: sve na jednom mestu", async () => {
    const { user } = renderWithProviders(<PatientQuickActions patientId="p1" patientName="Milica Jovanović" role="admin" />);
    expect(names()).toEqual(["Porodične zalihe", "Perionica veša", "Higijenski paket", "Dodatna fizikalna", "Fizikalna terapija", "Lekarski izveštaj", "Socijalna beleška", "Termin"]);
    expect(screen.getByRole("link", { name: "Lekarski izveštaj" })).toHaveAttribute("href", "/reports/new?patient=p1");

    await user.click(screen.getByRole("button", { name: "Porodične zalihe" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Šta je porodica donela za: Milica Jovanović/)).toBeInTheDocument();
    // Posle unosa prozor se zatvara
    await user.click(within(dialog).getByRole("button", { name: "unos zaliha za p1" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Higijenski paket" }));
    expect(screen.getByText("usluga hygiene za p1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Termin" }));
    expect(screen.getByText("termin za p1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Socijalna beleška" }));
    expect(screen.getByText("beleška za p1")).toBeInTheDocument();
  });

  it("sestra: porodične zalihe i termin; bez usluga, izveštaja i beleški", () => {
    facts.canManage = false;
    renderWithProviders(<PatientQuickActions patientId="p1" patientName="Milica Jovanović" role="nurse" />);
    expect(names()).toEqual(["Porodične zalihe", "Termin"]);
  });

  it("socijalni radnik: usluge, beleška i termin", () => {
    renderWithProviders(<PatientQuickActions patientId="p1" patientName="Milica Jovanović" role="social-worker" />);
    expect(names()).toEqual(["Perionica veša", "Higijenski paket", "Dodatna fizikalna", "Socijalna beleška", "Termin"]);
  });
});
