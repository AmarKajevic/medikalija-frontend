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

const clean = (s: string) => s.replace(/\|/g, " ").replace(/\s+/g, " ").trim();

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
  if (!/^\d{3}$/.test(input.code)) return { ok: false, reason: "Šifra plaćanja mora imati tri cifre." };
  const name = clean(input.name);
  if (!name) return { ok: false, reason: "Naziv ustanove nije upisan." };
  const place = clean(input.place ?? "");
  // Najviše 70 znakova; red adrese se izostavlja ako ne staje
  const n = place && name.length + 2 + place.length <= 70 ? `${name}\r\n${place}` : name.slice(0, 70);
  const fields = ["K:PR", "V:01", "C:1", `R:${account}`, `N:${n}`, `I:RSD${ipsAmount(input.amountRSD)}`, `SF:${input.code}`];
  const purpose = clean(input.purpose ?? "").slice(0, 35).trim();
  if (purpose) fields.push(`S:${purpose}`);
  return { ok: true, text: fields.join("|") };
}
