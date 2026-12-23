// Kombinacije stavki: admin pravi kombinaciju (lek + materijal + usluga), uprava je jednim klikom
// dodaje u specifikaciju.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const auth = vi.hoisted(() => ({ user: { _id: "u1", role: "admin", name: "Ana", lastName: "A" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

import BundlesPage from "@pages/bundles/BundlesPage";
import AddBundleForm from "@features/specification/ui/workspace/forms/AddBundleForm";

const choices = {
  medicine: [{ _id: "m1", name: "Paracetamol 500mg", price: 10, stock: 50 }],
  article: [{ _id: "a1", name: "Gaza sterilna", price: 40, stock: 20 }],
  analysis: [],
  professional: [{ _id: "s1", name: "Previjanje", price: 500 }],
  extra: [],
};
const bundle = {
  _id: "b1",
  name: "Previjanje rane",
  note: "",
  active: true,
  items: [
    { kind: "article", ref: "a1", name: "Gaza sterilna", amount: 2 },
    { kind: "professional", ref: "s1", name: "Previjanje", amount: 1 },
  ],
};
let bundles: unknown[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  auth.user.role = "admin";
  bundles = [];
  api.get.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/bundles/choices")) return { data: { choices } };
    if (url.startsWith("/api/bundles")) return { data: { bundles } };
    return { data: {} };
  });
  api.post.mockResolvedValue({ data: { bundle: { ...bundle, _id: "b2" }, message: "Dodato." } });
});

describe("Stranica Kombinacije stavki", () => {
  it("kombinacije su jedna stranica: kartice stavki i analiza (administrator)", async () => {
    renderWithProviders(<BundlesPage />);
    expect(await screen.findByRole("heading", { name: "Kombinacije" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Kombinacije stavki" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Kombinacije analiza" })).toHaveAttribute("aria-selected", "false");
  });

  it("admin sastavlja kombinaciju od materijala i usluge i čuva je", async () => {
    const { user } = renderWithProviders(<BundlesPage />);
    expect(await screen.findByText("Još nema kombinacija")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: /Nova kombinacija|Napravi prvu kombinaciju/ })[0]);
    expect(screen.getByRole("dialog", { name: "Nova kombinacija" })).toBeInTheDocument();

    await user.type(screen.getByLabelText("Naziv"), "Previjanje rane");
    await user.selectOptions(screen.getByLabelText("Vrsta"), "article");
    await user.type(screen.getByLabelText("Stavka"), "gaza");
    await user.click(await screen.findByRole("option", { name: /Gaza sterilna/ }));
    await user.clear(screen.getByLabelText("Količina", { exact: true }));
    await user.type(screen.getByLabelText("Količina", { exact: true }), "2");
    await user.click(screen.getByRole("button", { name: "Dodaj stavku" }));

    await user.selectOptions(screen.getByLabelText("Vrsta"), "professional");
    await user.type(screen.getByLabelText("Stavka"), "previ");
    await user.click(await screen.findByRole("option", { name: /Previjanje/ }));
    await user.click(screen.getByRole("button", { name: "Dodaj stavku" }));

    const list = screen.getByRole("region", { name: "Stavke kombinacije" });
    expect(within(list).getByText("Gaza sterilna")).toBeInTheDocument();
    expect(within(list).getByText("Previjanje")).toBeInTheDocument();
    // 2 × 40 + 500
    expect(within(list).getByText(/580/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Sačuvaj kombinaciju" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const [url, body] = api.post.mock.calls[0];
    expect(url).toBe("/api/bundles");
    expect(body).toMatchObject({
      name: "Previjanje rane",
      items: [
        { kind: "article", ref: "a1", amount: 2 },
        { kind: "professional", ref: "s1", amount: 1 },
      ],
    });
  });

  it("ne čuva kombinaciju bez naziva ili bez stavki", async () => {
    const { user } = renderWithProviders(<BundlesPage />);
    await screen.findByText("Još nema kombinacija");
    await user.click(screen.getAllByRole("button", { name: /Nova kombinacija/ })[0]);
    await user.click(screen.getByRole("button", { name: "Sačuvaj kombinaciju" }));
    expect(api.post).not.toHaveBeenCalled();
    expect(notify.error).toHaveBeenCalled();
  });

  it("prikazuje postojeću kombinaciju sa cenom", async () => {
    bundles = [bundle];
    renderWithProviders(<BundlesPage />);
    expect(await screen.findByText("Previjanje rane")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Izmeni/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Obriši/ })).toBeInTheDocument();
    // 2 × 40 + 500
    expect(screen.getByText("580,00 RSD")).toBeInTheDocument();
  });

  it("pretraga po nazivu ili po stavci", async () => {
    bundles = [bundle, { ...bundle, _id: "b2", name: "Infuzija", items: [{ kind: "medicine", ref: "m1", name: "Paracetamol 500mg", amount: 1 }] }];
    const { user } = renderWithProviders(<BundlesPage />);
    await screen.findByText("Infuzija");
    await user.type(screen.getByLabelText("Pretraži kombinacije"), "paracet");
    expect(screen.getByText("Infuzija")).toBeInTheDocument();
    expect(screen.queryByText("Previjanje rane")).not.toBeInTheDocument();
    expect(screen.getByText("Pronađeno 1 od 2")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Pretraži kombinacije"));
    await user.type(screen.getByLabelText("Pretraži kombinacije"), "xyz");
    expect(screen.getByText(/Nema kombinacija za/)).toBeInTheDocument();
  });

  it("izmena otvara prozor sa postojećim stavkama", async () => {
    bundles = [bundle];
    const { user } = renderWithProviders(<BundlesPage />);
    await user.click(await screen.findByRole("button", { name: /Izmeni/ }));
    const dialog = screen.getByRole("dialog", { name: /Izmena kombinacije: Previjanje rane/ });
    expect(within(dialog).getByLabelText("Naziv")).toHaveValue("Previjanje rane");
    expect(within(dialog).getByLabelText("Količina: Gaza sterilna")).toHaveValue("2");
  });
});

describe("Dodavanje kombinacije u specifikaciju", () => {
  it("jednim klikom dodaje kombinaciju u izabranu specifikaciju", async () => {
    bundles = [bundle];
    api.post.mockResolvedValue({ data: { specification: { _id: "sp1" }, added: [], partial: false, message: "Dodato u specifikaciju: Previjanje rane." } });
    const { user } = renderWithProviders(<AddBundleForm patientId="p1" specificationId="sp1" />);
    await screen.findByText("Previjanje rane");
    await user.click(screen.getByRole("button", { name: /Dodaj u specifikaciju/ }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/bundles/b1/charge", expect.objectContaining({ patientId: "p1", specificationId: "sp1" })));
    await waitFor(() => expect(notify.success).toHaveBeenCalledWith("Dodato u specifikaciju: Previjanje rane."));
  });

  it("pretraga u specifikaciji (može biti mnogo kombinacija)", async () => {
    bundles = [bundle, { ...bundle, _id: "b2", name: "Infuzija", items: [{ kind: "medicine", ref: "m1", name: "Paracetamol 500mg", amount: 1 }] }];
    const { user } = renderWithProviders(<AddBundleForm patientId="p1" specificationId="sp1" />);
    await screen.findByText("Infuzija");
    await user.type(screen.getByLabelText("Pretraži kombinacije"), "gaza");
    expect(screen.getByText("Previjanje rane")).toBeInTheDocument();
    expect(screen.queryByText("Infuzija")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Pretraži kombinacije"));
    await user.type(screen.getByLabelText("Pretraži kombinacije"), "xyz");
    expect(screen.getByText(/Nema kombinacija za/)).toBeInTheDocument();
  });

  it("bez kombinacija: admin dobija link da napravi novu", async () => {
    renderWithProviders(<AddBundleForm patientId="p1" specificationId="sp1" />);
    expect(await screen.findByRole("link", { name: /Napravi kombinaciju/ })).toHaveAttribute("href", "/bundles");
  });
});
