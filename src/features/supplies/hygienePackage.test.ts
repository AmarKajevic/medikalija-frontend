// Štampa higijenskog paketa: spisak sadržaja kako ga vodi dom, ime korisnika i mesto za potpis.
import { afterEach, describe, expect, it } from "vitest";
import { HYGIENE_PACKAGE_CONTENTS, printHygienePackage } from "./hygienePackage";

afterEach(() => document.querySelectorAll("iframe").forEach((f) => f.remove()));

describe("higijenski paket — štampa", () => {
  it("spisak sadržaja sa količinama, korisnik i datum", () => {
    printHygienePackage("Milica Jovanović", "2026-12-29T00:00:00.000Z");
    const doc = document.querySelector("iframe")!.contentDocument!;
    const text = doc.body.textContent!;
    expect(doc.title).toBe("Higijenski paket — Milica Jovanović");
    expect(text).toContain("Korisnik: Milica Jovanović");
    expect(text).toContain("29.12.2026");
    for (const r of HYGIENE_PACKAGE_CONTENTS) expect(text).toContain(r.item);
    expect(text).toContain("Toalet papir2#");
    expect(text).toContain("Jednokratni brijač4 kom");
    expect(text).toContain("Paket primio");
  });
});
