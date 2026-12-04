// Šablon specifikacije: redosled delova, uključi/isključi, naslovi, boja; pregled PDF-a uživo.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import { DEFAULT_FACILITY } from "@entities/facility/facility";
import { DEFAULT_SPEC_TEMPLATE, SECTION_META } from "@entities/spec-template/specTemplate";

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const pdf = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@features/specification/lib/generateSpecificationPDF", () => ({ generateSpecificationPDF: pdf.generate }));

import SpecTemplateEditor from "./SpecTemplateEditor";

beforeEach(() => {
  api.get.mockReset();
  api.put.mockReset();
  api.delete.mockReset();
  pdf.generate.mockReset();
  pdf.generate.mockResolvedValue("blob:pregled");
  vi.stubGlobal("URL", Object.assign(URL, { revokeObjectURL: vi.fn() }));
  api.get.mockImplementation(async (url: string) =>
    url.includes("spec-template") ? { data: { template: DEFAULT_SPEC_TEMPLATE } } : { data: { facility: { ...DEFAULT_FACILITY, name: "Dom Sunce" } } }
  );
});

const page = () => screen.getByRole("list", { name: "Delovi specifikacije redom" });
const order = () => within(page()).getAllByRole("listitem").map((c) => c.textContent ?? "");
const tile = (name: string) => within(page()).getByRole("button", { name: new RegExp(name) });

describe("SpecTemplateEditor", () => {
  it("klik na deo pa strelice menjaju mesto; širina, isključivanje, naslov i boja idu u sačuvan šablon", async () => {
    api.put.mockImplementation(async (_url: string, body: object) => ({ data: { template: body } }));
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await screen.findByRole("list", { name: "Delovi specifikacije redom" });
    expect(screen.getByRole("button", { name: "Sačuvaj šablon" })).toBeDisabled();

    await user.click(tile(SECTION_META.totals.short));
    await user.click(screen.getByRole("button", { name: `Pomeri gore: ${SECTION_META.totals.label}` }));
    expect(order()[5]).toContain(SECTION_META.totals.short);
    await user.click(within(screen.getByRole("group", { name: `Širina: ${SECTION_META.totals.label}` })).getByRole("button", { name: "Polovina" }));

    await user.click(tile(SECTION_META.note.short));
    await user.click(screen.getByRole("button", { name: "Isključi" }));
    expect(order().join()).not.toContain(SECTION_META.note.short);

    await user.click(tile(SECTION_META.patient.short));
    await user.type(screen.getByRole("textbox", { name: `Naslov: ${SECTION_META.patient.label}` }), "SPECIFIKACIJA");
    await user.click(screen.getByRole("button", { name: "Plava" }));

    await user.click(screen.getByRole("button", { name: "Sačuvaj šablon" }));
    const sent = api.put.mock.calls[0]![1] as typeof DEFAULT_SPEC_TEMPLATE;
    expect(api.put.mock.calls[0]![0]).toBe("/api/settings/spec-template");
    expect(sent.sections.map((s) => s.key).slice(4, 8)).toEqual(["lodging", "physio", "totals", "items"]);
    expect(sent.sections.find((s) => s.key === "totals")!.width).toBe("half");
    expect(sent.sections.find((s) => s.key === "note")!.enabled).toBe(false);
    expect(sent.sections.find((s) => s.key === "patient")!.title).toBe("SPECIFIKACIJA");
    expect(sent.accentColor).toBe("#0072b2");
    expect(notify.success).toHaveBeenCalledWith("Šablon specifikacije je sačuvan.");
  });

  it("dodatno polje sa tekstom i poljem za zamenu, desno od zaglavlja", async () => {
    api.put.mockImplementation(async (_url: string, body: object) => ({ data: { template: body } }));
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await screen.findByRole("list", { name: "Delovi specifikacije redom" });
    await user.click(screen.getByRole("button", { name: "Tekst" }));
    await user.type(screen.getByLabelText("Tekst"), "Rok plaćanja: 8 dana, ");
    await user.click(screen.getByRole("button", { name: "{ukupnoRSD}" }));
    await user.click(screen.getByRole("button", { name: "Desno" }));
    // Na mesto odmah posle zaglavlja: gore dok ne bude drugi
    for (let i = 0; i < 20 && order()[1] !== order().find((o) => o.startsWith("Tekst")); i++) {
      const up = screen.getByRole("button", { name: /^Pomeri levo: Tekst/ });
      if ((up as HTMLButtonElement).disabled) break;
      await user.click(up);
    }
    await user.click(tile(SECTION_META.header.short));
    await user.click(within(screen.getByRole("group", { name: `Širina: ${SECTION_META.header.label}` })).getByRole("button", { name: "Polovina" }));

    await user.click(screen.getByRole("button", { name: "Sačuvaj šablon" }));
    const sent = api.put.mock.calls[0]![1] as typeof DEFAULT_SPEC_TEMPLATE;
    const custom = sent.sections[1]!;
    expect(custom.key).toMatch(/^custom-[a-z0-9]+$/);
    expect(custom).toMatchObject({ kind: "text", text: "Rok plaćanja: 8 dana, {ukupnoRSD}", align: "right", width: "half", enabled: true });
    expect(sent.sections[0]).toMatchObject({ key: "header", width: "half" });
  });

  it("elementi zaglavlja: tekst, sakrivanje i redosled idu u šablon", async () => {
    api.put.mockImplementation(async (_url: string, body: object) => ({ data: { template: body } }));
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await screen.findByRole("list", { name: "Delovi specifikacije redom" });
    await user.click(tile(SECTION_META.header.short));
    await user.click(screen.getByRole("checkbox", { name: "Prikaži: Podnaslov" }));
    await user.click(screen.getByRole("button", { name: "Element gore: Naziv ustanove" }));
    await user.click(screen.getByRole("button", { name: /^Naziv ustanove/ }));
    const text = screen.getByLabelText("Tekst");
    await user.clear(text);
    await user.type(text, "DOM ");
    await user.click(screen.getByRole("button", { name: "{ustanova}" }));
    await user.click(screen.getByRole("button", { name: "Dodaj: Red teksta" }));

    await user.click(screen.getByRole("button", { name: "Sačuvaj šablon" }));
    const sent = api.put.mock.calls[0]![1] as typeof DEFAULT_SPEC_TEMPLATE;
    const parts = sent.sections.find((s) => s.key === "header")!.parts!;
    expect(parts.map((p) => p.key).slice(0, 2)).toEqual(["name", "logo"]);
    expect(parts.find((p) => p.key === "name")!.text).toBe("DOM {ustanova}");
    expect(parts.find((p) => p.key === "subtitle")!.enabled).toBe(false);
    expect(parts[parts.length - 1]!.key).toMatch(/^line-/);
  });

  it("gotov šablon menja raspored i stil posle potvrde", async () => {
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await screen.findByRole("list", { name: "Delovi specifikacije redom" });
    await user.click(screen.getByRole("button", { name: "Šablon Moderan" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Primeni" }));
    expect(order().slice(0, 4).map((o) => o.replace(/[^A-Za-zš ]/g, "").trim())).toEqual([SECTION_META.header.short, "QR kod", SECTION_META.patient.short, SECTION_META.docInfo.short]);
    expect(screen.getByLabelText("Tabele")).toHaveValue("striped");
    expect(screen.getByRole("button", { name: "Sačuvaj šablon" })).toBeEnabled();
  });

  it("pregled PDF-a se pravi iz šablona koji se menja (sa primerom QR koda)", async () => {
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await waitFor(() => expect(pdf.generate).toHaveBeenCalled(), { timeout: 2000 });
    expect(pdf.generate).toHaveBeenLastCalledWith(expect.objectContaining({ mode: "preview", shareUrl: expect.stringContaining("/s/") }));
    expect(await screen.findByTitle("Pregled specifikacije")).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("Veličina slova"), "13");
    await waitFor(() => expect(pdf.generate).toHaveBeenLastCalledWith(expect.objectContaining({ template: expect.objectContaining({ fontSize: 13 }) })), { timeout: 2000 });
  });

  it("vraća podrazumevani šablon posle potvrde", async () => {
    api.delete.mockResolvedValue({ data: { template: DEFAULT_SPEC_TEMPLATE } });
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await user.click(await screen.findByRole("button", { name: "Vrati podrazumevano" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vrati podrazumevano" }));
    expect(api.delete).toHaveBeenCalledWith("/api/settings/spec-template");
  });
});
