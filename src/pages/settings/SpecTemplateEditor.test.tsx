// Šablon specifikacije: gotovi izgledi, prevlačenje delova na samoj specifikaciji, klik na tekst,
// sakrivanje/vraćanje, poništavanje, QR za plaćanje, tastatura, početni izgled i PDF.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import { DEFAULT_FACILITY } from "@entities/facility/facility";
import { DEFAULT_SPEC_TEMPLATE, layoutRows, type SpecTemplate } from "@entities/spec-template/specTemplate";

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const pdf = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@features/specification/lib/generateSpecificationPDF", () => ({ generateSpecificationPDF: pdf.generate }));

import SpecTemplateEditor from "./SpecTemplateEditor";

// Cela specifikacija + 6 umanjenih prikaza: sporije od običnog formulara kad testovi rade paralelno
vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  vi.clearAllMocks();
  pdf.generate.mockResolvedValue("blob:pregled");
  vi.stubGlobal("URL", Object.assign(URL, { revokeObjectURL: vi.fn() }));
  window.scrollBy = vi.fn(); // jsdom: automatsko skrolovanje pri prevlačenju
  api.get.mockImplementation(async (url: string) =>
    url.includes("spec-template") ? { data: { template: DEFAULT_SPEC_TEMPLATE } } : { data: { facility: { ...DEFAULT_FACILITY, name: "Dom Sunce", taxId: "101234567" } } }
  );
  api.put.mockImplementation(async (_url: string, body: object) => ({ data: { template: body } }));
});

const block = (name: string) => screen.getByRole("region", { name: new RegExp(`^${name}\\.`) });
const saved = async (user: ReturnType<typeof renderWithProviders>["user"]) => {
  await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
  await waitFor(() => expect(api.put).toHaveBeenCalled());
  return api.put.mock.calls[0]![1] as SpecTemplate;
};
const rows = (t: SpecTemplate) => layoutRows(t.sections.filter((s) => s.enabled)).map((r) => r.map((s) => `${s.key}:${s.width}`).join(" "));
const load = async () => {
  const r = renderWithProviders(<SpecTemplateEditor />);
  await screen.findByRole("region", { name: "Specifikacija za uređivanje" });
  return r;
};

/** Prevlačenje mišem: pritisak na deo, pomeranje do ivice cilja, puštanje */
function dragTo(from: HTMLElement, to: HTMLElement, side: "left" | "right" | "top" | "bottom") {
  const rect = { left: 0, top: 0, right: 300, bottom: 100, width: 300, height: 100, x: 0, y: 0, toJSON: () => ({}) };
  vi.spyOn(to, "getBoundingClientRect").mockReturnValue(rect as DOMRect);
  const point = { left: [5, 50], right: [295, 50], top: [150, 5], bottom: [150, 95] }[side];
  document.elementsFromPoint = vi.fn(() => [to]);
  // jsdom nema PointerEvent: isti događaji kao MouseEvent sa koordinatama
  const fire = (target: EventTarget, type: string, x: number, y: number) =>
    act(() => {
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: x, clientY: y }));
    });
  fire(from, "pointerdown", 500, 500);
  fire(window, "pointermove", point[0]!, point[1]!);
  fire(window, "pointermove", point[0]!, point[1]!);
  fire(window, "pointerup", point[0]!, point[1]!);
}

describe("SpecTemplateEditor", () => {
  it("gotov izgled menja raspored, boju i stil posle potvrde", async () => {
    const { user } = await load();
    expect(screen.getByRole("button", { name: "Sačuvaj" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Izgled Moderni" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Izaberi" }));
    const sent = await saved(user);
    expect(sent.accentColor).toBe("#1d4ed8");
    expect(sent.style).toMatchObject({ header: "band", total: "callout" });
    expect(rows(sent).slice(0, 2)).toEqual(["header:twoThirds qr:third", "patient:half docInfo:half"]);
  });

  it("prevlačenje dela desno od drugog: dele red pola-pola", async () => {
    const { user } = await load();
    dragTo(block("QR kod za plaćanje"), block("Korisnik"), "right");
    const sent = await saved(user);
    expect(rows(sent).slice(0, 2)).toEqual(["header:full", "patient:half qr:half"]);
  });

  it("prevlačenje reda u zaglavlju iznad drugog reda", async () => {
    const { user } = await load();
    const header = block("Zaglavlje ustanove");
    dragTo(within(header).getByRole("button", { name: /^PIB/ }), within(header).getByRole("button", { name: "Dom Sunce" }), "top");
    const sent = await saved(user);
    const keys = sent.sections.find((s) => s.key === "header")!.parts!.map((p) => p.key);
    expect(keys.indexOf("pib")).toBeLessThan(keys.indexOf("name"));
  });

  it("klik na tekst otvara izmenu; podatak se ubacuje dugmetom; sakriven deo se vraća iz liste", async () => {
    const { user } = await load();
    await user.click(within(block("Zaglavlje ustanove")).getByRole("button", { name: "Dom Sunce" }));
    const dialog = screen.getByRole("dialog");
    const text = within(dialog).getByRole("textbox", { name: "Tekst" });
    await user.clear(text);
    await user.type(text, "Dom za stare ");
    await user.click(within(dialog).getByRole("button", { name: "Mesto" }));
    await user.click(within(dialog).getByRole("button", { name: "Krupno" }));
    await user.click(within(dialog).getByRole("button", { name: "Gotovo" }));

    // Napomena: izbor, Sakrij, pa vraćanje iz liste sakrivenih
    await user.click(block("Napomena"));
    await user.click(within(screen.getByRole("toolbar", { name: "Alatke: Napomena" })).getByRole("button", { name: /Sakrij/ }));
    expect(screen.queryByRole("region", { name: /^Napomena\./ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Napomena/ }));
    expect(block("Napomena")).toBeInTheDocument();

    const sent = await saved(user);
    const name = sent.sections.find((s) => s.key === "header")!.parts!.find((p) => p.key === "name")!;
    expect(name).toMatchObject({ text: "Dom za stare {mesto}", size: "large" });
    expect(sent.sections.find((s) => s.key === "note")!.enabled).toBe(true);
  });

  it("Poništi vraća poslednju izmenu", async () => {
    const { user } = await load();
    await user.click(screen.getByRole("button", { name: "Bordo" }));
    expect(screen.getByRole("button", { name: "Sačuvaj" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Poništi" }));
    expect(screen.getByRole("button", { name: "Sačuvaj" })).toBeDisabled();
    expect(screen.getByText("Sve je sačuvano")).toBeInTheDocument();
  });

  it("dugme Plati: upozorenje bez tekućeg računa; isključivanje, svrha i šifra idu u šablon", async () => {
    const { user } = await load();
    expect(screen.getByText(/upišite tekući račun ustanove/)).toBeInTheDocument();
    expect(screen.getByText(`${window.location.origin}/s/…`)).toBeInTheDocument();
    const code = screen.getByLabelText("Šifra plaćanja");
    await user.clear(code);
    await user.type(code, "2a89");
    await user.click(screen.getByRole("switch", { name: /Dugme „Plati”/ }));
    expect(screen.queryByLabelText("Šifra plaćanja")).not.toBeInTheDocument();
    const sent = await saved(user);
    expect(sent.qr).toMatchObject({ pay: false, paymentCode: "289" });
  });

  it("tastatura: Alt + strelica dole premešta izabrani deo", async () => {
    const { user } = await load();
    const qr = block("QR kod za plaćanje");
    qr.focus();
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    const sent = await saved(user);
    expect(rows(sent).slice(0, 3)).toEqual(["header:full", "patient:full", "qr:full"]);
  });

  it("Pogledaj PDF pravi PDF iz šablona koji se uređuje; Početni izgled posle potvrde", async () => {
    api.delete.mockResolvedValue({ data: { template: DEFAULT_SPEC_TEMPLATE } });
    const { user } = await load();
    await user.click(screen.getByRole("button", { name: "Pogledaj PDF" }));
    await waitFor(() => expect(pdf.generate).toHaveBeenCalledWith(expect.objectContaining({ mode: "preview", template: expect.objectContaining({ accentColor: DEFAULT_SPEC_TEMPLATE.accentColor }) })));
    expect(await screen.findByTitle("Pregled specifikacije")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Početni izgled" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Vrati početni" }));
    expect(api.delete).toHaveBeenCalledWith("/api/settings/spec-template");
  });
});
