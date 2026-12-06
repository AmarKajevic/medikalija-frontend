// Javni pregled specifikacije (QR kod / link iz mejla): snimak dokumenta po šablonu, bez prijave.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router";
import { renderWithProviders } from "../../test/render";
import { DEFAULT_FACILITY } from "@entities/facility/facility";
import { DEFAULT_SPEC_TEMPLATE } from "@entities/spec-template/specTemplate";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));

import SharedSpecificationPage from "./SharedSpecificationPage";

const snapshot = {
  patientName: "Milica Jovanović",
  startDate: "2026-10-01T00:00:00Z",
  endDate: "2026-10-30T00:00:00Z",
  items: [{ formattedName: "Andol", amount: 2, price: 100 }],
  debtEUR: 0, debtRSD: 0, lodgingEUR: 0, lodgingRSD: 0,
  specEUR: 1, specTotalRSD: 100, totalRSD: 100, totalEUR: 1,
  nextPeriodLabel: "",
  note: "Hvala",
  facility: { ...DEFAULT_FACILITY, name: "Dom Sunce", bankAccount: "160-1" },
  template: { ...DEFAULT_SPEC_TEMPLATE, sections: DEFAULT_SPEC_TEMPLATE.sections.map((s) => (s.key === "note" ? { ...s, enabled: false } : s)) },
};

const render = () =>
  renderWithProviders(
    <Routes>
      <Route path="/s/:token" element={<SharedSpecificationPage />} />
    </Routes>,
    { route: "/s/tajni-token-1234567890" }
  );

beforeEach(() => {
  api.get.mockReset();
});

describe("SharedSpecificationPage", () => {
  it("prikazuje specifikaciju iz snimka, po šablonu (isključena napomena se ne vidi)", async () => {
    api.get.mockImplementation(async (url: string) =>
      url.startsWith("/api/public/spec/") ? { data: { snapshot, expiresAt: "2027-01-31T00:00:00Z" } } : { data: { facility: DEFAULT_FACILITY } }
    );
    render();
    expect(await screen.findByRole("heading", { name: "Milica Jovanović" })).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/public/spec/tajni-token-1234567890");
    expect(screen.getByText("Dom Sunce")).toBeInTheDocument();
    expect(screen.getByText("Andol")).toBeInTheDocument();
    expect(screen.getByText("Račun za naplatu (ukupno)")).toBeInTheDocument();
    expect(screen.getByText("Tekući račun: 160-1 · Dom Sunce")).toBeInTheDocument();
    expect(screen.queryByText("Hvala")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PDF" })).toBeInTheDocument();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex, nofollow");
  });

  it("dodatna polja i podaci o dokumentu; stari snimak bez širina i stila radi", async () => {
    const template = {
      ...DEFAULT_SPEC_TEMPLATE,
      sections: [
        { key: "header", enabled: true, title: "", width: "half", align: "left" },
        { key: "docInfo", enabled: true, title: "RAČUN", width: "half", align: "right" },
        { key: "custom-a1", kind: "text", enabled: true, title: "Za {korisnik}", text: "Uplatiti {ukupnoRSD} na {racun}", width: "full", align: "left", boxed: true },
        { key: "items", enabled: true, title: "Stavke" }, // bez širine (stari snimak)
      ],
      style: undefined,
    };
    api.get.mockImplementation(async (url: string) =>
      url.startsWith("/api/public/spec/") ? { data: { snapshot: { ...snapshot, template }, expiresAt: "2027-01-31T00:00:00Z" } } : { data: { facility: DEFAULT_FACILITY } }
    );
    render();
    expect(await screen.findByRole("heading", { name: "Za Milica Jovanović" })).toBeInTheDocument();
    expect(screen.getByText("Uplatiti 100,00 RSD na 160-1")).toBeInTheDocument();
    expect(screen.getByText("RAČUN")).toBeInTheDocument();
    expect(screen.getByText("Andol")).toBeInTheDocument();
  });

  const paid = () => ({
    ...snapshot,
    totalRSD: 121790,
    facility: { ...snapshot.facility, city: "Novi Sad", bankAccount: "845-0000000404849-87" },
    template: { ...DEFAULT_SPEC_TEMPLATE, qr: { pay: true, paymentCode: "221", purpose: "Smeštaj {korisnik}" } },
  });
  const serve = (snap: object, extra: object = {}) =>
    api.get.mockImplementation(async (url: string) =>
      url.endsWith("/payment")
        ? { data: { payment: { status: "paid", paidAt: "2026-12-06T10:00:00", method: "card", amountRSD: 121790 } } }
        : url.startsWith("/api/public/spec/")
          ? { data: { snapshot: snap, expiresAt: "2027-01-31T00:00:00Z", payment: { status: "unpaid", paidAt: null, method: null, amountRSD: null }, cardPayments: null, ...extra } }
          : { data: { facility: DEFAULT_FACILITY } }
    );

  it("Plati: uplata sa računa — NBS IPS QR i podaci; bez ispravnog računa ili kad je isključeno, dugmeta nema", async () => {
    serve(paid());
    const { user, unmount } = render();
    await user.click(await screen.findByRole("button", { name: "Plati" }));
    const pay = screen.getByRole("region", { name: "Plaćanje" });
    expect(within(pay).getByRole("img", { name: "NBS IPS QR kod za plaćanje" })).toBeInTheDocument();
    expect(within(pay).getByText("845-0000000404849-87")).toBeInTheDocument();
    expect(within(pay).getByText("Smeštaj Milica Jovanović")).toBeInTheDocument();
    expect(within(pay).getByRole("button", { name: "Kopiraj: Račun" })).toBeInTheDocument();
    expect(within(pay).getByText(/Kod čita samo aplikacija banke/)).toBeInTheDocument();
    expect(within(pay).queryByRole("button", { name: /^Plati 121/ })).not.toBeInTheDocument();
    // Na stranici za pregled nema QR koda za pregled (već je otvorena)
    expect(screen.queryByRole("img", { name: "QR kod za pregled specifikacije" })).not.toBeInTheDocument();
    unmount();

    serve({ ...paid(), facility: { ...paid().facility, bankAccount: "845-0000000404849-88" } });
    const second = render();
    await screen.findByRole("heading", { name: "Milica Jovanović" });
    expect(screen.queryByRole("button", { name: "Plati" })).not.toBeInTheDocument();
    second.unmount();

    serve({ ...paid(), template: { ...paid().template, qr: { ...paid().template.qr, pay: false } } });
    render();
    await screen.findByRole("heading", { name: "Milica Jovanović" });
    expect(screen.queryByRole("button", { name: "Plati" })).not.toBeInTheDocument();
  });

  it("Plati karticom (kad je podešen provajder) vodi na stranicu banke; plaćeno: potvrda bez dugmeta", async () => {
    serve(paid(), { cardPayments: "karticom" });
    api.post.mockResolvedValue({ data: { redirectUrl: "https://banka.test/checkout/1" } });
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign, href: "http://localhost/s/tajni-token-1234567890" });
    const { user, unmount } = render();
    await user.click(await screen.findByRole("button", { name: "Plati" }));
    await user.click(screen.getByRole("button", { name: /^Plati 121\.790,00 RSD/ }));
    expect(api.post).toHaveBeenCalledWith("/api/public/spec/tajni-token-1234567890/checkout");
    expect(assign).toHaveBeenCalledWith("https://banka.test/checkout/1");
    vi.unstubAllGlobals();
    unmount();

    serve(paid(), { payment: { status: "paid", paidAt: "2026-12-06T10:00:00", method: "card", amountRSD: 121790 } });
    render();
    expect(await screen.findByText(/Plaćeno 06\.12\.2026\. Hvala!/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Plati" })).not.toBeInTheDocument();
  });

  it("povratak sa plaćanja: čeka potvrdu banke pa prikazuje Plaćeno", async () => {
    serve(paid());
    renderWithProviders(
      <Routes>
        <Route path="/s/:token" element={<SharedSpecificationPage />} />
      </Routes>,
      { route: "/s/tajni-token-1234567890?placanje=uspeh" }
    );
    expect(await screen.findByText(/Plaćeno 06\.12\.2026\. Hvala!/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/api/public/spec/tajni-token-1234567890/payment");
  });

  it("istekao link: jasna poruka", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/public/spec/")) throw Object.assign(new Error("x"), { isAxiosError: true, response: { status: 410, data: { message: "Link je istekao. Zatražite novu specifikaciju od doma." } } });
      return { data: { facility: DEFAULT_FACILITY } };
    });
    render();
    expect(await screen.findByText("Specifikacija nije dostupna")).toBeInTheDocument();
    expect(screen.getByText("Link je istekao. Zatražite novu specifikaciju od doma.")).toBeInTheDocument();
  });
});
