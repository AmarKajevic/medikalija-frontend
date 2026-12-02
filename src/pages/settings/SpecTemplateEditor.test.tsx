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

const order = () => within(screen.getByRole("list", { name: "Delovi specifikacije redom" })).getAllByRole("checkbox").map((c) => c.closest("label")!.textContent);

describe("SpecTemplateEditor", () => {
  it("strelice menjaju redosled; isključen deo i naslov idu u sačuvan šablon", async () => {
    api.put.mockImplementation(async (_url: string, body: object) => ({ data: { template: body } }));
    const { user } = renderWithProviders(<SpecTemplateEditor />);
    await screen.findByRole("list", { name: "Delovi specifikacije redom" });
    expect(screen.getByRole("button", { name: "Sačuvaj šablon" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: `Pomeri gore: ${SECTION_META.totals.label}` }));
    expect(order()[4]).toContain(SECTION_META.totals.label);
    await user.click(screen.getByRole("checkbox", { name: new RegExp(SECTION_META.note.label) }));
    const title = screen.getByRole("textbox", { name: `Naslov: ${SECTION_META.patient.label}` });
    await user.type(title, "SPECIFIKACIJA");
    await user.click(screen.getByRole("button", { name: "Plava" }));

    await user.click(screen.getByRole("button", { name: "Sačuvaj šablon" }));
    const sent = api.put.mock.calls[0]![1] as typeof DEFAULT_SPEC_TEMPLATE;
    expect(api.put.mock.calls[0]![0]).toBe("/api/settings/spec-template");
    expect(sent.sections.map((s) => s.key).slice(3, 6)).toEqual(["physio", "totals", "items"]);
    expect(sent.sections.find((s) => s.key === "note")!.enabled).toBe(false);
    expect(sent.sections.find((s) => s.key === "patient")!.title).toBe("SPECIFIKACIJA");
    expect(sent.accentColor).toBe("#0072b2");
    expect(notify.success).toHaveBeenCalledWith("Šablon specifikacije je sačuvan.");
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
