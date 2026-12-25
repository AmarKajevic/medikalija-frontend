import type { FormEvent } from "react";

// Karton socijalnog radnika: tekst u poljima uvek počinje velikim slovom, bez ručnog kucanja
// velikog slova. Stavlja se kao onChangeCapture na omotač forme: menja vrednost polja PRE nego
// što je pročita onChange samog polja, pa važi za sva polja odjednom.
// Ne dira e-poštu, telefone, brojeve i polja označena sa data-no-capitalize (npr. broj dosijea).
const SKIP_MODES = new Set(["numeric", "decimal", "tel", "email", "url"]);
const SKIP_TYPES = new Set(["email", "tel", "number", "url", "password"]);
const SKIP_LABEL = /e-?pošt|email|telefon|viber/i;

export const capitalizeFirst = (v: string) => (v ? v.charAt(0).toLocaleUpperCase("sr") + v.slice(1) : v);

export function capitalizeOnInput(e: FormEvent<HTMLElement>) {
  const el = e.target;
  const isArea = el instanceof HTMLTextAreaElement;
  if (!isArea && !(el instanceof HTMLInputElement)) return;
  if (el.readOnly || el.disabled || el.closest("[data-no-capitalize]")) return;
  if (!isArea && (SKIP_TYPES.has(el.type) || !["text", "search", ""].includes(el.type))) return;
  if (SKIP_MODES.has(el.inputMode) || SKIP_LABEL.test(`${el.getAttribute("aria-label") ?? ""} ${el.placeholder}`)) return;
  const next = capitalizeFirst(el.value);
  if (next === el.value) return;
  const { selectionStart, selectionEnd } = el;
  el.value = next;
  if (selectionStart !== null && selectionEnd !== null) el.setSelectionRange(selectionStart, selectionEnd);
}
