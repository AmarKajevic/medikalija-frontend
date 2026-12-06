// NBS IPS QR (plaćanje skeniranjem): format polja, broj računa i kontrolni broj.
import { describe, expect, it } from "vitest";
import { buildIpsQr, ipsAmount, isValidAccount, normalizeAccount } from "./ipsQr";

// Primer računa iz NBS uputstva (JP EPS): 845-0000000404849-87
const VALID = "845-404849-87";

describe("IPS QR", () => {
  it("broj računa: 18 cifara, srednji deo dopunjen nulama", () => {
    expect(normalizeAccount(VALID)).toBe("845000000040484987");
    expect(normalizeAccount("845-0000000404849-87")).toBe("845000000040484987");
    expect(normalizeAccount("845000000040484987")).toBe("845000000040484987");
    expect(normalizeAccount("84-5-1")).toBeNull();
    expect(normalizeAccount("")).toBeNull();
  });

  it("kontrolni broj (MOD 97)", () => {
    expect(isValidAccount("845000000040484987")).toBe(true);
    expect(isValidAccount("845000000040484988")).toBe(false);
  });

  it("iznos sa decimalnim zarezom i dve decimale", () => {
    expect(ipsAmount(121790)).toBe("121790,00");
    expect(ipsAmount(3596.125)).toBe("3596,13");
  });

  it("sastavlja kod tačno po redosledu polja, bez | u vrednostima i na kraju", () => {
    const r = buildIpsQr({ account: VALID, name: "Dom | Sunce", place: "Novi Sad", amountRSD: 121790.5, code: "221", purpose: "Smeštaj Milica Jovanović za decembar 2026" });
    expect(r).toEqual({ ok: true, text: "K:PR|V:01|C:1|R:845000000040484987|N:Dom Sunce\r\nNovi Sad|I:RSD121790,50|SF:221|S:Smeštaj Milica Jovanović za decemba" });
    if (r.ok) expect(r.text.endsWith("|")).toBe(false);
  });

  it("jasan razlog kad kod ne može da se napravi", () => {
    expect(buildIpsQr({ account: "", name: "Dom", amountRSD: 1, code: "221" })).toMatchObject({ ok: false });
    expect(buildIpsQr({ account: "845-404849-88", name: "Dom", amountRSD: 1, code: "221" })).toMatchObject({ ok: false, reason: expect.stringContaining("kontrolni") });
    expect(buildIpsQr({ account: VALID, name: "Dom", amountRSD: 0, code: "221" })).toMatchObject({ ok: false });
    expect(buildIpsQr({ account: VALID, name: "Dom", amountRSD: 5, code: "22" })).toMatchObject({ ok: false });
  });
});
