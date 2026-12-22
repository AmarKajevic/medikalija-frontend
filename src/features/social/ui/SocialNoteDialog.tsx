import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import Dialog from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Input, Textarea } from "@shared/ui/form/controls";
import DateInput from "@shared/ui/form/DateInput";
import SearchSelect, { SearchOption } from "@shared/ui/combobox/SearchSelect";
import Avatar from "@shared/ui/avatar/Avatar";
import { notify } from "@shared/lib/notify";
import { todayIso } from "@shared/lib/dateText";
import { usePatients } from "@features/patients/hooks/usePatients";
import { NoteInput, QUICK_PHRASES, SOCIAL_CATEGORIES, SocialNote, useSaveNote } from "@features/social/model";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Izmena postojeće beleške */
  note?: SocialNote | null;
  /** Pacijent je zadat (sa profila) */
  patientId?: string;
  /** Ime zadatog pacijenta (prikazuje se u zaglavlju, jer se pacijent tada ne bira) */
  patientName?: string;
  /** Mesečni list praćenja: beleška je odmah "Razgovor sa korisnikom" sa naslovom */
  tracking?: boolean;
}

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// Datum bez vremena se čuva kao podne, da ne pređe u drugi dan ni u jednoj zoni
const toIso = (day: string) => (day ? new Date(`${day}T12:00:00`).toISOString() : null);

export default function SocialNoteDialog({ open, onClose, note, patientId, patientName, tracking = false }: Props) {
  const formId = useId();
  const ids = { patient: useId(), date: useId(), title: useId(), text: useId(), contact: useId(), follow: useId() };
  const save = useSaveNote();
  const { data: patientsData } = usePatients();
  const [form, setForm] = useState({ patientId: "", category: "family" as NoteInput["category"], date: todayIso(), title: "", text: "", contact: "", followUp: "" });

  useEffect(() => {
    if (!open) return;
    setForm(
      note
        ? { patientId: note.patient._id, category: note.category, date: dayKey(note.date), title: note.title, text: note.text, contact: note.contact, followUp: note.followUp.date ? dayKey(note.followUp.date) : "" }
        : { patientId: patientId ?? "", category: tracking ? "resident" : "family", date: todayIso(), title: tracking ? "Mesečno praćenje" : "", text: "", contact: "", followUp: "" }
    );
  }, [open, note, patientId, tracking]);

  // Gotova rečenica se dodaje na kraj teksta (ista se ne dodaje dvaput)
  const addPhrase = (phrase: string) =>
    setForm((f) => (f.text.includes(phrase) ? f : { ...f, text: f.text.trim() ? `${f.text.trim()} ${phrase}` : phrase }));

  const patientOptions: SearchOption[] = useMemo(
    () =>
      ((patientsData?.patients ?? []) as Array<{ _id: string; name: string; lastName: string; dischargeDate?: string }>)
        .sort((a, b) => `${a.lastName} ${a.name}`.localeCompare(`${b.lastName} ${b.name}`, "sr"))
        .map((p) => ({ value: p._id, label: `${p.lastName} ${p.name}`, description: p.dischargeDate ? "otpušten" : undefined, icon: <Avatar name={p.name} lastName={p.lastName} size="xs" /> })),
    [patientsData]
  );

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.patientId) return notify.error("Izaberite pacijenta.");
    if (!form.text.trim()) return notify.error("Unesite tekst beleške.");
    save.mutate(
      {
        id: note?._id,
        input: {
          patientId: form.patientId,
          category: form.category,
          date: toIso(form.date) ?? new Date().toISOString(),
          title: form.title.trim(),
          text: form.text.trim(),
          contact: form.contact.trim(),
          followUp: { date: toIso(form.followUp) },
        },
      },
      {
        onSuccess: () => {
          notify.success(note ? "Beleška je izmenjena." : "Beleška je sačuvana.");
          onClose();
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={note ? "Izmena beleške" : tracking ? "Upis u list praćenja" : "Nova beleška"}
      description={patientName ? `Socijalni karton · ${patientName}` : "Socijalni karton"}
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Otkaži
          </Button>
          <Button size="sm" type="submit" form={formId} loading={save.isPending}>
            Sačuvaj
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="space-y-4" noValidate>
        {!patientId && (
          <Field label="Pacijent" htmlFor={ids.patient}>
            <SearchSelect id={ids.patient} value={form.patientId} disabled={!!note} onChange={(v) => set({ patientId: v })} options={patientOptions} placeholder="Kucajte ime ili prezime..." />
          </Field>
        )}
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-gray-700 dark:text-gray-300">Vrsta</legend>
          <div className="flex flex-wrap gap-1.5">
            {SOCIAL_CATEGORIES.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-pressed={form.category === c.value}
                onClick={() => set({ category: c.value })}
                className={`rounded-full border px-3 py-1 text-sm transition ${
                  form.category === c.value ? "border-brand-400 bg-brand-50 font-medium text-brand-700 dark:bg-brand-500/15 dark:text-brand-300" : "border-[#0072B2]/35 bg-[#0072B2]/5 text-[#005A8C] hover:bg-[#0072B2]/15 dark:border-[#56B4E9]/40 dark:text-[#8CCBF2]"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <Field label="Datum" htmlFor={ids.date}>
            <DateInput id={ids.date} value={form.date} max={todayIso()} onChange={(v) => set({ date: v })} fromYear={2020} />
          </Field>
          <Field label="Naslov" htmlFor={ids.title}>
            <Input id={ids.title} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="npr. Dogovor o poseti za praznike" maxLength={160} />
          </Field>
        </div>
        <Field label="Beleška" htmlFor={ids.text}>
          <Textarea id={ids.text} rows={6} value={form.text} onChange={(e) => set({ text: e.target.value })} autoFocus />
        </Field>
        {QUICK_PHRASES[form.category].length > 0 && (
          <div className="-mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Gotove rečenice">
            <span className="text-xs text-gray-500 dark:text-gray-400">Gotove rečenice:</span>
            {QUICK_PHRASES[form.category].map((phrase) => {
              const used = form.text.includes(phrase);
              return (
                <button
                  key={phrase}
                  type="button"
                  disabled={used}
                  onClick={() => addPhrase(phrase)}
                  className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 transition hover:border-brand-300 hover:bg-brand-50 disabled:cursor-default disabled:border-success-200 disabled:bg-success-50 disabled:text-success-700 dark:border-gray-700 dark:bg-white/[0.03] dark:text-gray-300 dark:disabled:bg-success-500/10 dark:disabled:text-success-400"
                >
                  {used ? "✓ " : "+ "}
                  {phrase}
                </button>
              );
            })}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kontakt" htmlFor={ids.contact} hint="S kim je razgovarano, telefon.">
            <Input id={ids.contact} value={form.contact} onChange={(e) => set({ contact: e.target.value })} placeholder="npr. sin Marko, 064 123 4567" maxLength={200} />
          </Field>
          <Field label="Podsetnik" htmlFor={ids.follow} hint="Do kada nešto treba uraditi — pojavljuje se na početnoj.">
            <DateInput id={ids.follow} value={form.followUp} min={todayIso()} onChange={(v) => set({ followUp: v })} />
          </Field>
        </div>
      </form>
    </Dialog>
  );
}
