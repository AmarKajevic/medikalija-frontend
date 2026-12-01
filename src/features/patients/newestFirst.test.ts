// Lista korisnika: poslednji dodati prvi, i za stare zapise bez createdAt (vreme iz _id).
import { describe, expect, it } from "vitest";
import { addedAt, newestFirst } from "./hooks/usePatients";

describe("poslednji dodati korisnici prvi", () => {
  it("sortira po createdAt, a stari zapis bez njega po vremenu iz _id", () => {
    const old = { _id: "5f0000000000000000000000", name: "Stari" }; // 2020.
    const mid = { _id: "6a0000000000000000000001", name: "Srednji", createdAt: "2026-10-01T10:00:00.000Z" };
    const fresh = { _id: "6a0000000000000000000002", name: "Novi", createdAt: "2026-11-30T10:00:00.000Z" };
    expect(newestFirst([old, fresh, mid]).map((p) => p.name)).toEqual(["Novi", "Srednji", "Stari"]);
    expect(addedAt(old)).toBe(parseInt("5f000000", 16) * 1000);
  });
});
