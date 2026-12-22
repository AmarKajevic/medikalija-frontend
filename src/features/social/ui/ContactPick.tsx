import { LuCheck, LuUserRound } from "react-icons/lu";
import type { SocialContact } from "@features/social/dossier";

interface Props {
  contacts: SocialContact[];
  /** Ime lica koje je već upisano (označava izabrani kontakt) */
  current: string;
  onPick: (contact: SocialContact) => void;
  /** Za čitače ekrana: za koga se bira (npr. "podnosilac zahteva") */
  role: string;
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase("sr") === b.trim().toLocaleLowerCase("sr");

// Isto lice se ne kuca dvaput: srodnik iz "Porodica i kontakti" jednim klikom postaje podnosilac,
// obveznik, staratelj, osoba od poverenja ili poverenik (prepisuju se ime, srodstvo, telefon, adresa).
export default function ContactPick({ contacts, current, onPick, role }: Props) {
  const named = contacts.filter((c) => c.name.trim());
  if (!named.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 sm:col-span-full">
      <span>Isto lice kao u kontaktima:</span>
      {named.map((c, i) => {
        const on = !!current.trim() && same(c.name, current);
        return (
          <button
            key={c._id ?? i}
            type="button"
            onClick={() => onPick(c)}
            aria-pressed={on}
            aria-label={`${c.name}${c.relation ? ` (${c.relation})` : ""} — upiši kao: ${role}`}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ring-1 ring-inset transition focus:outline-hidden focus-visible:ring-2 ${
              on
                ? "bg-success-50 text-success-700 ring-success-200 dark:bg-success-500/10 dark:text-success-400 dark:ring-success-500/30"
                : "bg-white text-gray-700 ring-gray-200 hover:bg-gray-50 dark:bg-white/[0.03] dark:text-gray-300 dark:ring-gray-700"
            }`}
          >
            {on ? <LuCheck className="h-3.5 w-3.5" /> : <LuUserRound className="h-3.5 w-3.5" />}
            {c.name}
            {c.relation && <span className="font-normal text-gray-400">({c.relation})</span>}
          </button>
        );
      })}
    </div>
  );
}
