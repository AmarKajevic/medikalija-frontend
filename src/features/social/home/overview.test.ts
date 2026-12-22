// Početna socijalnog radnika: faze prijema (za "Sledeći korak").
import { describe, expect, it } from "vitest";
import { admissionPhases, type OverviewRow } from "./overview";

const row = (patch: Partial<OverviewRow> = {}): OverviewRow => ({ patientId: "p1", filled: [], flags: {}, activities: 0, documents: [], ...patch });
const today = new Date();
const day = (offset: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).toISOString();

describe("faze prijema", () => {
  it("prazan dosije je u fazi zahteva; završene faze se preskaču redom", () => {
    expect(admissionPhases(row()).current).toBe("request");
    const r = row({ filled: ["datum_zahteva", "podnosilac"], documents: [{ type: "intake", status: "final", date: day(-2) }] });
    expect(admissionPhases(r).done).toMatchObject({ request: true, intake: true, contract: false });
    expect(admissionPhases(r).current).toBe("contract");
    // Nacrt procene nije završena faza
    expect(admissionPhases(row({ documents: [{ type: "assessment", status: "draft", date: day(-1) }] })).done.assessment).toBe(false);
  });

  it("ugovor je završen kad su svi podaci za ugovor uneti (bez obveznika kad korisnik potpisuje sam)", () => {
    const r = row({ filled: ["jmbg", "broj_licne_karte", "adresa", "cena_eur"], flags: { podnosilac_korisnik: true, soba_1: true, kat_1: true } });
    expect(admissionPhases(r).done.contract).toBe(true);
  });
});
