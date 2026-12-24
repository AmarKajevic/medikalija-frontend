// Dokumenta za prijem (bočni panel pri unosu novog korisnika): svaki obrazac se otvara kao pregled
// popunjen onim što je do sada uneto — i pre čuvanja korisnika.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));

const fill = vi.hoisted(() => ({ fetchFormTemplate: vi.fn(), fillForm: vi.fn() }));
vi.mock("@features/social/forms/fillForm", async (orig) => ({ ...(await orig<typeof import("@features/social/forms/fillForm")>()), ...fill }));
vi.mock("./DocxPreview", () => ({
  default: ({ open, title, description, fileName }: { open: boolean; title: string; description: string; fileName: string }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        <p>{fileName}</p>
      </div>
    ) : null,
}));

import AdmissionChecklist from "./AdmissionChecklist";
import { EMPTY_PROFILE } from "@features/social/dossier";

const basics = { name: "Mira", lastName: "Ilić", dateOfBirth: "1940-02-01", address: "" };

const serverData = { fields: { ime_prezime: "Mira Ilić", bracni_status: "udovica" }, flags: {}, lists: {} };

beforeEach(() => {
  api.post.mockResolvedValue({ data: serverData });
  fill.fetchFormTemplate.mockResolvedValue(new ArrayBuffer(8));
  fill.fillForm.mockResolvedValue(new Blob(["docx"]));
});

describe("Dokumenta za prijem: pregled pre čuvanja", () => {
  it("svaki obrazac ima pregled; popunjava se trenutnim podacima iz unosa", async () => {
    const { user } = renderWithProviders(<AdmissionChecklist basics={basics} admissionDate="2026-12-01" profile={structuredClone(EMPTY_PROFILE)} onGo={vi.fn()} />);
    const buttons = screen.getAllByRole("button", { name: /^Pregled obrasca:/ });
    expect(buttons.length).toBeGreaterThan(3);
    await user.click(screen.getByRole("button", { name: /Pregled obrasca: .*Opšti podaci o korisniku/ }));
    const dialog = await screen.findByRole("dialog", { name: /Opšti podaci o korisniku — Mira Ilić/ });
    expect(dialog).toHaveTextContent(/Još nije uneto/);
    // Tekst obrasca sastavlja server iz unosa (ništa se ne čuva), isto kao posle čuvanja
    expect(api.post).toHaveBeenCalledWith("/api/social/merge-preview", expect.objectContaining({ patient: expect.objectContaining({ name: "Mira", lastName: "Ilić", admissionDate: "2026-12-01" }) }));
    const [form, , data] = fill.fillForm.mock.calls[0]!;
    expect(form.title).toMatch(/Opšti podaci/);
    expect(data).toEqual(serverData);
  });

  it("dokument koji se piše posle čuvanja (procena) se takođe otvara, uz objašnjenje", async () => {
    const { user } = renderWithProviders(<AdmissionChecklist basics={basics} admissionDate="2026-12-01" profile={structuredClone(EMPTY_PROFILE)} onGo={vi.fn()} />);
    // Klik na sam naziv (ne samo na oko) otvara pregled
    const [title, eye] = screen.getAllByRole("button", { name: /Prijemna procena/ });
    expect(eye).toHaveAccessibleName("Pregled obrasca: 2. Prijemna procena");
    await user.click(title!);
    await waitFor(() => expect(screen.getByRole("dialog")).toHaveTextContent(/piše se u Dosijeu posle čuvanja/));
  });
});
