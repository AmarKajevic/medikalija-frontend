// Izveštaj fizioterapeuta: fizioterapeut piše i čuva nacrt; sestra vidi potpisan samo za čitanje.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import type { PhysioReport } from "./model";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const auth = vi.hoisted(() => ({ user: { _id: "f1", name: "Fica", lastName: "Fizio", role: "physiotherapist" } }));
vi.mock("@app/providers/AuthContext", () => ({ useAuth: () => ({ user: auth.user }) }));

import PhysioReportPage from "@pages/physio/PhysioReportPage";

const patient = { _id: "p1", name: "Milica", lastName: "Jovanović" };
const report = (over: Partial<PhysioReport> = {}): PhysioReport => ({
  _id: "r1",
  patient,
  author: { _id: "f1", name: "Fica", lastName: "Fizio", role: "physiotherapist" },
  type: "initial",
  visitDate: "2026-11-20T09:00:00.000Z",
  diagnosis: "St. post fracturam colli femoris",
  anamnesis: "",
  findings: "Hod uz hodalicu.",
  mobility: "aid",
  pain: 6,
  goals: "",
  therapy: "Kineziterapija 5x nedeljno",
  progress: "",
  recommendation: "",
  therapistName: "Fica Fizio",
  status: "draft",
  signedAt: null,
  createdAt: "2026-11-20T09:10:00.000Z",
  updatedAt: "2026-11-20T09:10:00.000Z",
  ...over,
});
const routes = { path: "/physio/reports/:reportId" };

beforeEach(() => {
  Object.values(api).forEach((f) => f.mockReset());
  auth.user = { _id: "f1", name: "Fica", lastName: "Fizio", role: "physiotherapist" };
});

describe("izveštaj fizioterapeuta", () => {
  it("fizioterapeut piše izveštaj (polja redom kao na štampi) i čuva nacrt", async () => {
    api.get.mockResolvedValue({ data: { patients: [patient] } });
    api.post.mockResolvedValue({ data: { report: report() } });
    const { user } = renderWithProviders(<PhysioReportPage />, { route: "/physio/reports/new?patient=p1", ...routes });
    expect(await screen.findByText("Nov izveštaj fizioterapeuta")).toBeInTheDocument();
    const labels = ["1. Dijagnoza / razlog terapije", "2. Anamneza", "3. Funkcionalni status", "4. Ciljevi terapije", "5. Sprovedena terapija", "6. Tok i rezultat", "7. Preporuka"];
    for (const l of labels) expect(screen.getByLabelText(l)).toBeInTheDocument();
    expect(screen.getByLabelText("Fizioterapeut")).toHaveValue("Fica Fizio");

    await user.type(screen.getByLabelText("3. Funkcionalni status"), "Hod uz hodalicu.");
    await user.selectOptions(screen.getByLabelText("Pokretljivost"), "aid");
    await user.type(screen.getByLabelText("Bol (0–10)"), "6");
    await user.click(screen.getByRole("button", { name: "Sačuvaj nacrt" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/physio-reports", expect.objectContaining({ patientId: "p1", findings: "Hod uz hodalicu.", mobility: "aid", pain: "6" })));
  });

  it("sestra vidi potpisan izveštaj samo za čitanje", async () => {
    auth.user = { _id: "n1", name: "Sanja", lastName: "Sestra", role: "nurse" };
    api.get.mockImplementation(async (url: string) => (url.startsWith("/api/physio-reports/r1") ? { data: { report: report({ status: "signed", signedAt: "2026-11-20T10:00:00.000Z" }) } } : { data: { patients: [patient] } }));
    renderWithProviders(<PhysioReportPage />, { route: "/physio/reports/r1", ...routes });
    expect(await screen.findByText(/Izveštaj je zaključan/)).toBeInTheDocument();
    expect(screen.getByText("Kineziterapija 5x nedeljno")).toBeInTheDocument();
    expect(screen.getByText("Uz pomagalo (štap, hodalica)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Potpiši" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pregled i štampa" })).toBeInTheDocument();
  });
});
