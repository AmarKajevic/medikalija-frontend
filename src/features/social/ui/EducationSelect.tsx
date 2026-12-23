import { Select } from "@shared/ui/form/controls";
import { EDUCATION_OPTIONS } from "@features/social/dossier";

/** Školska sprema iz liste; stari slobodan unos (koji nije u listi) ostaje kao izbor */
export default function EducationSelect({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const legacy = value && !EDUCATION_OPTIONS.includes(value) ? value : "";
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Nije uneto</option>
      {EDUCATION_OPTIONS.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
      {legacy && <option value={legacy}>{legacy}</option>}
    </Select>
  );
}
