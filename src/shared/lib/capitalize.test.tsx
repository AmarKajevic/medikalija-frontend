// Karton socijalnog radnika: tekst sam počinje velikim slovom (osim e-pošte, telefona, broja dosijea).
import { describe, expect, it } from "vitest";
import { useState } from "react";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../test/render";
import { capitalizeFirst, capitalizeOnInput } from "./capitalize";

function Form() {
  const [v, setV] = useState({ city: "", note: "", email: "", phone: "", dossier: "" });
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (e: { target: { value: string } }) => setV((c) => ({ ...c, [k]: e.target.value })) });
  return (
    <div onChangeCapture={capitalizeOnInput}>
      <input aria-label="Mesto" {...bind("city")} />
      <textarea aria-label="Napomena" {...bind("note")} />
      <input aria-label="E-pošta" type="email" {...bind("email")} />
      <input aria-label="Telefon" inputMode="tel" {...bind("phone")} />
      <div data-no-capitalize>
        <input aria-label="Broj dosijea" {...bind("dossier")} />
      </div>
    </div>
  );
}

describe("veliko početno slovo u kartonu", () => {
  it("capitalizeFirst", () => {
    expect(capitalizeFirst("čačak")).toBe("Čačak");
    expect(capitalizeFirst("")).toBe("");
  });

  it("polja sama počinju velikim slovom, a e-pošta, telefon i broj dosijea ostaju kako su ukucani", async () => {
    const { user } = renderWithProviders(<Form />);
    await user.type(screen.getByLabelText("Mesto"), "beograd");
    await user.type(screen.getByLabelText("Napomena"), "šetnja svaki dan");
    await user.type(screen.getByLabelText("E-pošta"), "ana@mail.rs");
    await user.type(screen.getByLabelText("Telefon"), "060123");
    await user.type(screen.getByLabelText("Broj dosijea"), "a-12");
    expect(screen.getByLabelText("Mesto")).toHaveValue("Beograd");
    expect(screen.getByLabelText("Napomena")).toHaveValue("Šetnja svaki dan");
    expect(screen.getByLabelText("E-pošta")).toHaveValue("ana@mail.rs");
    expect(screen.getByLabelText("Telefon")).toHaveValue("060123");
    expect(screen.getByLabelText("Broj dosijea")).toHaveValue("a-12");
  });
});
