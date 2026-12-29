// Socijalni dosije: JMBG, podaci korisnika (delimično čuvanje, jedan izvor), novi korisnik,
// procene i individualni plan, rokovi, Word šabloni.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import PizZip from "pizzip";
import { renderWithProviders } from "../../test/render";

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@shared/api/api", () => ({ api }));
// Dijalozi kartona imaju mnogo polja; pod punim opterećenjem testova traju duže od podrazumevanih 5 s
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@shared/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock("react-router", async (orig) => ({ ...(await orig<typeof import("react-router")>()), useNavigate: () => navigate }));

import { changedFields, DOC_TYPES, deadlineState, fillFromContact, EMPTY_PROFILE, formatAmountText, DossierPatient, isValidJmbg, jmbgInfo, SCALE_GROUPS, SocialDocument, SocialProfile } from "./dossier";
import SocialProfileDialog from "./ui/SocialProfileDialog";
import NewResidentDialog from "./ui/NewResidentDialog";
import AddPatientDialog from "@features/patients/ui/AddPatientDialog";
import SocialNoteDialog from "./ui/SocialNoteDialog";
import DossierNumberDialog from "./ui/DossierNumberDialog";
import { carryOver, previousDocument } from "./lib/carryOver";
import SocialDocumentDialog from "./ui/SocialDocumentDialog";
import SocialFormsPanel from "./ui/SocialFormsPanel";
import SocialDeadlinesList from "./ui/SocialDeadlinesList";
import { checkTemplate, fillTemplate } from "./lib/wordTemplate";
import { notify } from "@shared/lib/notify";
import { FIELD_TARGETS, tabFor } from "./forms/fieldTargets";
import { SOCIAL_FORMS } from "./forms/catalog";

/** Ispravan JMBG od prvih 12 cifara */
function jmbgFrom(first12: string) {
  const d = [...first12].map(Number);
  const sum = [7, 6, 5, 4, 3, 2].reduce((s, k, i) => s + k * (d[i]! + d[i + 6]!), 0);
  const m = 11 - (sum % 11);
  return first12 + String(m > 9 ? 0 : m);
}
// Žensko, rođena 15.03.1938.
const MILICA_JMBG = jmbgFrom("150393871550");
const isoIn = (days: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate() + days)).toISOString();
};

const patient: DossierPatient = { _id: "p1", name: "Milica", lastName: "Jovanović", dateOfBirth: null, address: "", admissionDate: "2026-09-01T00:00:00.000Z" };

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  api.get.mockImplementation(async (url: string) => (url === "/api/social/staff" ? { data: { staff: [] } } : { data: {} }));
  vi.mocked(notify.error).mockReset();
  navigate.mockReset();
  localStorage.clear();
});

describe("pomoćne funkcije", () => {
  it("JMBG: kontrolna cifra, datum rođenja i pol", () => {
    expect(isValidJmbg(MILICA_JMBG)).toBe(true);
    expect(isValidJmbg(MILICA_JMBG.slice(0, 12) + String((Number(MILICA_JMBG[12]) + 1) % 10))).toBe(false);
    expect(jmbgInfo(MILICA_JMBG)).toEqual({ birthDate: "1938-03-15", sex: "Ž" });
    expect(jmbgInfo("12345")).toBeNull();
  });

  it("iznos primanja: tačka na hiljade dok se kuca", () => {
    expect(formatAmountText("112000")).toBe("112.000");
    expect(formatAmountText("38500 dinara")).toBe("38.500 dinara");
    expect(formatAmountText("38.5000")).toBe("385.000");
    expect(formatAmountText("1250000,50")).toBe("1.250.000,50");
    expect(formatAmountText("950")).toBe("950");
    expect(formatAmountText("")).toBe("");
  });

  it("samo promenjena polja; stanje roka", () => {
    expect(changedFields({ a: 1, b: [1], c: "x" }, { a: 1, b: [1, 2], c: "y" })).toEqual({ b: [1, 2], c: "y" });
    expect(deadlineState(isoIn(-3))).toEqual({ label: "kasni 3 dana", tone: "error" });
    expect(deadlineState(isoIn(5)).tone).toBe("warning");
    expect(deadlineState(isoIn(60)).tone).toBe("light");
  });
});

describe("podaci korisnika", () => {
  it("JMBG sam popunjava datum rođenja i pol; šalje se samo promenjeno, uz zaštitu od tuđih izmena", async () => {
    api.patch.mockResolvedValue({ data: { patient, profile: {} } });
    const profile = { _id: "sp", updatedAt: "2026-11-10T10:00:00.000Z", parentName: "Milan", contacts: [], guardian: {}, trustedPerson: {}, assignedStaff: null } as unknown as SocialProfile;
    const { user } = renderWithProviders(<SocialProfileDialog open onClose={vi.fn()} patient={patient} profile={profile} />);

    await user.type(screen.getByLabelText(/JMBG/), MILICA_JMBG);
    expect(screen.getByLabelText("4. Datum i mesto rođenja:")).toHaveValue("15.03.1938");
    expect(screen.getByLabelText("Pol:")).toHaveValue("Ž");
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));

    expect(api.patch).toHaveBeenCalledWith("/api/social/profile/p1", {
      patient: { dateOfBirth: "1938-03-15" },
      profile: { jmbg: MILICA_JMBG, sex: "Ž" },
      expectedUpdatedAt: "2026-11-10T10:00:00.000Z",
    });
  });

  it("datum rođenja koji se ne slaže sa JMBG-om se ne šalje; nesačuvane izmene traže potvrdu pre zatvaranja", async () => {
    const onClose = vi.fn();
    const { user } = renderWithProviders(<SocialProfileDialog open onClose={onClose} patient={{ ...patient, dateOfBirth: "1940-01-01T00:00:00.000Z" }} profile={null} />);
    await user.type(screen.getByLabelText(/JMBG/), MILICA_JMBG);
    // Ispravan JMBG zamenjuje datum rođenja; ručna promena posle toga se ne slaže
    expect(screen.getByLabelText("4. Datum i mesto rođenja:")).toHaveValue("15.03.1938");
    await user.clear(screen.getByLabelText("4. Datum i mesto rođenja:"));
    await user.type(screen.getByLabelText("4. Datum i mesto rođenja:"), "01.01.1940");
    await user.tab();
    expect(screen.getByText("Ne slaže se sa JMBG-om.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    expect(api.patch).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /Uzmi iz JMBG-a/ }));
    expect(screen.getByLabelText("4. Datum i mesto rođenja:")).toHaveValue("15.03.1938");

    await user.click(screen.getByRole("button", { name: "Otkaži" }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole("dialog", { name: "Odbaciti nesačuvane izmene?" })).getByRole("button", { name: "Odbaci izmene" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("karton po odeljcima", () => {
  it("izmena jednog odeljka prikazuje samo njegova polja, bez kartica", () => {
    renderWithProviders(<SocialProfileDialog open onClose={vi.fn()} patient={patient} profile={null} section={{ title: "Poreklo i porodično stanje", groups: ["origin"] }} />);
    expect(screen.getByRole("dialog", { name: "Izmena: Poreklo i porodično stanje" })).toBeInTheDocument();
    expect(screen.getByText("Poreklo i porodično stanje", { selector: "legend" })).toBeInTheDocument();
    // Pravni status je deo porodičnog stanja: njegova polja su tu, bez posebnog naslova
    expect(screen.getByLabelText("Poslovna sposobnost")).toBeInTheDocument();
    expect(screen.getByLabelText("Osoba od poverenja")).toBeInTheDocument();
    expect(screen.queryByText("Pravni status", { selector: "legend" })).not.toBeInTheDocument();
    // Redosled: otac (desno prazno), pa majka i devojačko prezime majke u istom redu
    const labels = [...document.querySelectorAll("label")].map((l) => l.textContent?.trim());
    const at = (t: string) => labels.indexOf(t);
    expect(at("Prezime i ime oca")).toBeLessThan(at("Prezime i ime majke"));
    expect(at("Devojačko prezime majke")).toBe(at("Prezime i ime majke") + 1);
    expect(screen.queryByText("Osnovni podaci", { selector: "legend" })).not.toBeInTheDocument();
    expect(screen.queryByText("Porodica i kontakti", { selector: "legend" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Detaljni podaci" })).not.toBeInTheDocument();
  });

  it("karton: bez izmene po odeljcima; šta nedostaje je narandžasto i vodi pravo na polje", async () => {
    api.get.mockResolvedValue({ data: { patient, profile: null } });
    const { default: SocialProfileCard } = await import("./ui/SocialProfileCard");
    const { user } = renderWithProviders(<SocialProfileCard patientId="p1" canWrite />);
    const box = within(await screen.findByRole("region", { name: "Nedostaje u kartonu" }));
    expect(screen.queryByRole("button", { name: "Izmeni: Lični podaci" })).not.toBeInTheDocument();
    // Pregled podataka po odeljcima više se ne prikazuje u kartonu
    expect(screen.queryByText("Lični podaci")).not.toBeInTheDocument();
    expect(screen.queryByText("Poreklo i porodično stanje")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Izmeni: Porodica i kontakti" })).not.toBeInTheDocument();
    for (const label of ["datum rođenja", "adresa", "JMBG", "LBO", "osnov smeštaja", "poslovna sposobnost", "kontakt porodice", "zaduženi zaposleni"]) {
      expect(box.getByRole("button", { name: `Izmeni: ${label}` })).toBeInTheDocument();
    }
    // Prazan karton: prikazuje se sve što traže obrasci, ne samo osnovni podaci (bez ponavljanja)
    const labels = box.getAllByRole("button").map((b) => b.textContent);
    expect(labels.length).toBeGreaterThan(15);
    expect(new Set(labels).size).toBe(labels.length);
    for (const label of ["ko podnosi zahtev", "ime oca", "bračni status", "socijalni status", "osnov osiguranja", "pokretljivost (II.1)"]) {
      expect(box.getByRole("button", { name: `Izmeni: ${label}` })).toBeInTheDocument();
    }

    await user.click(box.getByRole("button", { name: "Izmeni: JMBG" }));
    expect(screen.getByRole("tab", { name: "Socijalno-anamnestički podaci" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(screen.getByLabelText("JMBG:")).toHaveFocus(), { timeout: 4000 });
    await user.click(screen.getByRole("button", { name: "Otkaži" }));

    // Podatak koji je samo u "Prijem i ugovor" otvara tu karticu
    await user.click(box.getByRole("button", { name: "Izmeni: zaduženi zaposleni" }));
    expect(screen.getByRole("tab", { name: "Prijem i ugovor" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(screen.getByLabelText("Zaduženi zaposleni iz delokruga svog rada")).toHaveFocus(), { timeout: 4000 });
    await user.click(screen.getByRole("button", { name: "Otkaži" }));

    await user.click(box.getByRole("button", { name: "Izmeni: kontakt porodice" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Dodaj lice" })).toHaveFocus(), { timeout: 4000 });
  });
});

describe("dosije", () => {
  it("dva dugmeta: prijem korisnika i stručni postupak", async () => {
    const { default: DossierSwitch } = await import("./ui/DossierSwitch");
    const onChange = vi.fn();
    const { user } = renderWithProviders(<DossierSwitch value="admission" onChange={onChange} />);
    expect(screen.getByRole("tab", { name: /Prijem korisnika/ })).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("tab", { name: /Stručni postupak/ }));
    expect(onChange).toHaveBeenCalledWith("assessment");
  });

  it("ko plaća smeštaj: kombinacija iz liste ili nova opcija koja se čuva u listu", async () => {
    const { default: ResidentFormFields } = await import("./ui/ResidentFormFields");
    const { EMPTY_PROFILE } = await import("./dossier");
    api.get.mockImplementation(async (url: string) => (url === "/api/social/payer-options" ? { data: { builtIn: ["svojom penzijom", "svojom penzijom + porodica", "svojom penzijom + srodnik"], custom: [] } } : { data: {} }));
    api.post.mockResolvedValue({ data: { label: "svojom penzijom + unuka", builtIn: [], custom: ["svojom penzijom + unuka"] } });
    const onProfile = vi.fn();
    const { user } = renderWithProviders(
      <ResidentFormFields mode="detailed" only={["placement"]} basics={{ name: "", lastName: "", dateOfBirth: "", address: "" }} onBasics={vi.fn()} profile={EMPTY_PROFILE} onProfile={onProfile} staff={[]} />
    );
    const field = screen.getByLabelText("Ko plaća smeštaj");
    await user.click(field);
    await user.click(await screen.findByRole("option", { name: "svojom penzijom + srodnik" }));
    expect(onProfile).toHaveBeenLastCalledWith({ payer: "svojom penzijom + srodnik" });
    expect(api.post).not.toHaveBeenCalled();

    await user.click(field);
    await user.type(field, "svojom penzijom + unuka");
    await user.click(await screen.findByRole("option", { name: /Koristi „svojom penzijom \+ unuka”/ }));
    expect(onProfile).toHaveBeenLastCalledWith({ payer: "svojom penzijom + unuka" });
    expect(api.post).toHaveBeenCalledWith("/api/social/payer-options", { label: "svojom penzijom + unuka" });
  });
});

describe("novi korisnik", () => {
  it("počinje socijalno-anamnestičkim podacima (DS-2); obavezni ime, prezime i datum prijema; čuva se samo uneto", async () => {
    api.post.mockResolvedValue({ data: { patient: { ...patient, _id: "new" }, profile: {} } });
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    expect(screen.getByRole("tab", { name: "Socijalno-anamnestički podaci" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Prijem i ugovor" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Osnovni podaci" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Detaljni podaci" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Datum prijema u dom:")).toBeInTheDocument();
    expect(screen.getByLabelText("Broj dosijea:")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: "Prijem i ugovor" }));
    await user.click(screen.getByRole("button", { name: "Sačuvaj korisnika" }));
    // Fali ime i prezime: vraća na prvu karticu
    expect(screen.getByRole("tab", { name: "Socijalno-anamnestički podaci" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Unesite prezime.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("Prezime"), "Jovanović");
    await user.type(screen.getByLabelText("Ime"), "Milica");
    await user.click(screen.getByRole("button", { name: "Dodaj lice" }));
    await user.type(screen.getByLabelText("Posetilac 1 — prezime i ime"), "Jovan Jovanović");
    await user.type(screen.getByLabelText("Posetilac 1 — telefon"), "064 123");
    // Srodnik može imati i drugi broj telefona
    await user.type(screen.getByLabelText("Posetilac 1 — drugi telefon"), "011 456");
    await user.click(screen.getByRole("button", { name: "Sačuvaj korisnika" }));

    const [url, body] = api.post.mock.calls[0]!;
    expect(url).toBe("/api/social/residents");
    expect(body.patient).toMatchObject({ name: "Milica", lastName: "Jovanović", dateOfBirth: "", address: "" });
    expect(body.profile).toEqual({ contacts: [expect.objectContaining({ name: "Jovan Jovanović", phone: "064 123", phone2: "011 456" })] });
    expect(navigate).toHaveBeenCalledWith("/patients/new?tab=social&social=documents");
    expect(localStorage.length).toBe(0);
  });

  it("bočni panel: uživo pokazuje koji su obrasci za prijem spremni; klik na podatak koji fali vodi na tačno polje", async () => {
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    const panel = within(screen.getByRole("complementary", { name: "Dokumenta za prijem" }));
    expect(panel.getByText(/Ko podnosi zahtev\?/)).toBeInTheDocument();
    // Dok podnosilac nije izabran, ne nude se obe varijante zahteva
    expect(panel.queryByText("Zahtev za prijem")).not.toBeInTheDocument();
    expect(panel.getByText("piše se u dosijeu, posle čuvanja")).toBeInTheDocument();

    // JMBG je u DS-2: i sa kartice "Prijem i ugovor" vodi tamo
    await user.click(screen.getByRole("tab", { name: "Prijem i ugovor" }));
    const opsti = within(panel.getByText("Opšti podaci o korisniku").closest("li")!);
    await user.click(opsti.getByRole("button", { name: "JMBG" }));
    expect(screen.getByRole("tab", { name: "Socijalno-anamnestički podaci" })).toHaveAttribute("aria-selected", "true");
    await waitFor(() => expect(screen.getByLabelText("JMBG:")).toHaveFocus(), { timeout: 4000 });

    // Obrazac 4 → prvo polje koje fali (otac)
    await user.click(panel.getByRole("button", { name: /^(?!Pregled obrasca).*List o socijalno-anamnestičkim podacima/ }));
    await waitFor(() => expect(screen.getByLabelText("2. Prezime i ime oca:")).toHaveFocus(), { timeout: 4000 });
    await user.click(within(panel.getByText("List o socijalno-anamnestičkim podacima").closest("li")!).getByRole("button", { name: "pokretljivost (II.1)" }));
    await waitFor(() => expect(screen.getByLabelText("1. Pokretljivost:")).toHaveFocus(), { timeout: 4000 });
    await user.type(screen.getByLabelText("1. Pokretljivost:"), "pokretna");
    expect(panel.queryByRole("button", { name: "pokretljivost (II.1)" })).not.toBeInTheDocument();
  });

  it("isto lice se ne kuca dvaput: lice iz DS-2 jednim klikom postaje podnosilac zahteva", async () => {
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Dodaj lice" }));
    await user.type(screen.getByLabelText("Posetilac 1 — prezime i ime"), "Jovan Ilić");
    await user.type(screen.getByLabelText("Posetilac 1 — srodstvo"), "sin");
    await user.type(screen.getByLabelText("Posetilac 1 — telefon"), "064 111");
    await user.click(screen.getByRole("tab", { name: "Prijem i ugovor" }));
    await user.selectOptions(screen.getByLabelText("Zahtev podnosi"), "relative");
    await user.click(screen.getByRole("button", { name: "Jovan Ilić (Sin) — upiši kao: podnosilac zahteva" }));
    const group = within(screen.getByRole("group", { name: "Prijem i podnosilac zahteva" }));
    expect(group.getByLabelText("Ime i prezime")).toHaveValue("Jovan Ilić");
    expect(group.getByLabelText("Srodstvo")).toHaveValue("Sin");
    expect(group.getByLabelText("Telefon")).toHaveValue("064 111");
    expect(screen.getByRole("button", { name: "Jovan Ilić (Sin) — upiši kao: podnosilac zahteva" })).toHaveAttribute("aria-pressed", "true");
  });

  it("„Prijem i ugovor” nema ono što je već u DS-2; broj dosijea i ugovora su na kraju; nedovršen unos se pamti", async () => {
    const first = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    await first.user.type(screen.getByLabelText("Ime"), "Mira");
    await first.user.click(screen.getByRole("tab", { name: "Prijem i ugovor" }));
    for (const dup of ["JMBG", "Socijalni status", "Prezime i ime oca", "Poslovna sposobnost", "Redovna lična primanja (iznos)"]) {
      expect(screen.queryByLabelText(dup)).not.toBeInTheDocument();
    }
    expect(screen.getByLabelText("Zahtev podnosi")).toBeInTheDocument();
    expect(screen.getByLabelText("Osoba od poverenja")).toBeInTheDocument();
    // Dok se ne izabere ko podnosi zahtev, ispod obveznika nema poruke koja to pretpostavlja
    expect(screen.queryByText(/Zahtev podnosi sam korisnik/)).not.toBeInTheDocument();
    await first.user.selectOptions(screen.getByLabelText("Zahtev podnosi"), "self");
    expect(screen.getByText(/Zahtev podnosi sam korisnik/)).toBeInTheDocument();
    const later = within(screen.getByRole("group", { name: "Upisuje se naknadno" }));
    expect(later.getByLabelText("Broj ugovora")).toBeInTheDocument();
    // Broj dosijea je na početku DS-2, pored datuma prijema (nije među podacima koji se upisuju naknadno)
    expect(later.queryByLabelText("Broj dosijea")).not.toBeInTheDocument();
    await first.user.type(later.getByLabelText("Broj ugovora"), "112/2026");
    first.unmount();

    renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    expect(screen.getByText("Vraćen je nesačuvan unos sa ovog računara.")).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Prijem i ugovor" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Broj ugovora")).toHaveValue("112/2026");
  });

  it("DS-2: stavke redom kao obrazac 4; školska sprema, TNP i privremeno starateljstvo iz liste; LBO pored osiguranja", async () => {
    api.post.mockResolvedValue({ data: { patient: { _id: "p9", name: "Mira", lastName: "Ilić" }, profile: {} } });
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    for (const part of ["I. Opšti podaci:", "II. Zdravstveno stanje:", "III. Porodično stanje:", "IV. Podaci u vezi smeštaja u dom:", "V. Mišljenje i odluka komisije za prijem:"]) {
      expect(screen.getByRole("heading", { name: part })).toBeInTheDocument();
    }
    await user.type(screen.getByLabelText("Prezime"), "Ilić");
    await user.type(screen.getByLabelText("Ime"), "Mira");
    await user.type(screen.getByLabelText("2. Prezime i ime oca:"), "Ilić Marko");
    const education = screen.getByLabelText("9. Školska sprema:");
    expect(within(education).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Nije uneto",
      "Bez škole",
      "Osnovna škola (OŠ)",
      "Srednja stručna sprema (SSS)",
      "Visoka stručna sprema (VSS)",
    ]);
    await user.selectOptions(education, "Srednja stručna sprema (SSS)");
    // Osnov osiguranja: šifra iz liste (prva je 401 — korisnik penzije); socijalni status ga ne menja
    await user.selectOptions(screen.getByLabelText("10. Socijalni status:"), "TNP (tuđa nega i pomoć)");
    const basis = screen.getByLabelText("11. Zdravstveno osiguranje-osnov:");
    await user.click(basis);
    const options = await screen.findAllByRole("option");
    expect(options.find((o) => /^\d{3} — /.test(o.textContent ?? ""))).toHaveTextContent("401 — korisnik penzije (po domaćim propisima)");
    await user.type(basis, "413");
    await user.click(await screen.findByRole("option", { name: "413 — lice starije od 65 godina" }));
    expect(screen.queryByLabelText("Datum rešenja o starateljstvu:")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("5. Da li je korisnik lišen poslovne sposobnosti, čijom odlukom i broj rešenja:"), "privremeno starateljstvo");
    expect(screen.getByLabelText("Datum rešenja o starateljstvu:")).toBeInTheDocument();
    await user.type(screen.getByLabelText("LBO / broj zdravstvene kartice:"), "12345678901");
    await user.type(screen.getByLabelText("Broj lične karte"), "009876543");
    await user.type(screen.getByLabelText("1. Pokretljivost:"), "polupokretna");
    await user.type(screen.getByLabelText("2. Razlozi smeštaja:"), "potrebna nega");
    await user.click(screen.getByRole("button", { name: "Sačuvaj korisnika" }));

    const [, body] = api.post.mock.calls[0]!;
    expect(body.patient).toMatchObject({ name: "Mira", lastName: "Ilić" });
    expect(body.profile).toMatchObject({
      fatherName: "Ilić Marko",
      education: "Srednja stručna sprema (SSS)",
      pensionType: "tnp",
      insuranceBasis: "413 — lice starije od 65 godina",
      legalCapacity: "temporary",
      healthInsuranceNumber: "12345678901",
      idCardNumber: "009876543",
      // Kucano malim slovom, čuva se sa velikim početnim slovom
      socialHealth: expect.objectContaining({ mobility: "Polupokretna", reasons: "Potrebna nega" }),
    });
  }, 20_000);
});

describe("stručni dokumenti po obrascima", () => {
  it("individualni plan (obrazac 12): uobičajeni tekstovi, evaluacija za 12 meseci; Zaključi čuva pa zaključuje", async () => {
    api.post.mockImplementation(async (url: string) => (url.endsWith("/finalize") ? { data: { document: { _id: "d1", status: "final" } } } : { data: { document: { _id: "d1" } } }));
    const onClose = vi.fn();
    const { user } = renderWithProviders(<SocialDocumentDialog open onClose={onClose} patientId="p1" patientName="Petar Petrović" type="plan" canWrite />);
    expect(screen.getByLabelText("Vremenski okvir u kojem se realizuje plan usluge")).toHaveValue("Godinu dana.");
    await user.type(screen.getByLabelText("Ciljevi koji se žele postići pružanjem usluge"), "1. Adaptacija na domske uslove.");
    await user.click(screen.getByRole("button", { name: "Zaključi" }));
    await user.click(within(screen.getByRole("dialog", { name: /Zaključiti/ })).getByRole("button", { name: "Zaključi" }));

    const [url, body] = api.post.mock.calls[0]!;
    expect(url).toBe("/api/social/documents");
    expect(body).toMatchObject({ patientId: "p1", type: "plan", sections: expect.objectContaining({ goals: "1. Adaptacija na domske uslove.", responsible: "socijalni radnik" }) });
    const date = new Date(`${body.date}T12:00:00`);
    date.setMonth(date.getMonth() + 12);
    expect(body.nextReview).toBe(date.toISOString().slice(0, 10));
    expect(api.post).toHaveBeenLastCalledWith("/api/social/documents/d1/finalize");
    expect(onClose).toHaveBeenCalled();
  });

  it("stepen podrške (obrazac 11): uz broj piše šta znači; stepen oblasti iz zbira, dominantni = najniži", async () => {
    api.post.mockResolvedValue({ data: { document: { _id: "d9" } } });
    const { user } = renderWithProviders(<SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="support_scale" canWrite />);
    // 1 = ne može samostalno, 4 = potpuno samostalno — sa opisom iz skale
    const toilet = screen.getByLabelText("Upotreba toaleta: stanje na prijemu");
    expect(within(toilet).getByRole("option", { name: "1 — Ne može samostalno da koristi toalet." })).toBeInTheDocument();
    expect(within(toilet).getByRole("option", { name: /^4 — Samostalno koristi toalet, održava higijenu/ })).toBeInTheDocument();
    await user.selectOptions(toilet, "4");
    expect(screen.getByText("Samostalno koristi toalet, održava higijenu genitalne regije i toaleta.", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(/ocenjeno 1\/25/)).toBeInTheDocument();

    // Sve stavke 3 → 3. stepen u svakoj oblasti → 3. stepen
    for (const { key } of SCALE_GROUPS.flatMap((g) => g.items)) {
      const label = SCALE_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)!.label;
      fireEvent.change(screen.getByLabelText(`${label}: stanje na prijemu`), { target: { value: "3" } });
    }
    expect(screen.getByText(/^Stepen podrške:/).textContent).toContain("3. stepen");
    // Mobilnost 2 + 2 = 4 → II; dominantni je najniži stepen → II
    fireEvent.change(screen.getByLabelText("Mobilnost unutar ustanove: stanje na prijemu"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Mobilnost u spoljnoj sredini: stanje na prijemu"), { target: { value: "2" } });
    expect(screen.getByText(/^Stepen podrške:/).textContent).toContain("2. stepen");
    await user.click(screen.getByRole("button", { name: "Sačuvaj nacrt" }));
    expect(api.post).toHaveBeenCalledWith("/api/social/documents", expect.objectContaining({ type: "support_scale", scale: expect.objectContaining({ toilet: { now: 3, expected: null }, indoor: { now: 2, expected: null } }) }));
  });

  it("zaključen dokument u ranijem obliku: samo za čitanje, raniji delovi se prikazuju", () => {
    const finalDoc: SocialDocument = {
      _id: "d2",
      updatedAt: "2026-11-06T00:00:00.000Z",
      type: "assessment",
      date: "2026-11-05T00:00:00.000Z",
      status: "final",
      sections: { health: "Dijabetes", needs: "Pomoć pri kupanju" },
      supportLevel: 2,
      participants: "korisnik",
      goals: [],
      nextReview: null,
      author: { _id: "u", name: "S", lastName: "R", role: "social-worker" },
      finalizedBy: null,
      finalizedAt: "2026-11-06T00:00:00.000Z",
    };
    renderWithProviders(<SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="assessment" document={finalDoc} canWrite />);
    expect(screen.getByLabelText("Potrebe korisnika")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Zaključi" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Rizici")).not.toBeInTheDocument();
    expect(screen.getByText("Uneto u ranijem obliku dokumenta")).toBeInTheDocument();
    expect(screen.getByText("Dijabetes")).toBeInTheDocument();
    expect(screen.getByText("2. stepen")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Obrazac (Word)" })).toBeInTheDocument();
  });

  it("ponovo primljen korisnik: dokument sa datumom pre ponovnog prijema ne nestaje — upozorenje i „Raniji dokumenti”", async () => {
    const intake = {
      _id: "i1",
      patient: "p1",
      createdAt: "2026-12-25T00:00:00.000Z",
      updatedAt: "2026-12-25T00:00:00.000Z",
      type: "intake",
      date: "2021-06-08T00:00:00.000Z",
      status: "final",
      sections: { attitude: "Saglasna." },
      supportLevel: 0,
      participants: "",
      goals: [],
      nextReview: null,
      author: { _id: "u", name: "S", lastName: "R", role: "social-worker" },
      finalizedBy: null,
      finalizedAt: "2026-12-25T00:00:00.000Z",
    };
    api.get.mockImplementation(async (url: string) => {
      if (url.startsWith("/api/social/profile/")) return { data: { patient: { ...patient, admissionDate: "2026-12-10T00:00:00.000Z", previousStays: [{ admissionDate: "2021-06-07T00:00:00.000Z", dischargeDate: "2026-12-09T00:00:00.000Z" }] }, profile: null } };
      if (url.startsWith("/api/social/documents")) return { data: { documents: [intake] } };
      if (url.startsWith("/api/social/deadlines")) return { data: { deadlines: [] } };
      return { data: { fields: {}, lists: {} } };
    });
    renderWithProviders(<SocialFormsPanel patientId="p1" patientName="Milica Jovanović" canWrite active groups={["admission"]} title="Prijem korisnika" />);
    expect(await screen.findByText("Raniji dokumenti")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Prijemna procena · 08\.06\.2021.*pre ponovnog prijema/ })).toBeInTheDocument();

    const { user } = renderWithProviders(
      <SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="intake" canWrite admissionDate="2026-12-10T00:00:00.000Z" stayFrom="2026-12-10" />
    );
    const date = screen.getByLabelText("Datum");
    // predlog je datum prijema, a menja se slobodno
    expect(date).toHaveValue("10.12.2026");
    await user.clear(date);
    await user.type(date, "08.06.2021");
    expect(date).toHaveValue("08.06.2021");
    expect(screen.getByRole("alert")).toHaveTextContent(/ponovo primljen 10\.12\.2026/);
  });

  it("izmena podataka: zaključen dokument se otvara za ispravke i ponovo zaključuje", async () => {
    const finalDoc = {
      _id: "d3",
      updatedAt: "2026-11-06T00:00:00.000Z",
      type: "assessment",
      date: "2026-11-05T00:00:00.000Z",
      status: "final",
      sections: { needs: "Pomoć pri kupanju" },
      supportLevel: 2,
      participants: "",
      goals: [],
      nextReview: null,
      author: { _id: "u", name: "S", lastName: "R", role: "social-worker" },
      finalizedBy: null,
      finalizedAt: "2026-11-06T00:00:00.000Z",
    } as SocialDocument;
    api.post.mockImplementation(async (url: string) => ({ data: { document: url.endsWith("/reopen") ? { ...finalDoc, status: "draft", finalizedAt: null, updatedAt: "2026-12-07T00:00:00.000Z" } : { ...finalDoc } } }));
    api.put.mockResolvedValue({ data: { document: { ...finalDoc, status: "draft" } } });
    const onClose = vi.fn();
    const { user } = renderWithProviders(<SocialDocumentDialog open onClose={onClose} patientId="p1" patientName="P" type="assessment" document={finalDoc} canWrite />);
    expect(screen.getByLabelText("Potrebe korisnika")).toBeDisabled();
    // "Izmeni" otključava polja odmah, tu gde je korisnik — bez poziva serveru
    await user.click(screen.getByRole("button", { name: "Izmeni" }));
    expect(screen.getByLabelText("Potrebe korisnika")).toBeEnabled();
    expect(api.post).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Potrebe korisnika"), " i oblačenju");
    await user.click(screen.getByRole("button", { name: "Sačuvaj izmene" }));
    // Čuvanje: otvori → sačuvaj → ponovo zaključi (dokument ostaje zaključen)
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith("/api/social/documents/d3/finalize"));
    expect(api.post).toHaveBeenCalledWith("/api/social/documents/d3/reopen");
    expect(api.put).toHaveBeenCalledWith("/api/social/documents/d3", expect.objectContaining({ expectedUpdatedAt: "2026-12-07T00:00:00.000Z", sections: expect.objectContaining({ needs: "Pomoć pri kupanju i oblačenju" }) }));
    expect(onClose).toHaveBeenCalled();
  });

  it("dugme Izmeni u spisku otvara zaključen dokument spreman za izmenu; Odustani vraća", async () => {
    const finalDoc = { _id: "d5", updatedAt: "x", type: "assessment", date: "2026-11-05T00:00:00.000Z", status: "final", sections: { needs: "A" }, supportLevel: 0, participants: "", goals: [], nextReview: null, author: null, finalizedBy: null, finalizedAt: null } as unknown as SocialDocument;
    const { user } = renderWithProviders(<SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="assessment" document={finalDoc} canWrite startEditing />);
    expect(screen.getByLabelText("Potrebe korisnika")).toBeEnabled();
    await user.type(screen.getByLabelText("Potrebe korisnika"), "B");
    await user.click(screen.getByRole("button", { name: "Odustani" }));
    expect(screen.getByLabelText("Potrebe korisnika")).toBeDisabled();
    expect(screen.getByLabelText("Potrebe korisnika")).toHaveValue("A");
  });

  it("bez prava pisanja nema izmene podataka", () => {
    const finalDoc = { _id: "d4", updatedAt: "", type: "assessment", date: "2026-11-05T00:00:00.000Z", status: "final", sections: {}, supportLevel: 0, participants: "", goals: [], nextReview: null, author: null, finalizedBy: null, finalizedAt: null } as unknown as SocialDocument;
    renderWithProviders(<SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="assessment" document={finalDoc} canWrite={false} />);
    expect(screen.queryByRole("button", { name: "Izmeni" })).not.toBeInTheDocument();
  });
});

describe("rokovi", () => {
  it("prikazuje rokove u narednih 30 dana, kasni prvi; ostali na zahtev", async () => {
    api.get.mockResolvedValue({
      data: {
        deadlines: [
          { patient: { _id: "a", name: "Ana", lastName: "Anić" }, kind: "assessment", due: isoIn(-2), basis: "10 dana od prijema" },
          { patient: { _id: "b", name: "Bora", lastName: "Borić" }, kind: "review", due: isoIn(90), basis: "rok iz plana" },
        ],
      },
    });
    const { user } = renderWithProviders(<SocialDeadlinesList />);
    expect(await screen.findByText("Anić Ana")).toBeInTheDocument();
    expect(screen.getByText("kasni 2 dana")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Anić Ana/ })).toHaveAttribute("href", "/patients/a?tab=social");
    expect(screen.queryByText("Borić Bora")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/Prikaži i rokove posle 30 dana/));
    expect(screen.getByText("Borić Bora")).toBeInTheDocument();
  });
});

describe("Word šabloni", () => {
  // Najmanji pravi .docx: tekst sa poljima i tabela čiji se red ponavlja za svaki kontakt
  const run = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const docx = (body: string) => {
    const zip = new PizZip();
    zip.file(
      "[Content_Types].xml",
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
    );
    zip.file("_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`);
    return zip.generate({ type: "arraybuffer" });
  };
  const table = `<w:tbl><w:tr><w:tc>${run("{#kontakti}{kontakt_ime}")}</w:tc><w:tc>${run("{kontakt_telefon}{/kontakti}")}</w:tc></w:tr></w:tbl>`;
  const catalog = {
    fields: [
      { key: "ime_prezime", label: "Ime i prezime", group: "Korisnik" },
      { key: "jmbg", label: "JMBG", group: "Korisnik" },
    ],
    lists: [{ key: "kontakti", label: "Kontakti", fields: [{ key: "kontakt_ime", label: "Ime", group: "" }, { key: "kontakt_telefon", label: "Telefon", group: "" }] }],
  };

  it("popunjava polja i ponavlja red tabele za svaki kontakt; prazno polje ostaje prazno", async () => {
    const file = docx(run("Korisnik: {ime_prezime}, JMBG: {jmbg}.") + table);
    const blob = await fillTemplate(file, {
      fields: { ime_prezime: "Milica Jovanović", jmbg: "" },
      lists: { kontakti: [{ kontakt_ime: "Jovan", kontakt_telefon: "064 1" }, { kontakt_ime: "Ana", kontakt_telefon: "060 2" }] },
    });
    // jsdom Blob nema arrayBuffer() — čita se kao u starijim pregledačima
    const bytes = await new Promise<ArrayBuffer>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.readAsArrayBuffer(blob);
    });
    const xml = new PizZip(bytes).file("word/document.xml")!.asText();
    expect(xml).toContain("Korisnik: Milica Jovanović, JMBG: .");
    expect(xml.match(/<w:tr>/g)).toHaveLength(2);
    expect(xml).toContain("Jovan");
    expect(xml).toContain("060 2");
    expect(xml).not.toContain("undefined");
  });

  it("provera šablona: poznata i nepoznata polja, i greške u zagradama", async () => {
    const ok = await checkTemplate(docx(run("{ime_prezime} {jmgb}") + table), catalog);
    expect(ok.errors).toEqual([]);
    expect(ok.known).toEqual(expect.arrayContaining(["ime_prezime", "kontakti", "kontakti.kontakt_ime"]));
    expect(ok.unknown).toEqual(["jmgb"]);

    const broken = await checkTemplate(docx(run("{ime_prezime")), catalog);
    expect(broken.errors[0]).toMatch(/zatvorenu zagradu/);
    expect((await checkTemplate(new TextEncoder().encode("nije docx").buffer, catalog)).errors[0]).toMatch(/nije Word/);
  });
});

describe("osnovni podaci i dodatne usluge (novi korisnik)", () => {
  it("JMBG daje datum i pol; telefon i e-pošta korisnika su u DS-2", async () => {
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    await user.type(screen.getByLabelText("JMBG:"), "1234567890123");
    expect(screen.getByText("JMBG nije ispravan — proverite cifre.")).toHaveClass("text-error-600");
    await user.clear(screen.getByLabelText("JMBG:"));
    await user.type(screen.getByLabelText("JMBG:"), MILICA_JMBG);
    expect(screen.getByLabelText("4. Datum i mesto rođenja:")).toHaveValue("15.03.1938");
    expect(screen.getByLabelText("Pol:")).toHaveValue("Ž");
    expect(screen.getByLabelText("Telefon korisnika:")).toBeInTheDocument();
    expect(screen.getByLabelText("E-pošta korisnika:")).toBeInTheDocument();
  });

  it("karton (detaljni): socijalni status umesto penzije; razveden bez bračnog druga; novi podnosioci zahteva; (nije obavezno) samo kod lekara", async () => {
    const profile = { ...structuredClone(EMPTY_PROFILE), _id: "sp", updatedAt: "2026-11-10T10:00:00.000Z" } as unknown as SocialProfile;
    const { user } = renderWithProviders(
      <SocialProfileDialog open onClose={vi.fn()} patient={patient} profile={profile} section={{ title: "Sve", groups: ["basic", "personal", "placement", "origin", "admission", "obligor", "contract", "end", "contacts", "staff"] }} />
    );
    expect(screen.queryByLabelText("Penzija")).not.toBeInTheDocument();
    const status = screen.getByLabelText("Socijalni status");
    expect(within(status).getByRole("option", { name: "u radnom odnosu" })).toBeInTheDocument();
    expect(within(status).getByRole("option", { name: "TNP (tuđa nega i pomoć)" })).toBeInTheDocument();
    expect(screen.getAllByLabelText(/Socijalni status/)).toHaveLength(1);
    expect(within(screen.getByLabelText("Poslovna sposobnost")).getByRole("option", { name: "privremeno starateljstvo" })).toBeInTheDocument();

    expect(screen.getByLabelText("Bračni drug — prezime i ime")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Bračni status"), "divorced");
    expect(screen.queryByLabelText("Bračni drug — prezime i ime")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Bračni drug — adresa")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Bračni status"), "widowed");
    expect(screen.queryByLabelText("Bračni drug — prezime i ime")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Bračni status"), "married");
    expect(screen.getByLabelText("Bračni drug — prezime i ime")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Redovna lična primanja (iznos)"), "112000");
    expect(screen.getByLabelText("Redovna lična primanja (iznos)")).toHaveValue("112.000");
    // Jedno pitanje o plaćanju: "Ko plaća smeštaj"
    expect(screen.queryByLabelText(/Ko snosi troškove/)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Ko plaća smeštaj/)).toBeInTheDocument();
    // Staratelj se upisuje i kod privremenog starateljstva
    await user.selectOptions(screen.getByLabelText("Poslovna sposobnost"), "temporary");
    expect(screen.getByLabelText("Staratelj")).toBeInTheDocument();

    const applicant = screen.getByLabelText("Zahtev podnosi");
    expect(within(applicant).getByRole("option", { name: "korisnik u dogovoru sa srodnikom" })).toBeInTheDocument();
    expect(within(applicant).getByRole("option", { name: "srodnik u dogovoru sa korisnikom" })).toBeInTheDocument();

    expect(screen.getAllByText(/nije obavezno/)).toHaveLength(1);
    expect(screen.getByText("Izabrani lekar (nije obavezno)")).toBeInTheDocument();
  });

  it("DS-2: ko snosi troškove je isto polje kao ko plaća smeštaj; bez bračnog druga za udovca", async () => {
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    expect(screen.getByLabelText("6. Ko snosi troškove smeštaja:")).toHaveAttribute("role", "combobox");
    expect(screen.getByLabelText("Adresa bračnog druga")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("8. Bračno stanje:"), "widowed");
    expect(screen.queryByLabelText("Adresa bračnog druga")).not.toBeInTheDocument();
  });

  it("dodatne usluge: paket perionice iz liste i fizikalna puta nedeljno, upisuju se od datuma prijema", async () => {
    api.get.mockImplementation(async (url: string) => {
      if (url === "/api/social/staff") return { data: { staff: [] } };
      if (url.startsWith("/api/supplies/options?kind=laundry")) return { data: { options: [{ _id: "o1", kind: "laundry", name: "Pranje i peglanje", priceRSD: 2500, active: true }] } };
      if (url.startsWith("/api/supplies/options")) return { data: { options: [] } };
      return { data: {} };
    });
    api.post.mockImplementation(async (url: string) => (url === "/api/social/residents" ? { data: { patient: { _id: "new", name: "Milica", lastName: "Jovanović" } } } : { data: { message: "ok" } }));
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    await user.type(screen.getByLabelText("Ime"), "Milica");
    await user.type(screen.getByLabelText("Prezime"), "Jovanović");
    await user.click(screen.getByRole("tab", { name: "Dodatne usluge" }));

    const laundry = screen.getByRole("group", { name: "Usluge perionice veša" });
    await waitFor(() => expect(within(laundry).getByLabelText("Paket")).toBeEnabled());
    await user.selectOptions(within(laundry).getByLabelText("Paket"), "o1");
    await user.click(within(laundry).getByText("Od doma"));
    await user.type(screen.getByLabelText("Koliko puta nedeljno"), "2");
    await user.click(screen.getByRole("button", { name: "Sačuvaj korisnika" }));

    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(3));
    const admission = api.post.mock.calls[0]![1].patient.admissionDate;
    expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "laundry", patientId: "new", optionId: "o1", provider: "home", recurring: true, date: admission }));
    expect(api.post).toHaveBeenCalledWith("/api/supplies/entries", expect.objectContaining({ kind: "physio", patientId: "new", timesPerWeek: 2, date: admission }));
  });
});

describe("jedno mesto unosa", () => {
  it("lice iz kontakata u drugu ulogu: ime se prepisuje, prazno iz kontakta ne briše upisano", () => {
    const contact = { name: "Jovan Ilić", relation: "sin", phone: "064 111", email: "", address: "", emergency: true, note: "" };
    const before = { ...EMPTY_PROFILE.guardian, name: "Stari", address: "Zemun" };
    expect(fillFromContact(before, contact, { name: "name", relation: "relation", phone: "phone", address: "address" })).toMatchObject({ name: "Jovan Ilić", relation: "sin", phone: "064 111", address: "Zemun" });
  });

  it("izmena pacijenta: kontakt osoba se ne kuca ponovo, već se menja u kartonu", async () => {
    api.put.mockResolvedValue({ data: {} });
    const p = { _id: "p1", name: "Mira", lastName: "Ilić", admissionDate: "2026-11-01", dateOfBirth: "", address: "Zemun", contactPerson: "Jovan Ilić, sin, 064 111" } as never;
    const { user } = renderWithProviders(<AddPatientDialog open onClose={vi.fn()} patient={p} />);
    expect(screen.queryByLabelText("Kontakt osoba")).not.toBeInTheDocument();
    expect(screen.getByText("Jovan Ilić, sin, 064 111")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sačuvaj izmene" }));
    await waitFor(() => expect(api.put).toHaveBeenCalled());
    const [url, body] = api.put.mock.calls[api.put.mock.calls.length - 1]!;
    expect(url).toBe("/api/patient/p1");
    expect(body).not.toHaveProperty("contactPerson");
    await user.click(screen.getByRole("button", { name: "Otvori karton" }));
    expect(navigate).toHaveBeenCalledWith("/patients/p1?tab=social&social=profile");
  });
});

describe("brži rad: prepisivanje i gotove rečenice", () => {
  const prevDoc = (patch: Partial<SocialDocument> = {}) =>
    ({ _id: "old", updatedAt: "x", type: "assessment", date: "2025-12-01T00:00:00.000Z", status: "final", sections: { needs: "Pomoć pri kupanju.", strengths: "Komunikativna." }, supportLevel: 0, participants: "korisnica, ćerka", goals: [], nextReview: null, author: null, finalizedBy: null, finalizedAt: null, scale: {}, ...patch }) as unknown as SocialDocument;

  it("prethodni dokument: poslednji zaključen iste vrste; prijemna procena se ne ponavlja", () => {
    const docs = [prevDoc(), prevDoc({ _id: "newer", date: "2026-06-01T00:00:00.000Z" }), prevDoc({ _id: "draft", status: "draft", date: "2026-12-01T00:00:00.000Z" })];
    expect(previousDocument(docs, "assessment")!._id).toBe("newer");
    expect(previousDocument(docs, "assessment", "newer")!._id).toBe("old");
    expect(previousDocument([prevDoc({ type: "intake" })], "intake")).toBeNull();
  });

  it("prepisuje u prazna polja i uobičajeni tekst; upisano ostaje, datum se ne dira", () => {
    const current = { date: "2026-12-20", sections: { needs: "", strengths: "Već upisano." }, supportLevel: 0, participants: "", goals: [], nextReview: "2027-12-20", scale: {} };
    const out = carryOver(current, prevDoc(), "assessment");
    expect(out.sections).toMatchObject({ needs: "Pomoć pri kupanju.", strengths: "Već upisano." });
    expect(out.participants).toBe("korisnica, ćerka");
    expect(out.date).toBe("2026-12-20");
    expect(out.nextReview).toBe("2027-12-20");
  });

  it("nova procena: „Prepiši iz prethodnog” popunjava tekst, „Poništi” ga vraća", async () => {
    api.get.mockImplementation(async (url: string) => (url.startsWith("/api/social/documents") ? { data: { documents: [prevDoc()] } } : { data: {} }));
    const { user } = renderWithProviders(<SocialDocumentDialog open onClose={vi.fn()} patientId="p1" patientName="P" type="assessment" canWrite />);
    await user.click(await screen.findByRole("button", { name: "Prepiši iz prethodnog" }));
    expect(screen.getByDisplayValue("Pomoć pri kupanju.")).toBeInTheDocument();
    expect(screen.getByText(/Tekst je prepisan iz dokumenta od 01.12.2025./)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Poništi" }));
    expect(screen.queryByDisplayValue("Pomoć pri kupanju.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Prepiši iz prethodnog" })).toBeInTheDocument();
  });

  it("list praćenja: naslov i vrsta su spremni, gotove rečenice se dodaju klikom", async () => {
    api.post.mockResolvedValue({ data: { note: {} } });
    const { user } = renderWithProviders(<SocialNoteDialog open onClose={vi.fn()} patientId="p1" patientName="Milica Jovanović" tracking />);
    expect(screen.getByRole("dialog", { name: "Upis u list praćenja" })).toBeInTheDocument();
    expect(screen.getByText("Socijalni karton · Milica Jovanović")).toBeInTheDocument();
    expect(screen.getByLabelText("Naslov")).toHaveValue("Mesečno praćenje");
    await user.click(screen.getByRole("button", { name: "+ Obavljen razgovor sa korisnikom." }));
    await user.click(screen.getByRole("button", { name: "+ Korisnik je dobro raspoložen i adaptiran na uslove u domu." }));
    expect(screen.getByLabelText("Beleška")).toHaveValue("Obavljen razgovor sa korisnikom. Korisnik je dobro raspoložen i adaptiran na uslove u domu.");
    expect(screen.getByRole("button", { name: "✓ Obavljen razgovor sa korisnikom." })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/social-notes", expect.objectContaining({ patientId: "p1", category: "resident", title: "Mesečno praćenje" })));
  });
});

describe("pokrivenost: svaki podatak iz obrazaca ima polje", () => {
  // Polja koja se vide tek posle izbora (podnosilac je srodnik, obveznik drugo lice)
  const filled = { ...structuredClone(EMPTY_PROFILE), applicant: { ...EMPTY_PROFILE.applicant, kind: "relative" }, obligor: { ...EMPTY_PROFILE.obligor, source: "other" } } as typeof EMPTY_PROFILE;
  const TAB = { social: "Socijalno-anamnestički podaci", detailed: "Prijem i ugovor" } as const;
  const visible = (suffix: string) => [...document.querySelectorAll<HTMLElement>("[id]")].some((el) => el.id.slice(el.id.indexOf("-") + 1) === suffix);
  // Podaci koje obrasci traže iz dokumenata (stepen podrške, datum plana); datum otpusta je u kartonu
  const FROM_DOCUMENTS = ["stepen", "ip_datum"];
  const required = [...new Set(SOCIAL_FORMS.flatMap((f) => [...f.requires, ...(f.requiresObligor ?? [])].map(([k]) => k).concat((f.choices ?? []).map((c) => c.flags[0]!))))];

  it("svaki traženi podatak ima mesto za unos", () => {
    expect(required.filter((k) => !FIELD_TARGETS[k] && !FROM_DOCUMENTS.includes(k))).toEqual([]);
  });

  async function check(user: { click: (el: Element) => Promise<void> }, skip: string[] = []) {
    const missing: string[] = [];
    for (const key of required.filter((k) => FIELD_TARGETS[k] && !skip.includes(k))) {
      const tab = tabFor({}, key);
      await user.click(screen.getByRole("tab", { name: TAB[tab] }));
      if (!(FIELD_TARGETS[key]![tab] ?? []).some(visible)) missing.push(`${key} (${TAB[tab]})`);
    }
    return missing;
  }

  it("novi korisnik: polje se vidi na kartici na koju vodi panel", async () => {
    localStorage.setItem("medikalija:new-resident-draft", JSON.stringify({ mode: "social", basics: { name: "", lastName: "", dateOfBirth: "", address: "" }, admissionDate: "2026-12-01", profile: filled, services: {} }));
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    // Osnov i datum prestanka se upisuju tek pri otpustu (u kartonu)
    expect(await check(user, ["prestanak_1", "datum_otpusta"])).toEqual([]);
  }, 60_000);

  it("izmena kartona (i kod otpuštenih): isti raspored, bez „Detaljnih podataka”; sva polja dostupna", async () => {
    const profile = { ...filled, _id: "sp", updatedAt: "2026-11-10T10:00:00.000Z" } as unknown as SocialProfile;
    const { user } = renderWithProviders(<SocialProfileDialog open onClose={vi.fn()} patient={{ ...patient, dischargeDate: "2026-12-01T00:00:00.000Z" } as DossierPatient} profile={profile} />);
    expect(screen.getByRole("tab", { name: TAB.social })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("tab", { name: "Detaljni podaci" })).not.toBeInTheDocument();
    // Datum prijema postojećeg korisnika je već upisan (menja se na profilu, ne u kartonu)
    expect(await check(user, ["datum_prijema"])).toEqual([]);
    await user.click(screen.getByRole("tab", { name: TAB.detailed }));
    expect(screen.queryByLabelText("Socijalni status")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Osnov prestanka")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Ugovor — broj i datum" })).toBeInTheDocument();
  }, 60_000);
});

describe("poslovna sposobnost, srodnici i prestanak smeštaja", () => {
  const profile = { ...structuredClone(EMPTY_PROFILE), _id: "sp", updatedAt: "2026-11-10T10:00:00.000Z" } as unknown as SocialProfile;

  it("poslovna sposobnost: „nije lišen poslovne sposobnosti” umesto „sposoban/svestan”; srodnik ima i e-poštu", async () => {
    const { user } = renderWithProviders(<NewResidentDialog open onClose={vi.fn()} />);
    const legal = screen.getByLabelText("5. Da li je korisnik lišen poslovne sposobnosti, čijom odlukom i broj rešenja:");
    const names = within(legal).getAllByRole("option").map((o) => o.textContent);
    expect(names).toEqual(["Nije uneto", "nije lišen poslovne sposobnosti", "delimično lišen poslovne sposobnosti", "potpuno lišen poslovne sposobnosti", "privremeno starateljstvo"]);
    // Nije lišen → nema staratelja
    await user.selectOptions(legal, "nije lišen poslovne sposobnosti");
    expect(screen.queryByText("Datum rešenja o starateljstvu:")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Dodaj lice" }));
    await user.type(screen.getByLabelText("Posetilac 1 — e-pošta"), "jovana@primer.rs");
    expect(screen.getByLabelText("Posetilac 1 — e-pošta")).toHaveValue("jovana@primer.rs");
  });

  it("osnov 8 „Ostalo” traži opis; datum prestanka otpušta korisnika posle potvrde", async () => {
    api.patch.mockImplementation(async (url: string) =>
      url.includes("/discharge") ? { data: { message: "ok" } } : { data: { patient, profile: { ...profile, dischargeReason: 8 } } }
    );
    const onClose = vi.fn();
    const { user } = renderWithProviders(<SocialProfileDialog open onClose={onClose} patient={patient} profile={profile} />);
    await user.click(screen.getByRole("tab", { name: "Prijem i ugovor" }));
    const reason = screen.getByLabelText("Osnov prestanka");
    const reasons = within(reason).getAllByRole("option");
    expect(reasons[reasons.length - 1]).toHaveTextContent("8. Ostalo");
    expect(screen.queryByLabelText("Ostalo — opis osnova")).not.toBeInTheDocument();
    await user.selectOptions(reason, "8. Ostalo");
    await user.type(screen.getByLabelText("Ostalo — opis osnova"), "premeštaj u bolnicu");
    await user.type(screen.getByLabelText("Datum prestanka smeštaja"), "20122026");
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));

    // Pre otpusta se traži potvrda — ništa nije poslato
    const confirm = await screen.findByRole("dialog", { name: "Otpustiti Milica Jovanović?" });
    expect(api.patch).not.toHaveBeenCalled();
    await user.click(within(confirm).getByRole("button", { name: "Otpusti korisnika" }));

    // Prvo se čuva osnov (odluka se puni njime), pa otpust na izabrani dan
    await waitFor(() => expect(api.patch).toHaveBeenCalledTimes(2));
    expect(api.patch.mock.calls[0]![0]).toBe("/api/social/profile/p1");
    expect(api.patch.mock.calls[0]![1].profile).toEqual(expect.objectContaining({ dischargeReason: 8, dischargeOther: "Premeštaj u bolnicu" }));
    expect(api.patch.mock.calls[1]).toEqual(["/api/patient/p1/discharge", { dischargeDate: "2026-12-20" }]);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("otpušten korisnik: datum prestanka se samo prikazuje", async () => {
    renderWithProviders(<SocialProfileDialog open onClose={vi.fn()} patient={{ ...patient, dischargeDate: "2026-12-01T00:00:00.000Z" }} profile={profile} initialMode="detailed" />);
    expect(screen.getByText(/01\.12\.2026\. — korisnik je otpušten/)).toBeInTheDocument();
  });
});

describe("broj dosijea iz liste korisnika", () => {
  it("upisuje se jednim prozorom; prazan se ne šalje", async () => {
    api.patch.mockResolvedValue({ data: { patient, profile: {} } });
    const onClose = vi.fn();
    const { user } = renderWithProviders(<DossierNumberDialog patient={{ _id: "p1", name: "Milica", lastName: "Jovanović" }} onClose={onClose} />);
    expect(screen.getByRole("dialog", { name: "Upis broja dosijea" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    expect(screen.getByText("Upišite broj dosijea.")).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText("Broj dosijea"), " SR-2026/091 ");
    await user.click(screen.getByRole("button", { name: "Sačuvaj" }));
    expect(api.patch).toHaveBeenCalledWith("/api/social/profile/p1", { profile: { dossierNumber: "SR-2026/091" } });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

describe("izbačena polja (zahtev doma)", () => {
  it("skala bez „Radno angažovanje / obrazovanje”, ponovni pregled bez „Drugi problemi”", () => {
    expect(SCALE_GROUPS.flatMap((g) => g.items.map((i) => i.key))).not.toContain("work");
    expect(SCALE_GROUPS.flatMap((g) => g.items).length).toBe(25);
    expect(DOC_TYPES.plan_review.sections.map((s) => s.key)).not.toContain("otherProblems");
  });
});
