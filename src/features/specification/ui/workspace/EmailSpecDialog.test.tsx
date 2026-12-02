// Slanje specifikacije mejlom: adrese iz kartona + ručni unos, PDF i link pripremljeni pri slanju.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../../../test/render";

const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@shared/lib/notify", () => ({ notify }));
const share = vi.hoisted(() => ({ email: vi.fn(), revoke: vi.fn(), recipients: { recipients: [] as Array<{ email: string; name: string; role: string }>, mailEnabled: true } }));
vi.mock("@features/specification/lib/share", () => ({
  useRecipients: () => ({ data: share.recipients, isLoading: false }),
  emailSpecification: share.email,
  revokeShareLinks: share.revoke,
}));

import EmailSpecDialog from "./EmailSpecDialog";

const prepare = vi.fn();

beforeEach(() => {
  notify.success.mockReset();
  notify.error.mockReset();
  share.email.mockReset();
  share.email.mockResolvedValue({ sent: 2, failed: [], message: "Specifikacija je poslata na 2 adrese." });
  share.recipients = {
    recipients: [
      { email: "ana@example.com", name: "Ana", role: "Obveznik ugovora (ćerka)" },
      { email: "marko@example.com", name: "Marko", role: "sin" },
    ],
    mailEnabled: true,
  };
  prepare.mockReset();
  prepare.mockResolvedValue({ pdf: "JVBERi0=", fileName: "specifikacija.pdf", shareId: "sh1" });
});

const open = () => renderWithProviders(<EmailSpecDialog open onClose={vi.fn()} specId="s1" patientName="Petar Petrović" prepare={prepare} />);

describe("EmailSpecDialog", () => {
  it("obveznik je izabran unapred; dodaje se i ručno uneta adresa; šalje PDF i link", async () => {
    const { user } = open();
    expect(screen.getByRole("checkbox", { name: /Ana/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /Marko/ })).not.toBeChecked();

    await user.type(screen.getByLabelText("Druge adrese"), "Sestra@Primer.rs{Enter}");
    expect(screen.getByText("Sestra@Primer.rs")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Poruka (nije obavezno)"), "Pozdrav");
    await user.click(screen.getByRole("button", { name: "Pošalji (2)" }));

    expect(prepare).toHaveBeenCalled();
    expect(share.email).toHaveBeenCalledWith("s1", { to: ["ana@example.com", "sestra@primer.rs"], message: "Pozdrav", pdf: "JVBERi0=", fileName: "specifikacija.pdf", shareId: "sh1" });
    expect(notify.success).toHaveBeenCalledWith("Specifikacija je poslata na 2 adrese.");
  });

  it("neispravna adresa se ne dodaje; bez adresa nema slanja", async () => {
    share.recipients = { recipients: [], mailEnabled: true };
    const { user } = open();
    expect(screen.getByText(/U kartonu korisnika nema e-mail adresa/)).toBeInTheDocument();
    await user.type(screen.getByLabelText("Druge adrese"), "nije-adresa{Enter}");
    expect(notify.error).toHaveBeenCalledWith("Adresa „nije-adresa” nije ispravna.");
    await user.clear(screen.getByLabelText("Druge adrese"));
    await user.click(screen.getByRole("button", { name: "Pošalji" }));
    expect(notify.error).toHaveBeenCalledWith("Izaberite ili unesite bar jednu adresu.");
    expect(prepare).not.toHaveBeenCalled();
  });

  it("bez podešenog mejla na serveru dugme je onemogućeno uz objašnjenje", () => {
    share.recipients = { ...share.recipients, mailEnabled: false };
    open();
    expect(screen.getByText(/Slanje mejlova nije podešeno/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pošalji" })).toBeDisabled();
  });
});
