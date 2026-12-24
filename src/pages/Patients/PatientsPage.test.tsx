import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import type { User } from "@shared/types/index";

const auth = vi.hoisted(() => ({ user: null as User | null }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("@features/patients/hooks/usePatients", async (orig) => ({
  ...(await orig<typeof import("@features/patients/hooks/usePatients")>()),
  usePatients: () => ({
    isLoading: false,
    isError: false,
    data: {
      patients: [
        { _id: "1", name: "Milica", lastName: "Jovanović", dateOfBirth: "1938-04-12T00:00:00Z", admissionDate: "2026-09-25T00:00:00Z", contactPerson: "Jovan", createdAt: "2026-09-25T08:00:00Z", dossierNumber: "SR-2026/001" },
        { _id: "2", name: "Ljubica", lastName: "Živković", dateOfBirth: "1935-01-20T00:00:00Z", admissionDate: "2026-10-22T00:00:00Z", createdAt: "2026-10-22T08:00:00Z" },
        { _id: "3", name: "Stevan", lastName: "Đurić", dateOfBirth: "1939-06-11T00:00:00Z", admissionDate: "2025-10-01T00:00:00Z", dischargeDate: "2026-10-17T00:00:00Z" },
      ],
    },
  }),
}));
vi.mock("@features/patients/hooks/useDeletePatient", () => ({ useDeletePatient: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock("@features/social/ui/NewResidentDialog", () => ({ default: ({ open }: { open: boolean }) => (open ? <p>dijalog novi korisnik</p> : null) }));
vi.mock("@features/social/ui/DossierNumberDialog", () => ({ default: ({ patient }: { patient: { name: string } | null }) => (patient ? <p>broj dosijea za {patient.name}</p> : null) }));
vi.mock("@features/patients/ui/profile/DischargeDialog", () => ({ default: ({ patient }: { patient: { name: string } }) => <p>otpust {patient.name}</p> }));
const reactivate = vi.hoisted(() => vi.fn());
vi.mock("@features/patients/hooks/useReadmitPatient", () => ({ useReactivate: () => ({ reactivate }) }));
vi.mock("@features/patients/ui/PurgePatientDialog", () => ({ default: ({ patient }: { patient: { name: string } | null }) => (patient ? <p>trajno brisanje {patient.name}</p> : null) }));

import PatientsPage from "./PatientsPage";

// Ime pacijenta (prvi <p> u ćeliji; drugi red "Prijem …" je samo za mobilni prikaz)
const names = () => screen.getAllByRole("row").slice(1).map((r) => r.querySelector("td p")?.textContent);

beforeEach(() => {
  auth.user = { _id: "u", name: "Ana", lastName: "A", email: "", role: "admin" };
});

describe("PatientsPage", () => {
  it("podrazumevano prikazuje pacijente na smeštaju, poslednji dodati prvi", () => {
    auth.user = { _id: "n", name: "Sanja", lastName: "S", email: "", role: "nurse" };
    renderWithProviders(<PatientsPage />);
    expect(names()).toEqual(["Ljubica Živković", "Milica Jovanović"]);
    expect(screen.getByRole("tab", { name: /Na smeštaju/ })).toHaveTextContent("2");
    // Sestra vidi sve aktivne zajedno — bez kartice "U pripremi"
    expect(screen.queryByRole("tab", { name: /U pripremi/ })).not.toBeInTheDocument();
  });

  it("socijalni radnik i uprava: na smeštaju su oni sa brojem dosijea, bez broja su 'U pripremi'", async () => {
    const { user } = renderWithProviders(<PatientsPage />);
    expect(names()).toEqual(["Milica Jovanović"]);
    expect(screen.getByRole("tab", { name: /Na smeštaju/ })).toHaveTextContent("1");
    await user.click(screen.getByRole("tab", { name: /U pripremi/ }));
    expect(names()).toEqual(["Ljubica Živković"]);
    expect(within(screen.getAllByRole("row")[1]!).getByText(/U pripremi/)).toBeInTheDocument();
    // Broj dosijea se upisuje odmah iz liste
    await user.click(screen.getByRole("button", { name: "Upiši broj dosijea: Ljubica Živković" }));
    expect(screen.getByText("broj dosijea za Ljubica")).toBeInTheDocument();
  });

  it("tab 'Otpušteni' i pretraga bez dijakritika", async () => {
    const { user } = renderWithProviders(<PatientsPage />);
    await user.click(screen.getByRole("tab", { name: /Otpušteni/ }));
    expect(names()).toEqual(["Stevan Đurić"]);
    await user.click(screen.getByRole("tab", { name: /Svi/ }));
    await user.type(screen.getByRole("searchbox"), "zivk");
    expect(names()).toEqual(["Ljubica Živković"]);
  });

  it("uprava i socijalni radnik otvaraju dijalog za novog korisnika", async () => {
    for (const role of ["admin", "social-worker"] as const) {
      auth.user = { _id: "u", name: "Ana", lastName: "A", email: "", role };
      const { user, unmount } = renderWithProviders(<PatientsPage />);
      await user.click(screen.getByRole("button", { name: "Novi korisnik" }));
      expect(screen.getByText("dijalog novi korisnik")).toBeInTheDocument();
      unmount();
    }
  });

  it("admin trajno briše (uz potvrdu imenom); socijalni radnik takođe trajno; glavna sestra samo obično brisanje", async () => {
    const adminView = renderWithProviders(<PatientsPage />);
    await adminView.user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    await adminView.user.click(screen.getByRole("menuitem", { name: "Trajno obriši korisnika" }));
    expect(screen.getByText("trajno brisanje Milica")).toBeInTheDocument();
    adminView.unmount();

    auth.user = { _id: "m", name: "Glavna", lastName: "S", email: "", role: "main-nurse" };
    const nurseView = renderWithProviders(<PatientsPage />);
    await nurseView.user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    expect(screen.getByRole("menuitem", { name: "Obriši korisnika" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Trajno obriši korisnika" })).not.toBeInTheDocument();
    nurseView.unmount();

    auth.user = { _id: "s", name: "Vesna", lastName: "S", email: "", role: "social-worker" };
    const swView = renderWithProviders(<PatientsPage />);
    await swView.user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    expect(screen.getByRole("menuitem", { name: "Trajno obriši korisnika" })).toBeInTheDocument();
  });

  it("sestra ne vidi dodavanje ni brisanje", async () => {
    auth.user = { _id: "n", name: "Sanja", lastName: "S", email: "", role: "nurse" };
    const { user } = renderWithProviders(<PatientsPage />);
    expect(screen.queryByRole("button", { name: "Novi korisnik" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    expect(screen.queryByRole("menuitem", { name: /Obriši/ })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Otvori profil" })).toBeInTheDocument();
  });

  it("meni sa tri tačke: otpust pacijenta (samo za one na smeštaju)", async () => {
    auth.user = { _id: "u", name: "Ana", lastName: "A", email: "", role: "social-worker" };
    const { user } = renderWithProviders(<PatientsPage />);
    await user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    await user.click(screen.getByRole("menuitem", { name: "Otpusti pacijenta" }));
    expect(screen.getByText("otpust Milica")).toBeInTheDocument();
  });

  it("meni sa tri tačke: reaktivacija samo za otpuštene", async () => {
    auth.user = { _id: "u", name: "Ana", lastName: "A", email: "", role: "social-worker" };
    const { user } = renderWithProviders(<PatientsPage />);
    await user.click(screen.getByRole("button", { name: "Akcije za Milica Jovanović" }));
    expect(screen.queryByRole("menuitem", { name: "Reaktivacija" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("tab", { name: /Otpušteni/ }));
    await user.click(screen.getByRole("button", { name: "Akcije za Stevan Đurić" }));
    expect(screen.queryByRole("menuitem", { name: "Otpusti pacijenta" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "Reaktivacija" }));
    // Bez prozora: reaktivacija kreće odmah
    expect(reactivate).toHaveBeenCalledWith(expect.objectContaining({ _id: "3", name: "Stevan" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
