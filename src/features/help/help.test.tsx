// Pomoćnik "Pomoć": dugme u gornjoj traci, predlozi po ulozi, pitanje i odgovor; bez imena pacijenta.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const auth = vi.hoisted(() => ({ user: { _id: "u1", role: "nurse", name: "Ana", lastName: "A" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

import HelpAssistant from "./HelpAssistant";
import { pageTitleFor } from "./model";

let enabled = true;
beforeEach(() => {
  vi.clearAllMocks();
  enabled = true;
  api.get.mockImplementation(async () => ({ data: { enabled } }));
  api.post.mockResolvedValue({ data: { answer: "1. Otvorite **Korisnici**.\n2. Kliknite \"Nega\"." } });
});

describe("Pomoć", () => {
  it("nije podešen: nema dugmeta", async () => {
    enabled = false;
    renderWithProviders(<HelpAssistant />);
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/help/status"));
    expect(screen.queryByRole("button", { name: "Pomoć" })).toBeNull();
  });

  it("predlog pitanja za sestru → odgovor; šalje se naziv stranice, ne id pacijenta", async () => {
    const { user } = renderWithProviders(<HelpAssistant />, { route: "/patients/66ab12cd34ef56ab12cd34ef?tab=care" });
    await user.click(await screen.findByRole("button", { name: "Pomoć" }));
    await user.click(screen.getByRole("button", { name: "Kako da upišem urađenu negu?" }));

    expect(await screen.findByText("Korisnici")).toBeTruthy();
    // Bez WebGL-a (jsdom) 3D sestra se zamenjuje sličicom, bez greške
    expect(document.querySelector("aside .help-mascot-fallback")).toBeTruthy();
    expect(screen.getByText(/Kliknite "Nega"/)).toBeTruthy();
    const [url, body] = api.post.mock.calls[0]!;
    expect(url).toBe("/api/help/ask");
    expect(body).toMatchObject({ question: "Kako da upišem urađenu negu?", history: [], page: { title: "Profil korisnika", tab: "care" } });

    // Sledeće pitanje nosi prethodni razgovor; Enter šalje
    await user.type(screen.getByLabelText("Vaše pitanje"), "A lek?{Enter}");
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(api.post.mock.calls[1]![1].history).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: /Novi razgovor/ }));
    expect(screen.getByRole("button", { name: "Kako da upišem urađenu negu?" })).toBeTruthy();
  });

  it("ocena odgovora: 👎 šalje pitanje i odgovor, posle ocene nema dugmadi", async () => {
    const { user } = renderWithProviders(<HelpAssistant />, { route: "/family-stock" });
    await user.click(await screen.findByRole("button", { name: "Pomoć" }));
    await user.type(screen.getByLabelText("Vaše pitanje"), "Kako da dodam?{Enter}");
    await user.click(await screen.findByRole("button", { name: /Nije tačno/ }));

    expect(api.post).toHaveBeenLastCalledWith("/api/help/feedback", {
      question: "Kako da dodam?",
      answer: expect.stringContaining("Korisnici"),
      rating: "down",
      page: { path: "/family-stock" },
    });
    expect(screen.getByText(/Uprava će videti/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Pomoglo je/ })).toBeNull();
  });

  it("greška se prikazuje kao poruka u razgovoru", async () => {
    api.post.mockRejectedValue({ response: { data: { message: "Pomoćnik je trenutno zauzet." } } });
    const { user } = renderWithProviders(<HelpAssistant />);
    await user.click(await screen.findByRole("button", { name: "Pomoć" }));
    await user.type(screen.getByLabelText("Vaše pitanje"), "Kako?");
    await user.click(screen.getByRole("button", { name: /Pošalji/ }));
    expect(await screen.findByText("Pomoćnik je trenutno zauzet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Nije tačno/ })).toBeNull();
  });

  it("naziv stranice iz menija", () => {
    expect(pageTitleFor("/")).toBe("Početna");
    expect(pageTitleFor("/medicines/123")).toBe("Lekovi");
    expect(pageTitleFor("/templates/care")).toBe("Šabloni i cene");
    expect(pageTitleFor("/patients/abc/specifications")).toBe("Istorija specifikacija korisnika");
  });
});
