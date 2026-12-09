import type { ReactNode } from "react";
import { LuBriefcaseMedical, LuFlaskConical, LuPackage, LuPill, LuReceipt } from "react-icons/lu";
import type { BundleKind } from "../model";

// Iste boje i ikone kao dugmad u panelu "Dodaj u specifikaciju"
const KIND_ICON: Record<BundleKind, { icon: ReactNode; tone: string }> = {
  medicine: { icon: <LuPill />, tone: "bg-error-50 text-error-600 dark:bg-error-500/15 dark:text-error-400" },
  article: { icon: <LuPackage />, tone: "bg-orange-100 text-orange-500 dark:bg-orange-500/15 dark:text-orange-300" },
  analysis: { icon: <LuFlaskConical />, tone: "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300" },
  professional: { icon: <LuBriefcaseMedical />, tone: "bg-blue-light-50 text-blue-light-600 dark:bg-blue-light-500/15 dark:text-blue-light-400" },
  extra: { icon: <LuReceipt />, tone: "bg-success-50 text-success-600 dark:bg-success-500/15 dark:text-success-400" },
};

export default function BundleKindIcon({ kind, size = "md" }: { kind: BundleKind; size?: "sm" | "md" }) {
  const k = KIND_ICON[kind];
  const box = size === "sm" ? "h-6 w-6 text-xs" : "h-8 w-8 text-sm";
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-md ${box} ${k.tone}`}>
      {k.icon}
    </span>
  );
}
