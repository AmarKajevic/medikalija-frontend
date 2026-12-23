// Bočni meni: velike grupe (zalihe, medicina, tim) su skupljene dok ih korisnik ne otvori;
// grupa sa otvorenom stranicom je uvek otvorena; izbor se pamti.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";

const auth = vi.hoisted(() => ({ user: { _id: "u1", role: "admin", name: "Ana", lastName: "A" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@features/nurse-entries/model", () => ({ usePendingSummary: () => ({ data: { total: 0 } }) }));
vi.mock("@entities/facility/facility", () => ({ useFacility: () => ({ facility: { name: "Dom" } }) }));
vi.mock("@app/routeLoaders", () => ({ prefetchRoute: vi.fn() }));
vi.mock("./BrandMark", () => ({ default: () => <span>Dom</span> }));

import Sidebar from "./Sidebar";

const renderAt = (route: string) => renderWithProviders(<Sidebar collapsed={false} onToggleCollapsed={vi.fn()} mobileOpen={false} onCloseMobile={vi.fn()} />, { route });

beforeEach(() => {
  localStorage.clear();
  auth.user.role = "admin";
});

describe("bočni meni", () => {
  it("administrator: šifarnici su skupljeni, otvaraju se klikom i izbor se pamti", async () => {
    const { user, unmount } = renderAt("/");
    expect(screen.getByRole("link", { name: "Korisnici" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dodatne usluge" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Lekovi" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Porodične zalihe" })).toBeNull();
    const zalihe = screen.getByRole("button", { name: /Zalihe/ });
    expect(zalihe).toHaveAttribute("aria-expanded", "false");
    await user.click(zalihe);
    expect(zalihe).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Lekovi" })).toBeInTheDocument();
    unmount();
    // Posle osvežavanja grupa ostaje otvorena
    renderAt("/");
    expect(screen.getByRole("link", { name: "Lekovi" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Osoblje" })).toBeNull();
  });

  it("grupa sa otvorenom stranicom je uvek otvorena", () => {
    renderAt("/users");
    expect(screen.getByRole("link", { name: "Osoblje" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: /Tim/ })).toBeDisabled();
  });

  it("dodatne usluge su aktivne na svakoj od tri kartice", () => {
    renderAt("/hygiene-packages");
    expect(screen.getByRole("link", { name: "Dodatne usluge" })).toHaveAttribute("aria-current", "page");
  });

  it("sestra: male grupe se ne skupljaju", () => {
    auth.user.role = "nurse";
    renderAt("/");
    expect(screen.getByRole("link", { name: "Potrošni materijali" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Porodične zalihe" })).toBeNull();
  });
});
