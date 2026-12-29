// Bočni pregled dosijea uz karton: klik na obrazac otvara Word popunjen podacima korisnika.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const fill = vi.hoisted(() => ({ fetchFormTemplate: vi.fn(), fillForm: vi.fn() }));
vi.mock("@features/social/forms/fillForm", async (orig) => ({ ...(await orig<typeof import("@features/social/forms/fillForm")>()), ...fill }));
vi.mock("./DocxPreview", () => ({
  default: ({ open, title, fileName }: { open: boolean; title: string; fileName: string }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{fileName}</p>
      </div>
    ) : null,
}));

import DossierSummary from "./DossierSummary";

const mergeData = { fields: { ime_prezime: "Milica Jovanović" }, flags: {}, lists: {} };

beforeEach(() => {
  api.get.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/social/profile/")) return { data: { patient: { _id: "p1", name: "Milica", lastName: "Jovanović", admissionDate: "2026-09-01T00:00:00.000Z" }, profile: null } };
    if (url.startsWith("/api/social/documents")) return { data: { documents: [] } };
    if (url.startsWith("/api/social/deadlines")) return { data: { deadlines: [] } };
    return { data: mergeData };
  });
  fill.fetchFormTemplate.mockResolvedValue(new ArrayBuffer(8));
  fill.fillForm.mockResolvedValue(new Blob(["docx"]));
});

describe("Pregled dosijea uz karton", () => {
  it("svaki obrazac vodi na Word popunjen podacima korisnika", async () => {
    const { user } = renderWithProviders(<DossierSummary patientId="p1" active={false} onOpen={vi.fn()} />);
    await user.click(await screen.findByRole("button", { name: "Pregled obrasca: 2. Prijemna procena" }));
    expect(await screen.findByRole("dialog", { name: /Prijemna procena — Milica Jovanović/ })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/social/merge-data/p1", { params: { template: "Prijemna procena" } });
    expect(fill.fillForm.mock.calls[0]![0].title).toBe("Prijemna procena");
    expect(screen.getAllByRole("button", { name: /^Pregled obrasca:/ }).length).toBeGreaterThan(5);
  });
});
