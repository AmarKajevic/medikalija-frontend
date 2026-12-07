import { createContext, useContext } from "react";

/** "regular" = redovni periodi; "nonstandard" = vanstandardni period (posebno dugme) */
export type SpecificationMode = "regular" | "nonstandard";

export interface DockApi {
  /** Otvara specifikaciju pacijenta (i pamti je kao specifikaciju u toku) */
  openSpecification: (patient: { patientId: string; patientName: string; mode?: SpecificationMode }) => void;
}

export const DockContext = createContext<DockApi | null>(null);

/** Specifikacija u toku (vidi SpecificationDockProvider) */
export function useSpecificationDock(): DockApi {
  const ctx = useContext(DockContext);
  if (!ctx) throw new Error("useSpecificationDock mora biti unutar SpecificationDockProvider-a");
  return ctx;
}
