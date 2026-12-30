// Obaveštenja (zvonce): broj nepročitanih, "Novo"/"Ranije", klik otvara korisnika, zvuk za novo.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { Route } from "react-router";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: { _id: "u1", name: "Ana", lastName: "A", role: "admin" } }) }));
const sound = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock("./sound", () => ({
  playNotificationSound: sound.play,
  unlockNotificationSound: () => {},
  isNotificationSoundOn: () => true,
  setNotificationSoundOn: () => {},
}));

import { NotificationsMenu } from "@widgets/shell/TopbarMenus";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
let list: object[];

beforeEach(() => {
  sound.play.mockReset();
  api.put.mockReset().mockResolvedValue({ data: { success: true } });
  list = [
    { _id: "n1", type: "specification", message: "Specifikacija za Milica Jovanović ističe za 3 dana", isRead: false, createdAt: hoursAgo(1), patientId: "p1" },
    { _id: "n2", type: "medicine", message: "Lek pri kraju", isRead: true, createdAt: hoursAgo(50) },
  ];
  api.get.mockImplementation(async () => ({ data: { notifications: list } }));
});

describe("Obaveštenja", () => {
  it("zvonce: broj nepročitanih, Novo i Ranije, klik označava pročitano i otvara korisnika", async () => {
    const { user } = renderWithProviders(<NotificationsMenu />, { extraRoutes: <Route path="/patients/:id" element={<p>profil korisnika</p>} /> });
    const bell = await screen.findByRole("button", { name: "Obaveštenja (1 nepročitanih)" });
    await user.click(bell);
    expect(within(screen.getByRole("region", { name: "Novo" })).getByText(/ističe za 3 dana/)).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Ranije" })).getByText("Lek pri kraju")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Nepročitana (1)" }));
    expect(screen.queryByText("Lek pri kraju")).toBeNull();

    await user.click(screen.getByRole("button", { name: /Nepročitano: Specifikacija za Milica/ }));
    expect(api.put).toHaveBeenCalledWith("/api/notifications/n1/read", {});
    expect(await screen.findByText("profil korisnika")).toBeInTheDocument();
    // Ono što je bilo pri otvaranju aplikacije ne zvoni
    expect(sound.play).not.toHaveBeenCalled();
  });

  it("novo obaveštenje (stiglo kasnije) pušta zvuk", async () => {
    const { queryClient } = renderWithProviders(<NotificationsMenu />);
    await screen.findByRole("button", { name: "Obaveštenja (1 nepročitanih)" });
    list = [{ _id: "n3", type: "specification", message: "Specifikacija za Stevan Đurić ističe danas", isRead: false, createdAt: hoursAgo(0) }, ...list];
    await queryClient.invalidateQueries({ queryKey: ["notifications"] });
    await screen.findByRole("button", { name: "Obaveštenja (2 nepročitanih)" });
    await waitFor(() => expect(sound.play).toHaveBeenCalledTimes(1));
  });
});
