// Premeštanje prevlačenjem: delovi levo/desno/iznad/ispod, širine se slažu same; elementi u delu.
import { describe, expect, it } from "vitest";
import { DEFAULT_SPEC_TEMPLATE, SPEC_PRESETS, applyPreset, columnRows, layoutRows, type SpecSection } from "./specTemplate";
import { defaultParts } from "./parts";
import { hideBlock, ownRow, placeBlock, placePart, setShare, showBlock } from "./layoutOps";

const rows = (sections: SpecSection[]) => layoutRows(sections.filter((s) => s.enabled)).map((r) => r.map((s) => `${s.key}:${s.width}`).join(" "));
const base = DEFAULT_SPEC_TEMPLATE.sections;
const last = (a: string[]) => a[a.length - 1]; // zaglavlje ⅔ + QR ⅓, pa ostalo jedno ispod drugog

describe("placeBlock", () => {
  it("desno od dela: oba dela dele red pola-pola; red iz kog je otišao se raširi", () => {
    const out = placeBlock(base, "qr", "patient", "right");
    expect(rows(out).slice(0, 2)).toEqual(["header:full", "patient:half qr:half"]);
  });

  it("treći deo u redu: po trećina; četvrti ide u svoj red ispod", () => {
    let out = placeBlock(base, "note", "header", "left");
    expect(rows(out)[0]).toBe("note:third header:third qr:third");
    out = placeBlock(out, "payment", "header", "right");
    expect(rows(out).slice(0, 2)).toEqual(["note:third header:third qr:third", "payment:full"]);
  });

  it("iznad i ispod: deo dobija ceo red", () => {
    const out = placeBlock(base, "totals", "header", "top");
    expect(rows(out).slice(0, 2)).toEqual(["totals:full", "header:twoThirds qr:third"]);
    const down = placeBlock(base, "header", "payment", "bottom");
    expect(last(rows(down))).toBe("header:full");
    expect(rows(down)[0]).toBe("qr:full");
  });

  it("odnos širina, svoj red, sakrivanje i vraćanje", () => {
    expect(rows(setShare(base, "qr", "equal"))[0]).toBe("header:half qr:half");
    expect(rows(setShare(base, "qr", "wide"))[0]).toBe("header:third qr:twoThirds");
    expect(rows(ownRow(base, "qr")).slice(0, 2)).toEqual(["header:full", "qr:full"]);
    const hidden = hideBlock(base, "qr");
    expect(rows(hidden)[0]).toBe("header:full");
    expect(hidden.find((s) => s.key === "qr")!.enabled).toBe(false);
    expect(last(rows(showBlock(hidden, "qr")))).toBe("qr:full");
  });
});

describe("placePart", () => {
  const header = defaultParts("header");
  const line = (parts: ReturnType<typeof defaultParts>) => {
    const out: string[] = [];
    for (const p of parts) {
      if (p.inline && out.length) out[out.length - 1] += ` · ${p.key}`;
      else out.push(p.key);
    }
    return out;
  };

  it("iznad/ispod pravi poseban red; levo/desno spaja u isti red", () => {
    expect(line(header).slice(0, 4)).toEqual(["logo", "name", "subtitle", "address · city · pib · mb · activity · phone · email · web"]);
    const a = placePart("header", header, "pib", "name", "top");
    expect(line(a).slice(0, 3)).toEqual(["logo", "pib", "name"]);
    const b = placePart("header", header, "phone", "name", "right");
    expect(line(b)[1]).toBe("name · phone");
    // Prvi u redu otišao: sledeći postaje početak reda
    const c = placePart("header", header, "address", "logo", "top");
    expect(line(c).slice(0, 4)).toEqual(["address", "logo", "name", "subtitle"]);
    expect(line(c)[4]).toBe("city · pib · mb · activity · phone · email · web");
  });

  it("kolone tabele: samo pre/posle među kolonama, redovi ostaju na mestu", () => {
    const items = defaultParts("items");
    const out = placePart("items", items, "price", "name", "left");
    expect(out.map((p) => p.key)).toEqual(["price", "name", "qty", "total"]);
    expect(placePart("items", items, "price", "total", "top")).toBe(items);
  });
});

describe("columnRows", () => {
  it("deo polovine širine sam u redu ide ispod dela iste širine (uplata ispod napomene, pored obračuna)", () => {
    const compact = applyPreset(DEFAULT_SPEC_TEMPLATE, SPEC_PRESETS.find((p) => p.id === "compact")!);
    const cols = columnRows(compact.sections.filter((s) => s.enabled)).map((row) => row.map((col) => col.map((s) => s.key).join("+")).join(" | "));
    expect(cols).toContain("note+payment | totals");
  });

  it("ne spaja kad se širine ne poklapaju ili je red pun", () => {
    const s = (key: string, width: SpecSection["width"]) => ({ key, width });
    expect(columnRows([s("a", "half"), s("b", "half"), s("c", "third")]).length).toBe(2);
    expect(columnRows([s("a", "half"), s("b", "half"), s("c", "half"), s("d", "half")]).length).toBe(2);
    expect(columnRows([s("a", "full"), s("b", "full")]).length).toBe(2);
  });
});
