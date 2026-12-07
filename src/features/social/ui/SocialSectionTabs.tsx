import type { ReactNode } from "react";
import { LuFolderOpen, LuIdCard, LuNotebookPen } from "react-icons/lu";
import { ACCENTS, type Accent } from "@shared/ui/accent";

export type SocialSection = "documents" | "profile" | "notes";

const SECTIONS: Array<{ value: SocialSection; label: string; icon: ReactNode; accent: Accent }> = [
  // Prvo karton (podaci korisnika), pa dosije (obrasci i stručni postupak)
  { value: "profile", label: "Karton", icon: <LuIdCard className="h-4 w-4" />, accent: "purple" },
  { value: "documents", label: "Dosije", icon: <LuFolderOpen className="h-4 w-4" />, accent: "blue" },
  { value: "notes", label: "Beleške", icon: <LuNotebookPen className="h-4 w-4" />, accent: "green" },
];

// Traka socijalnog dela profila: svaka sekcija ima svoju boju (paleta koju razlikuju i daltonisti)
// i ikonicu; izabrana je puno obojena.
export default function SocialSectionTabs({ value, onChange }: { value: SocialSection; onChange: (v: SocialSection) => void }) {
  return (
    <div role="tablist" aria-label="Socijalni rad" className="grid grid-cols-3 gap-2 rounded-xl bg-gray-100 p-1.5 dark:bg-white/[0.04]">
      {SECTIONS.map((s) => {
        const a = ACCENTS[s.accent];
        const on = value === s.value;
        return (
          <button
            key={s.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(s.value)}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-hidden focus-visible:ring-3 ${
              on ? `${a.solid} shadow-theme-xs` : `bg-white ${a.text} ${a.hover} dark:bg-gray-900`
            }`}
          >
            {s.icon}
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
