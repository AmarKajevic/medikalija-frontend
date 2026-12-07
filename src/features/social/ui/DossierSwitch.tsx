import type { ReactNode } from "react";
import { LuClipboardList, LuUserPlus } from "react-icons/lu";
import { ACCENTS, type Accent } from "@shared/ui/accent";

export type DossierPart = "admission" | "assessment";

const PARTS: Array<{ value: DossierPart; label: string; hint: string; icon: ReactNode; accent: Accent }> = [
  { value: "admission", label: "Prijem korisnika", hint: "Zahtev, odluka, izjave, saglasnosti i ugovor", icon: <LuUserPlus className="h-5 w-5" />, accent: "blue" },
  { value: "assessment", label: "Stručni postupak", hint: "Procene, plan, praćenje i prestanak smeštaja", icon: <LuClipboardList className="h-5 w-5" />, accent: "orange" },
];

// Dosije korisnika: dva velika dugmeta — dokumenta za prijem i dokumenta procene.
// Plava i narandžasta se razlikuju i kod daltonizma; uz boju su ikonica i naziv.
export default function DossierSwitch({ value, onChange }: { value: DossierPart; onChange: (v: DossierPart) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" role="tablist" aria-label="Dosije">
      {PARTS.map((p) => {
        const a = ACCENTS[p.accent];
        const on = value === p.value;
        return (
          <button
            key={p.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(p.value)}
            className={`flex items-center gap-3 rounded-xl px-4 py-3.5 text-left transition focus:outline-hidden focus-visible:ring-3 ${
              on ? `${a.solid} shadow-theme-sm` : `bg-white ring-1 ring-inset ${a.ring} ${a.hover} dark:bg-gray-900`
            }`}
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${on ? "bg-white/20 text-white" : `${a.soft} ${a.text}`}`}>{p.icon}</span>
            <span className="min-w-0">
              <span className={`block text-base font-semibold ${on ? "text-white" : a.text}`}>{p.label}</span>
              <span className={`block text-xs ${on ? "text-white/85" : "text-gray-500 dark:text-gray-400"}`}>{p.hint}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
