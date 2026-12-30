import type { BadgeColor } from "@shared/ui/badge/Badge";

/** Rok specifikacije: tekst i boja oznake (isteklo / danas / još N dana) */
export const deadlineLabel = (daysLeft: number): { label: string; color: BadgeColor } => {
  if (daysLeft < 0) return { label: `Isteklo pre ${-daysLeft} ${-daysLeft === 1 ? "dan" : "dana"}`, color: "error" };
  if (daysLeft === 0) return { label: "Ističe danas", color: "error" };
  if (daysLeft <= 2) return { label: `Još ${daysLeft} ${daysLeft === 1 ? "dan" : "dana"}`, color: "warning" };
  return { label: `Još ${daysLeft} dana`, color: "info" };
};
