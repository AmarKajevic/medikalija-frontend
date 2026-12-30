import { formatDay } from "@shared/lib/calendarDay";
import { escapeHtml, printHtml } from "@shared/lib/printHtml";

/** Sadržaj higijenskog paketa doma (štampa se uz paket); količine kako ih vodi dom */
export const HYGIENE_PACKAGE_CONTENTS: { item: string; qty: string }[] = [
  { item: "Talk", qty: "" },
  { item: "Alkohol", qty: "1 l" },
  { item: "Krema/mast za negu kože", qty: "" },
  { item: "Sapun", qty: "" },
  { item: "Šampon", qty: "" },
  { item: "Toalet papir", qty: "2#" },
  { item: "Ubrus", qty: "2#" },
  { item: "Vlažne maramice", qty: "2#" },
  { item: "Pasta za brijanje (za muškarce)", qty: "" },
  { item: "Jednokratni brijač", qty: "4 kom" },
  { item: "Rukavice (latex)", qty: "3#" },
];

/** Štampa spisak sadržaja paketa; uz ime korisnika (ako je poznato) i datum, sa mestom za potpis */
export function printHygienePackage(patientName?: string, date: string = new Date().toISOString()) {
  const rows = HYGIENE_PACKAGE_CONTENTS.map((r, i) => `<tr><td>${i + 1}.</td><td>${escapeHtml(r.item)}</td><td class="qty">${escapeHtml(r.qty)}</td><td class="ok"></td></tr>`).join("");
  printHtml(
    `Higijenski paket${patientName ? ` — ${patientName}` : ""}`,
    `<h1>Higijenski paket</h1>
     <p class="meta">${patientName ? `Korisnik: <strong>${escapeHtml(patientName)}</strong> · ` : "Korisnik: ______________________ · "}Datum: ${formatDay(date)}</p>
     <table><thead><tr><th>#</th><th>Sadržaj paketa</th><th>Količina</th><th>✓</th></tr></thead><tbody>${rows}</tbody></table>
     <div class="sign"><span>Paket pripremio</span><span>Paket primio</span></div>`
  );
}
