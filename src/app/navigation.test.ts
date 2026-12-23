import { describe, expect, it } from "vitest";
import { isActive, isFolded, navigationFor } from "./navigation";
import { isManager, paths } from "./paths";
import { stockStatus } from "@features/inventory/model";
import { eventColorClass, normalizeEventColor } from "@features/calendar/colors";

const labels = (role: string) => navigationFor(role).flatMap((g) => g.items.map((i) => i.label));

describe("navigacija po ulogama", () => {
  it("sestra vidi samo stranice kojima ima pristup", () => {
    expect(labels("nurse")).toEqual(["Početna", "Korisnici", "Rad doktora", "Kalendar", "Lekarski izveštaji", "Potrošni materijali"]);
  });

  it("negovateljica: korisnici (unos nege na profilu) i kalendar, bez zaliha i lekova", () => {
    expect(labels("caregiver")).toEqual(["Početna", "Korisnici", "Kalendar"]);
  });

  it("doktor: pacijenti, kalendar i lekarski izveštaji, bez zaliha i nege", () => {
    expect(labels("doctor")).toEqual(["Početna", "Korisnici", "Kalendar", "Lekarski izveštaji", "Socijalni karton"]);
  });

  it("socijalni radnik: pacijenti, kalendar, socijalni karton i dodatne usluge", () => {
    expect(labels("social-worker")).toEqual(["Početna", "Korisnici", "Kalendar", "Socijalni karton", "Dodatne usluge"]);
  });

  it("perionica, higijenski paket i dodatna fizikalna su jedna stavka (kartice), vide je admin i socijalni radnik", () => {
    expect(labels("admin")).toContain("Dodatne usluge");
    expect(labels("nurse")).not.toContain("Dodatne usluge");
    for (const old of ["Usluge perionice veša", "Higijenski paket", "Dodatne fizikalne terapije"]) expect(labels("admin")).not.toContain(old);
    const item = navigationFor("admin").flatMap((g) => g.items).find((i) => i.label === "Dodatne usluge")!;
    for (const path of [paths.laundry, paths.hygiene, paths.physioExtras]) expect(isActive(item, path)).toBe(true);
    expect(isActive(item, paths.patients)).toBe(false);
  });

  it("porodične zalihe nisu u meniju: vode se na profilu korisnika", () => {
    for (const role of ["admin", "main-nurse", "nurse"]) expect(labels(role)).not.toContain("Porodične zalihe");
  });

  it("velike grupe šifarnika su podrazumevano skupljene, a izbor korisnika se poštuje", () => {
    const groups = navigationFor("admin");
    const folded = (folds: Record<string, boolean> = {}) => groups.filter((g) => isFolded(g, folds)).map((g) => g.label);
    expect(groups.map((g) => g.label)).toEqual([undefined, "Službe", "Zalihe", "Šifarnici", "Tim"]);
    // Šifarnici imaju dve stavke (Kombinacije, Šabloni i cene) — ostaju otvoreni
    expect(folded()).toEqual(["Zalihe", "Tim"]);
    expect(folded({ Tim: false, Službe: true })).toEqual(["Službe", "Zalihe"]);
    // Sestra ima jednu stavku u zalihama — ne skuplja se
    expect(navigationFor("nurse").filter((g) => isFolded(g, {}))).toEqual([]);
  });

  it("uprava vidi sve, uključujući lekove, rezervu i osoblje", () => {
    for (const role of ["admin", "main-nurse"]) {
      expect(labels(role)).toEqual(expect.arrayContaining(["Lekovi", "Rezerva lekova", "Osoblje", "Kombinacije", "Šabloni i cene", "Kalendar"]));
    }
  });

  it("odobravanje unosa i šablone i cene vidi samo uprava", () => {
    expect(labels("nurse")).not.toContain("Za odobrenje");
    expect(labels("nurse")).not.toContain("Šabloni i cene");
    expect(labels("main-nurse")).toEqual(expect.arrayContaining(["Za odobrenje", "Šabloni i cene", "Dnevnik nege"]));
    // Unos nege više nije posebna stranica (unosi se na profilu korisnika)
    expect(labels("main-nurse")).not.toContain("Unos nege");
    expect(labels("nurse")).not.toContain("Dnevnik nege");
  });

  it("šabloni i cenovnici su jedna stavka menija umesto šest", () => {
    for (const old of ["Šabloni dijagnoza", "Usluge nege", "Cene smeštaja", "Cene fizikalne terapije", "Stručne usluge", "Drugi troškovi"]) {
      expect(labels("admin")).not.toContain(old);
    }
    expect(labels("admin").filter((l) => l === "Šabloni i cene")).toHaveLength(1);
    expect(paths.physioPrices).toBe("/templates/physio");
  });

  it("sve cene su u Šabloni i cene; kombinacije su jedna stavka", () => {
    for (const old of ["Analize", "Kombinacije analiza", "Kombinacije stavki"]) {
      expect(labels("admin")).not.toContain(old);
      expect(labels("main-nurse")).not.toContain(old);
    }
    expect(labels("admin").filter((l) => l === "Kombinacije")).toHaveLength(1);
    const admin = navigationFor("admin").flatMap((g) => g.items).find((i) => i.label === "Kombinacije")!;
    expect(isActive(admin, paths.bundles) && isActive(admin, paths.combinations)).toBe(true);
    const nurse = navigationFor("main-nurse").flatMap((g) => g.items).find((i) => i.label === "Kombinacije")!;
    expect(nurse.to).toBe(paths.combinations);
    expect(paths.analyses).toBe("/templates/analyses");
  });

  it("podešavanja ustanove vidi samo direktor", () => {
    expect(labels("admin")).toContain("Podešavanja");
    expect(labels("main-nurse")).not.toContain("Podešavanja");
  });

  it("nepoznata uloga ne dobija ništa", () => {
    expect(navigationFor("Kitchen")).toEqual([]);
    expect(navigationFor(undefined)).toEqual([]);
  });

  it("prazne grupe se ne prikazuju", () => {
    expect(navigationFor("nurse").map((g) => g.label)).toEqual([undefined, "Službe", "Zalihe"]);
  });
});

describe("putanje i uloge", () => {
  it("putanje sa parametrom", () => {
    expect(paths.patient("abc")).toBe("/patients/abc");
    expect(paths.patientSpecifications("abc")).toBe("/patients/abc/specifications");
  });

  it("uprava = admin i glavna sestra", () => {
    expect(isManager("admin")).toBe(true);
    expect(isManager("main-nurse")).toBe(true);
    expect(isManager("nurse")).toBe(false);
    expect(isManager(undefined)).toBe(false);
  });
});

describe("pomoćne funkcije domena", () => {
  it("status zalihe", () => {
    expect(stockStatus(0)).toBe("out");
    expect(stockStatus(-1)).toBe("out");
    expect(stockStatus(10)).toBe("low");
    expect(stockStatus(11)).toBe("ok");
  });

  it("boje događaja: stari engleski ključevi daju istu boju kao novi", () => {
    expect(normalizeEventColor("Danger")).toBe("crvena");
    expect(eventColorClass("Danger")).toBe(eventColorClass("crvena"));
    expect(normalizeEventColor("nepoznato")).toBe("zelena");
  });
});
