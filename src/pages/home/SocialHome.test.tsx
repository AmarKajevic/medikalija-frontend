// Početna socijalnog radnika: radna lista (rokovi + podsetnici po hitnosti), novi korisnici, brzo otvaranje kartona.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import { buildSocialTasks, daysFrom, filterTasks } from "@features/social/lib/tasks";
import type { SocialNote } from "@features/social/model";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: { _id: "s", name: "Sanja", lastName: "S", role: "social-worker" } }) }));

import SocialHome from "./SocialHome";

const NOW = new Date();
const iso = (days: number) => {
  const d = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const milica = { _id: "p1", name: "Milica", lastName: "Jovanović" };
const note = (id: string, followDays: number, title: string): SocialNote => ({
  _id: id,
  patient: milica,
  author: { _id: "s", name: "S", lastName: "S", role: "social-worker" },
  category: "family",
  date: `${iso(-1)}T10:00:00.000Z`,
  title,
  text: "Tekst beleške",
  contact: "",
  followUp: { date: `${iso(followDays)}T00:00:00.000Z`, done: false, doneAt: null },
  createdAt: `${iso(-1)}T10:00:00.000Z`,
});

describe("radna lista", () => {
  it("rokovi i podsetnici zajedno, kasni prvo; filteri kasni i ova nedelja", () => {
    const tasks = buildSocialTasks(
      [{ patient: milica, kind: "assessment", due: `${iso(-3)}T00:00:00.000Z`, basis: "10 dana od prijema" }],
      [note("n1", 5, "Pozvati CSR"), note("n2", 20, "Posete")],
      { assessment: "Procena" },
      NOW
    );
    expect(tasks.map((t) => t.title)).toEqual(["Procena", "Pozvati CSR", "Posete"]);
    expect(tasks[0]!.days).toBe(-3);
    expect(filterTasks(tasks, "overdue").map((t) => t.title)).toEqual(["Procena"]);
    expect(filterTasks(tasks, "week").map((t) => t.title)).toEqual(["Procena", "Pozvati CSR"]);
    expect(daysFrom(iso(0), NOW)).toBe(0);
  });
});

describe("SocialHome", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/social/deadlines")) return { data: { deadlines: [{ patient: milica, kind: "assessment", due: `${iso(-2)}T00:00:00.000Z`, basis: "10 dana od prijema" }, { patient: milica, kind: "tracking", due: `${iso(20)}T00:00:00.000Z`, basis: "30 dana od prijema" }] } };
      if (url.startsWith("/api/social-notes")) return { data: { notes: url.includes("followUp=open") ? [note("n1", 1, "Pozvati CSR")] : [] } };
      if (url.startsWith("/api/social/overview")) return { data: { overview: [{ patientId: "p1", filled: ["datum_zahteva", "podnosilac"], flags: { podnosilac_korisnik: true }, activities: 0, documents: [] }] } };
      if (url.startsWith("/api/patient")) return { data: { patients: [{ ...milica, admissionDate: `${iso(-5)}T00:00:00.000Z`, dischargeDate: null, dossierNumber: "SR-2026/087" }, { _id: "p2", name: "Stari", lastName: "Korisnik", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null }] } };
      return { data: {} };
    });
  });

  it("prikazuje šta kasni i šta je sledeće; rok vodi na procenu u dosijeu", async () => {
    const { user } = renderWithProviders(<SocialHome greeting="Dobar dan" today="ponedeljak" />);
    const list = (await screen.findByText("Procena · Jovanović Milica")).closest("ul")!;
    expect(within(list).getByText("kasni 2 dana")).toBeInTheDocument();
    // Podsetnika iz beleški više nema (beleške su izbačene)
    expect(within(list).queryByText("Pozvati CSR · Jovanović Milica")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nova beleška" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Procena · Jovanović Milica/ })).toHaveAttribute("href", "/patients/p1?tab=social&social=documents&dosije=procena");
    // List praćenja: upis odmah sa početne (prozor sa gotovim rečenicama)
    await user.click(screen.getByRole("button", { name: "Upiši u list praćenja: Jovanović Milica" }));
    expect(await screen.findByRole("dialog", { name: "Upis u list praćenja" })).toBeInTheDocument();
  });

  it("glavni filteri: procena i list praćenja — samo korisnici kojima to predstoji", async () => {
    const { user } = renderWithProviders(<SocialHome greeting="Dobar dan" today="ponedeljak" />);
    expect(await screen.findByRole("tab", { name: "Procena (1)" })).toHaveAttribute("aria-selected", "true");
    const list = await screen.findByRole("list", { name: "Korisnici" });
    expect(within(list).getByText("Jovanović Milica")).toBeInTheDocument();
    expect(within(list).queryByText("Korisnik Stari")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "List praćenja (1)" }));
    expect(within(screen.getByRole("list", { name: "Korisnici" })).getByText("Jovanović Milica")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Korisnici" })).queryByText("Korisnik Stari")).not.toBeInTheDocument();
  });

  it("lista korisnika: svi na smeštaju, pretraga, novi prijemi; dosije i karton jednim klikom", async () => {
    const { user } = renderWithProviders(<SocialHome greeting="Dobar dan" today="ponedeljak" />);
    await user.click(await screen.findByRole("tab", { name: /Na smeštaju/ }));
    const list = await screen.findByRole("list", { name: "Korisnici" });
    expect(within(list).getByText("Jovanović Milica")).toBeInTheDocument();
    expect(within(list).getByText("Korisnik Stari")).toBeInTheDocument();
    expect(within(list).getByText("novi")).toBeInTheDocument();
    // Prvo korisnici sa brojem dosijea, pa "U pripremi" (bez broja)
    const text = list.textContent!;
    expect(text.indexOf("Jovanović Milica")).toBeLessThan(text.indexOf("U pripremi — bez broja dosijea"));
    expect(text.indexOf("U pripremi — bez broja dosijea")).toBeLessThan(text.indexOf("Korisnik Stari"));
    expect(screen.getByRole("link", { name: "Dosije (prijem): Jovanović Milica" })).toHaveAttribute("href", "/patients/p1?tab=social&social=documents&dosije=prijem");
    expect(screen.getByRole("link", { name: "Karton: Jovanović Milica" })).toHaveAttribute("href", "/patients/p1?tab=social&social=profile");

    // Broj dosijea je prvi u redu; rok koji kasni piše i šta kasni
    const row = within(list).getByText("Jovanović Milica").closest("li")!;
    expect(row.textContent!.indexOf("SR-2026/087")).toBeLessThan(row.textContent!.indexOf("Jovanović Milica"));
    expect(within(row).getByText("Kasni 2 dana: procena")).toBeInTheDocument();
    expect(within(row).getByText("List praćenja za 20 dana")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Pretraži korisnike"), "087");
    expect(within(screen.getByRole("list", { name: "Korisnici" })).queryByText("Korisnik Stari")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Pretraži korisnike"));

    await user.type(screen.getByLabelText("Pretraži korisnike"), "star");
    expect(within(screen.getByRole("list", { name: "Korisnici" })).queryByText("Jovanović Milica")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Pretraži korisnike"));
    await user.click(screen.getByRole("tab", { name: /Novi \(1\)/ }));
    expect(within(screen.getByRole("list", { name: "Korisnici" })).queryByText("Korisnik Stari")).not.toBeInTheDocument();
  });

  it("lista je poređana po broju dosijea od manjeg ka većem; bez broja na kraju", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/patient"))
        return {
          data: {
            patients: [
              { _id: "a", name: "Ana", lastName: "Deseti", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null, dossierNumber: "SR-2026/10" },
              { _id: "b", name: "Bojan", lastName: "Bezbroja", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null },
              { _id: "c", name: "Ceca", lastName: "Drugi", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null, dossierNumber: "SR-2026/2" },
              { _id: "d", name: "Dara", lastName: "Prosla", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null, dossierNumber: "SR-2025/99" },
            ],
          },
        };
      return { data: { deadlines: [], overview: [] } };
    });
    const { user } = renderWithProviders(<SocialHome greeting="Dobar dan" today="ponedeljak" />);
    expect(await screen.findByText("Nikome ne predstoji procena")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Na smeštaju/ }));
    const list = await screen.findByRole("list", { name: "Korisnici" });
    await within(list).findByText("Deseti Ana");
    const text = list.textContent!;
    const order = ["Prosla Dara", "Drugi Ceca", "Deseti Ana", "Bezbroja Bojan"].map((n) => text.indexOf(n));
    expect(order).toEqual([...order].sort((x, y) => x - y));
  });
});

describe("SocialHome — kontrolna tabla", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/social/deadlines")) return { data: { deadlines: [{ patient: milica, kind: "assessment", due: `${iso(-2)}T00:00:00.000Z`, basis: "10 dana od prijema" }, { patient: milica, kind: "tracking", due: `${iso(20)}T00:00:00.000Z`, basis: "" }, { patient: { _id: "p2", name: "Stari", lastName: "Korisnik" }, kind: "review", due: `${iso(90)}T00:00:00.000Z`, basis: "" }] } };
      if (url.startsWith("/api/social-notes")) return { data: { notes: [] } };
      if (url.startsWith("/api/social/overview")) return { data: { overview: [{ patientId: "p1", filled: ["datum_zahteva", "podnosilac"], flags: { podnosilac_korisnik: true }, activities: 0, documents: [] }] } };
      if (url.startsWith("/api/patient")) return { data: { patients: [{ ...milica, admissionDate: `${iso(-5)}T00:00:00.000Z`, dischargeDate: null }, { _id: "p2", name: "Stari", lastName: "Korisnik", admissionDate: "2020-01-01T00:00:00.000Z", dischargeDate: null }] } };
      return { data: {} };
    });
  });

  it("sledeći korak: rok koji kasni, jednim klikom u dosije", async () => {
    renderWithProviders(<SocialHome greeting="Dobar dan" today="ponedeljak" />);
    expect(screen.getByRole("heading", { name: "Dobar dan, Sanja" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Sledeći korak · kasni 2 dana.*Procena — Jovanović Milica/ })).toHaveAttribute("href", "/patients/p1?tab=social&social=documents&dosije=procena");
    // Uprošćena početna: bez usklađenosti i mesečnog izveštaja
    expect(screen.queryByText("Usklađenost sa Pravilnikom")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mesečni izveštaj" })).not.toBeInTheDocument();
  });

});
