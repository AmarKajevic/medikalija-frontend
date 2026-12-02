import { FormEvent, KeyboardEvent, useEffect, useId, useState } from "react";
import { LuLink2Off, LuMail, LuPlus, LuSend, LuX } from "react-icons/lu";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import Button from "@shared/ui/button/Button";
import Field from "@shared/ui/form/Field";
import { Checkbox, Input, Textarea } from "@shared/ui/form/controls";
import { notify } from "@shared/lib/notify";
import { emailSpecification, revokeShareLinks, useRecipients } from "@features/specification/lib/share";

const EMAIL = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;
const MAX_RECIPIENTS = 10;

interface Props {
  open: boolean;
  onClose: () => void;
  specId: string;
  patientName: string;
  /** Pravi link za pregled i PDF (sa QR kodom) za slanje */
  prepare: () => Promise<{ pdf: string; fileName: string; shareId: string }>;
}

// Slanje specifikacije mejlom: adrese iz kartona (obveznik, podnosilac, kontakti, korisnik)
// i bilo koja druga adresa. Svaki primalac dobija poseban mejl sa PDF-om i linkom za pregled.
export default function EmailSpecDialog({ open, onClose, specId, patientName, prepare }: Props) {
  const formId = useId();
  const inputId = useId();
  const { data, isLoading } = useRecipients(specId, open);
  const [selected, setSelected] = useState<string[]>([]);
  const [manual, setManual] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    if (!open) return;
    setManual([]);
    setDraft("");
    setMessage("");
  }, [open]);

  // Podrazumevano je izabran obveznik ugovora (on plaća smeštaj), ako ima adresu
  useEffect(() => {
    if (open && data) setSelected(data.recipients.filter((r) => r.role.startsWith("Obveznik")).map((r) => r.email).slice(0, 1));
  }, [open, data]);

  const all = [...selected, ...manual];

  const addDraft = (): boolean => {
    const parts = draft.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return true;
    const bad = parts.find((p) => !EMAIL.test(p));
    if (bad) {
      notify.error(`Adresa „${bad}” nije ispravna.`);
      return false;
    }
    const known = new Set(all.map((e) => e.toLowerCase()));
    const fromChart = new Map((data?.recipients ?? []).map((r) => [r.email.toLowerCase(), r.email]));
    const nextSelected = [...selected];
    const nextManual = [...manual];
    for (const p of parts) {
      const key = p.toLowerCase();
      if (known.has(key)) continue;
      known.add(key);
      // Adresa koja je već u kartonu samo se označi
      if (fromChart.has(key)) nextSelected.push(fromChart.get(key)!);
      else nextManual.push(p);
    }
    setSelected(nextSelected);
    setManual(nextManual);
    setDraft("");
    return true;
  };

  const onDraftKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || e.key === ";") {
      e.preventDefault();
      addDraft();
    } else if (e.key === "Backspace" && !draft && manual.length) {
      setManual((m) => m.slice(0, -1));
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (sending || !addDraft()) return;
    // addDraft menja stanje asinhrono: adrese iz polja se računaju i ovde
    const typed = draft.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
    const to = [...new Set([...all, ...typed].map((x) => x.toLowerCase()))];
    if (!to.length) return notify.error("Izaberite ili unesite bar jednu adresu.");
    if (to.length > MAX_RECIPIENTS) return notify.error(`Najviše ${MAX_RECIPIENTS} primalaca odjednom.`);
    setSending(true);
    try {
      const { pdf, fileName, shareId } = await prepare();
      const res = await emailSpecification(specId, { to, message: message.trim(), pdf, fileName, shareId });
      if (res.failed.length) notify.error(res.message);
      else notify.success(res.message);
      onClose();
    } catch (err) {
      notify.error(err, "Mejl nije poslat.");
    } finally {
      setSending(false);
    }
  };

  const revoke = async () => {
    setRevoking(true);
    try {
      notify.success(await revokeShareLinks(specId));
      setConfirmRevoke(false);
    } catch (err) {
      notify.error(err);
    } finally {
      setRevoking(false);
    }
  };

  const recipients = data?.recipients ?? [];
  const mailOff = data && !data.mailEnabled;

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Pošalji specifikaciju mejlom"
        description={`${patientName} · PDF u prilogu i link za pregled na mreži (isti kao QR kod).`}
        size="md"
        footer={
          <>
            <Button variant="ghost" size="sm" className="mr-auto" startIcon={<LuLink2Off className="h-4 w-4" />} onClick={() => setConfirmRevoke(true)}>
              Poništi linkove
            </Button>
            <Button variant="outline" size="sm" onClick={onClose}>
              Otkaži
            </Button>
            <Button size="sm" type="submit" form={formId} loading={sending} disabled={!!mailOff} startIcon={<LuSend className="h-4 w-4" />}>
              Pošalji{all.length > 1 ? ` (${all.length})` : ""}
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={onSubmit} className="space-y-5">
          {mailOff && (
            <p className="rounded-lg border border-warning-200 bg-warning-50 px-3 py-2 text-sm text-warning-800 dark:border-warning-500/30 dark:bg-warning-500/10 dark:text-warning-300">
              Slanje mejlova nije podešeno na serveru. Preuzmite PDF i pošaljite ga iz svoje pošte.
            </p>
          )}

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-300">Adrese iz kartona</legend>
            {isLoading ? (
              <p className="text-sm text-gray-500">Učitavanje…</p>
            ) : recipients.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400">U kartonu korisnika nema e-mail adresa (obveznik ugovora, srodnici, korisnik). Unesite adresu ispod.</p>
            ) : (
              <div className="space-y-2">
                {recipients.map((r) => (
                  <Checkbox
                    key={r.email}
                    id={`${formId}-${r.email}`}
                    checked={selected.includes(r.email)}
                    onChange={(e) => setSelected((s) => (e.target.checked ? [...s, r.email] : s.filter((x) => x !== r.email)))}
                    label={
                      <>
                        {r.name || r.email} <span className="text-gray-500 dark:text-gray-400">· {r.role}</span>
                      </>
                    }
                    description={r.name ? r.email : undefined}
                  />
                ))}
              </div>
            )}
          </fieldset>

          <Field label="Druge adrese" htmlFor={inputId} hint="Unesite adresu i pritisnite Enter. Može i više adresa odvojenih zarezom.">
            <div className="flex flex-wrap items-center gap-1.5">
              {manual.map((m) => (
                <span key={m} className="inline-flex items-center gap-1 rounded-full bg-[#0072B2]/10 py-1 pl-2.5 pr-1 text-sm text-[#005A8C] dark:text-[#8CCBF2]">
                  {m}
                  <button type="button" aria-label={`Ukloni ${m}`} onClick={() => setManual((list) => list.filter((x) => x !== m))} className="rounded-full p-0.5 hover:bg-[#0072B2]/20">
                    <LuX className="h-3.5 w-3.5" />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-1.5 flex gap-2">
              <Input id={inputId} type="email" inputMode="email" autoComplete="email" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onDraftKey} placeholder="ime@primer.rs" leading={<LuMail className="h-4 w-4" />} />
              <Button type="button" variant="outline" size="sm" startIcon={<LuPlus className="h-4 w-4" />} onClick={() => addDraft()}>
                Dodaj
              </Button>
            </div>
          </Field>

          <Field label="Poruka (nije obavezno)" htmlFor={`${formId}-msg`}>
            <Textarea id={`${formId}-msg`} rows={3} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="npr. Poštovani, u prilogu je specifikacija za prethodni mesec." />
          </Field>
        </form>
      </Dialog>

      <ConfirmDialog
        open={confirmRevoke}
        onClose={() => setConfirmRevoke(false)}
        onConfirm={() => void revoke()}
        loading={revoking}
        title="Poništiti linkove za pregled?"
        description="Svi linkovi i QR kodovi ove specifikacije (i oni već poslati ili odštampani) prestaju da rade. Sledeći PDF dobija novi link."
        confirmText="Poništi linkove"
      />
    </>
  );
}
