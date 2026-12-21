// NBS IPS QR kod za plaćanje (oznaka "PR" — štampan na računu): skeniranjem u aplikaciji banke
// popunjava se nalog za plaćanje. Polja se odvajaju znakom "|", bez "|" na kraju:
//   K:PR|V:01|C:1|R:<18 cifara>|N:<primalac>|I:RSD<iznos>|SF:<šifra>|S:<svrha>
// Uz kod se štampa oznaka "NBS IPS QR". Proveriti u NBS validatoru: https://ips.nbs.rs/qr-validacija-generisanje

/** Broj računa u obliku od 18 cifara: banka (3) + broj (13, dopunjen nulama sleva) + kontrolni (2) */
export function normalizeAccount(input: string): string | null {
  const raw = (input ?? "").trim();
  if (!raw) return null;
  const parts = raw.split(/[-\s]+/).filter(Boolean);
  let digits: string;
  if (parts.length === 3) {
    const [bank, middle, check] = parts as [string, string, string];
    if (!/^\d{3}$/.test(bank) || !/^\d{1,13}$/.test(middle) || !/^\d{2}$/.test(check)) return null;
    digits = bank + middle.padStart(13, "0") + check;
  } else {
    digits = raw.replace(/[-\s]/g, "");
  }
  return /^\d{18}$/.test(digits) ? digits : null;
}

/** Kontrolni broj računa (ISO 7064, MOD 97-10): poslednje dve cifre = 98 − (prvih 16 · 100) mod 97 */
export function isValidAccount(account18: string): boolean {
  if (!/^\d{18}$/.test(account18)) return false;
  let rem = 0;
  for (const ch of account18.slice(0, 16) + "00") rem = (rem * 10 + Number(ch)) % 97;
  return 98 - rem === Number(account18.slice(16));
}

/** Iznos kao u IPS QR: cifre, decimalni zarez, dve decimale, bez tačaka za hiljade (12345,67) */
export const ipsAmount = (value: number) => (Math.round(value * 100) / 100).toFixed(2).replace(".", ",");

// Ćirilica → srpska latinica (NBS validator ne prima ćirilicu u N i S: "Neispravan format elementa")
const CYR: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", ђ: "đ", е: "e", ж: "ž", з: "z", и: "i", ј: "j", к: "k", л: "l", љ: "lj", м: "m",
  н: "n", њ: "nj", о: "o", п: "p", р: "r", с: "s", т: "t", ћ: "ć", у: "u", ф: "f", х: "h", ц: "c", ч: "č", џ: "dž", ш: "š",
};
const latin = (s: string) =>
  s.replace(/[\u0400-\u04FF]/g, (ch) => {
    const lower = ch.toLowerCase();
    const out = CYR[lower];
    if (out === undefined) return "";
    if (ch === lower) return out;
    // Velika slova: Љ u "ЉУБА" → "LJ", u "Љуба" → "Lj" (sledeće slovo odlučuje)
    return out.length > 1 ? out[0]!.toUpperCase() + out.slice(1) : out.toUpperCase();
  });
const fixUpperDigraphs = (s: string) => s.replace(/(Lj|Nj|Dž)(?=[A-ZČĆŽŠĐ])/g, (d) => d.toUpperCase());

// Znakovi koje NBS dozvoljava ("ans"): slova srpske latinice, cifre, razmak i specijalni znakovi iz tabele propisa
const ALLOWED = /[A-Za-z0-9ČĆŽŠĐčćžšđ !"#$%&'()*+,\-./:;<=>?@[\]^_`{}~„“”‘’]/;
const SIMILAR: Record<string, string> = { "–": "-", "—": "-", "‒": "-", "−": "-", "«": '"', "»": '"', "…": "...", "´": "'", "\u00a0": " ", "№": "br.", Ø: "O", ø: "o", ß: "ss", Æ: "AE", æ: "ae", Œ: "OE", œ: "oe", Ł: "L", ł: "l" };

// Slovo sa akcentom koje nije u srpskoj latinici (é, ü, ő…) → osnovno slovo; ostalo se izostavlja
const stripMark = (ch: string) => {
  const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return [...base].every((x) => ALLOWED.test(x)) ? base : "";
};

/** Tekst za polja N i S: latinica, samo dozvoljeni znakovi, jedan razmak između reči; bez "|" i novih redova */
export function ipsText(input: string): string {
  let out = "";
  for (const ch of fixUpperDigraphs(latin(input.normalize("NFC")))) {
    const c = SIMILAR[ch] ?? ch;
    out += /\s/.test(c) ? " " : [...c].map((x) => (ALLOWED.test(x) ? x : stripMark(x))).join("");
  }
  return out.replace(/\s+/g, " ").trim();
}

const clean = ipsText;

export interface IpsQrInput {
  account: string;
  /** Naziv primaoca; mesto ide u drugi red (ukupno najviše 70 znakova) */
  name: string;
  place?: string;
  amountRSD: number;
  /** Šifra plaćanja, tri cifre (npr. 221) */
  code: string;
  /** Svrha plaćanja (skraćuje se na 35 znakova) */
  purpose?: string;
}

export type IpsQrResult = { ok: true; text: string } | { ok: false; reason: string };

export function buildIpsQr(input: IpsQrInput): IpsQrResult {
  const account = normalizeAccount(input.account);
  if (!account) return { ok: false, reason: "Tekući račun ustanove nije upisan ili nije u obliku 160-0000000123456-78." };
  if (!isValidAccount(account)) return { ok: false, reason: "Tekući račun ustanove nije ispravan (kontrolni broj se ne slaže)." };
  if (!(input.amountRSD > 0)) return { ok: false, reason: "Iznos za uplatu mora biti veći od nule." };
  if (!/^[12]\d{2}$/.test(input.code)) return { ok: false, reason: "Šifra plaćanja mora imati tri cifre i počinjati sa 1 ili 2 (npr. 221)." };
  if (ipsAmount(input.amountRSD).length > 15) return { ok: false, reason: "Iznos je prevelik za QR kod." };
  const name = clean(input.name);
  if (!name) return { ok: false, reason: "Naziv ustanove nije upisan." };
  const place = clean(input.place ?? "");
  // Najviše 70 znakova; red adrese se izostavlja ako ne staje
  const n = place && name.length + 2 + place.length <= 70 ? `${name}\r\n${place}` : name.slice(0, 70).trim();
  const fields = ["K:PR", "V:01", "C:1", `R:${account}`, `N:${n}`, `I:RSD${ipsAmount(input.amountRSD)}`, `SF:${input.code}`];
  const purpose = clean(input.purpose ?? "").slice(0, 35).trim();
  if (purpose) fields.push(`S:${purpose}`);
  return { ok: true, text: fields.join("|") };
}
