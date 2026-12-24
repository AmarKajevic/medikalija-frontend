// Gde se u unosu korisnika upisuje podatak koji obrascu fali: kartica i polje. Polja u formi imaju
// id "<prefiks>-<oznaka>" (ResidentFormFields, SocialHealthFields), pa se do njih stiže bez ručnih ref-ova.
// Za jedan podatak može biti više polja (npr. datum i mesto rođenja): bira se prvo prazno.
import type { SocialForm } from "./catalog";

export type ProfileTab = "detailed" | "social";
type Targets = Partial<Record<ProfileTab, string[]>>;

const both = (...ids: string[]): Targets => ({ detailed: ids, social: ids });

export const FIELD_TARGETS: Record<string, Targets> = {
  ime: both("name"),
  prezime: both("lastName"),
  jmbg: both("jmbg"),
  datum_rodjenja: both("dob"),
  datum_i_mesto_rodjenja: both("dob", "birthPlace"),
  datum_prijema: both("admission"),
  adresa: both("address"),
  mesto_dolaska: both("municipality", "address"),
  // Ime jednog roditelja se izvodi iz imena oca (ili majke)
  ime_roditelja: both("fatherName", "motherName"),
  otac: both("fatherName"),
  majka: both("motherName", "motherMaidenName"),
  drzavljanstvo: both("citizenship"),
  bracni_status: both("maritalStatus"),
  obrazovanje: both("education"),
  zanimanje: both("occupation"),
  socijalni_status: both("pensionType"),
  osiguranje_osnov: both("insuranceBasis"),
  broj_licne_karte: both("idCardNumber"),
  broj_dosijea: both("dossierNumber"),
  hitni_kontakt: { social: ["emergency"], detailed: ["c0-em"] },
  dijagnoza: { detailed: ["diagnosis"] },
  placa_smestaj_tekst: both("payer"),
  datum_zahteva: { detailed: ["requestDate"] },
  // Podnosilac: izbor ko podnosi, pa podaci srodnika (kod korisnika — njegovi podaci)
  podnosilac: { detailed: ["ap-kind", "ap-name"] },
  podnosilac_izbor: { detailed: ["ap-kind"] },
  podnosilac_lk: { detailed: ["ap-kind", "ap-lk", "idCardNumber"] },
  podnosilac_adresa: { detailed: ["ap-kind", "ap-address", "address"] },
  // Obveznik: drugo lice (ob-*) ili isti kao podnosilac (ap-*)
  obveznik: { detailed: ["ob-name", "ap-name"] },
  obveznik_jmbg: { detailed: ["ob-jmbg", "ap-jmbg"] },
  obveznik_lk: { detailed: ["ob-lk", "ap-lk"] },
  obveznik_adresa: { detailed: ["ob-address", "ap-address"] },
  obveznik_telefon: { detailed: ["ob-phone", "ap-phone"] },
  cena_eur: { detailed: ["price"] },
  soba_1: { detailed: ["roomType"] },
  kat_1: { detailed: ["cat-1"] },
  prestanak_1: { detailed: ["dischargeReason"] },
  datum_otpusta: { detailed: ["dischargeDate"] },
  // Provera popunjenosti kartona ("Nedostaje" na kartonu)
  lbo: both("healthInsuranceNumber"),
  osnov_smestaja: { detailed: ["placementBasis"] },
  poslovna_sposobnost: both("legalCapacity"),
  kontakti: { social: ["add-contact"], detailed: ["add-contact"] },
  zaduzeni: { detailed: ["assignedStaff"] },
  an_mobility: { social: ["sh-mobility"] },
  an_selfCare: { social: ["sh-selfCare"] },
  an_communication: { social: ["sh-communication"] },
  an_family: { social: ["sh-family"] },
  an_reasons: { social: ["sh-reasons"] },
  an_commission: { social: ["sh-commission"] },
};

/**
 * Kartica na kojoj se dopunjuje podatak: socijalno-anamnestički podaci (DS-2) uvek kad je polje tamo —
 * kartica "Prijem i ugovor" ima samo ono čega u DS-2 nema; bez podatka — kartica obrasca.
 */
export function tabFor(form: Pick<SocialForm, "profileTab">, key?: string): ProfileTab {
  const t = key ? FIELD_TARGETS[key] : undefined;
  if (t?.social) return "social";
  if (t?.detailed) return "detailed";
  return form.profileTab ?? "detailed";
}

const fieldEl = (root: ParentNode, id: string) =>
  [...root.querySelectorAll<HTMLElement>("[id]")].find((el) => el.id.slice(el.id.indexOf("-") + 1) === id && !el.closest("[hidden]"));

const isEmpty = (el: HTMLElement) => {
  if (el instanceof HTMLInputElement && el.type === "checkbox") return !el.checked;
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) return !el.value.trim();
  return true;
};

const FLASH = ["ring-4", "ring-warning-300", "dark:ring-warning-500/40", "rounded-lg"];

/**
 * Skrol do polja, fokus i kratko narandžasto isticanje. Vraća false ako polja nema na ekranu
 * (npr. podatak koji zavisi od izbora koji još nije napravljen).
 */
export function focusField(root: ParentNode | null | undefined, key: string, tab: ProfileTab): boolean {
  if (!root) return false;
  const ids = FIELD_TARGETS[key]?.[tab] ?? [];
  const found = ids.map((id) => fieldEl(root, id)).filter((el): el is HTMLElement => !!el);
  const el = found.find(isEmpty) ?? found[0];
  if (!el) return false;
  el.scrollIntoView?.({ block: "center", behavior: "smooth" });
  el.focus({ preventScroll: true });
  // Ističe se ceo red polja (oznaka + unos), ako postoji
  const box = (el.closest("[data-field]") as HTMLElement | null) ?? el;
  box.classList.add(...FLASH);
  window.setTimeout(() => box.classList.remove(...FLASH), 2400);
  return true;
}
