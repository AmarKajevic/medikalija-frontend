import { FormEvent, useId, useMemo, useState } from "react";
import { LuLayers, LuPencil, LuPlus, LuTrash2, LuX } from "react-icons/lu";
import PageHeader from "@shared/ui/page/PageHeader";
import { Card, CardBody, CardHeader } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Input, Select } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import SearchSelect, { type SearchOption } from "@shared/ui/combobox/SearchSelect";
import { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { notify } from "@shared/lib/notify";
import { formatRSD } from "@shared/lib/format";
import {
  BUNDLE_KINDS,
  bundleKindLabel,
  bundleTotal,
  useBundleChoices,
  useBundles,
  useDeleteBundle,
  useSaveBundle,
  type Bundle,
  type BundleItem,
  type BundleKind,
  type Choices,
} from "@features/bundles/model";

// Kombinacije stavki (admin): unapred složena grupa lekova, potrošnog materijala, analiza,
// stručnih usluga i drugih troškova, koja se u specifikaciju dodaje jednim klikom
// (Specifikacija → Dodaj → Kombinacija).

const qty = (n: number) => String(n).replace(".", ",");

export default function BundlesPage() {
  const { data: bundles = [], isLoading } = useBundles({ all: true });
  const { data: choices } = useBundleChoices();
  const [editing, setEditing] = useState<Bundle | null>(null);
  const [deleting, setDeleting] = useState<Bundle | null>(null);
  const remove = useDeleteBundle();

  return (
    <>
      <PageHeader
        title="Kombinacije stavki"
        description="Složite lekove, potrošni materijal, analize, stručne usluge i druge troškove u jednu kombinaciju. U specifikaciji je dodajete jednim klikom (Dodaj → Kombinacija)."
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(380px,520px)_1fr]">
        <BundleEditor key={editing?._id ?? "new"} bundle={editing} choices={choices} onDone={() => setEditing(null)} />

        <Card>
          <CardHeader icon={<LuLayers />} title={`Kombinacije${bundles.length ? ` (${bundles.length})` : ""}`} description="Cena je po trenutnom cenovniku." />
          <CardBody className="p-0 sm:p-0">
            {isLoading ? null : bundles.length === 0 ? (
              <EmptyState compact title="Još nema kombinacija" description="Napravite prvu levo." />
            ) : (
              <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                {bundles.map((b) => {
                  const total = bundleTotal(b.items, choices);
                  return (
                    <li key={b._id} className="px-5 py-4">
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-semibold text-gray-900 dark:text-white">{b.name}</p>
                          {b.note && <p className="text-sm text-gray-500">{b.note}</p>}
                        </div>
                        {choices && (total === null ? <Badge color="error">Neka stavka više ne postoji</Badge> : <span className="text-base font-semibold tabular-nums text-gray-900 dark:text-white">{formatRSD(total)}</span>)}
                        <Button size="sm" variant="outline" startIcon={<LuPencil className="h-4 w-4" />} onClick={() => setEditing(b)}>
                          Izmeni
                        </Button>
                        <Button size="sm" variant="dangerSoft" startIcon={<LuTrash2 className="h-4 w-4" />} onClick={() => setDeleting(b)}>
                          Obriši
                        </Button>
                      </div>
                      <ul className="mt-2 space-y-0.5 text-sm text-gray-700 dark:text-gray-300">
                        {b.items.map((it, i) => (
                          <li key={i}>
                            <span className="text-xs font-medium uppercase tracking-wide text-gray-500">{bundleKindLabel(it.kind)}</span> · {it.name}
                            {it.amount !== 1 && ` × ${qty(it.amount)}`}
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting._id, {
            onSuccess: (r) => {
              if (editing?._id === deleting._id) setEditing(null);
              setDeleting(null);
              notify.success(r.message);
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={remove.isPending}
        title="Obrisati kombinaciju?"
        description="Ono što je već dodato u specifikacije ostaje."
        confirmText="Obriši"
      />
    </>
  );
}

function BundleEditor({ bundle, choices, onDone }: { bundle: Bundle | null; choices: Choices | undefined; onDone: () => void }) {
  const id = useId();
  const save = useSaveBundle();
  const [name, setName] = useState(bundle?.name ?? "");
  const [note, setNote] = useState(bundle?.note ?? "");
  const [items, setItems] = useState<BundleItem[]>(bundle?.items ?? []);
  const [kind, setKind] = useState<BundleKind>("medicine");
  const [ref, setRef] = useState("");
  const [amount, setAmount] = useState("1");
  const meta = BUNDLE_KINDS.find((k) => k.value === kind)!;

  const options: SearchOption[] = useMemo(
    () =>
      (choices?.[kind] ?? []).map((c) => ({
        value: c._id,
        label: c.name,
        description: `${formatRSD(c.price)}${c.stock !== undefined ? ` · na stanju ${qty(c.stock)}` : ""}`,
      })),
    [choices, kind]
  );
  const priceOf = (it: BundleItem) => choices?.[it.kind]?.find((c) => c._id === it.ref)?.price;
  const total = bundleTotal(items, choices);

  const addItem = (e: FormEvent) => {
    e.preventDefault();
    const choice = choices?.[kind]?.find((c) => c._id === ref);
    if (!choice) return notify.error("Izaberite stavku.");
    const n = Number(amount.replace(",", "."));
    if (!(n > 0)) return notify.error("Količina mora biti veća od nule.");
    if (meta.whole && !Number.isInteger(n)) return notify.error("Ovo se dodaje ceo broj puta.");
    setItems((cur) => {
      const same = cur.findIndex((it) => it.kind === kind && it.ref === ref);
      if (same >= 0) return cur.map((it, i) => (i === same ? { ...it, amount: Math.round((it.amount + n) * 10000) / 10000 } : it));
      return [...cur, { kind, ref, name: choice.name, amount: n }];
    });
    setRef("");
    setAmount("1");
  };

  const setItemAmount = (index: number, raw: string) => {
    const n = Number(raw.replace(",", "."));
    setItems((cur) => cur.map((it, i) => (i === index ? { ...it, amount: n > 0 ? n : it.amount } : it)));
  };

  const submit = () => {
    if (!name.trim()) return notify.error("Upišite naziv kombinacije.");
    if (items.length === 0) return notify.error("Dodajte bar jednu stavku.");
    save.mutate(
      { id: bundle?._id, name: name.trim(), note: note.trim(), items },
      {
        onSuccess: (r) => {
          notify.success(r.message);
          if (!bundle) {
            setName("");
            setNote("");
            setItems([]);
          }
          onDone();
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <Card>
      <CardHeader icon={bundle ? <LuPencil /> : <LuPlus />} title={bundle ? `Izmena: ${bundle.name}` : "Nova kombinacija"} />
      <CardBody className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Naziv" htmlFor={`${id}-name`}>
            <Input id={`${id}-name`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="npr. Previjanje rane" />
          </Field>
          <Field label="Napomena (nije obavezno)" htmlFor={`${id}-note`}>
            <Input id={`${id}-note`} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="npr. posle operacije" />
          </Field>
        </div>

        <section aria-label="Stavke kombinacije" className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-white">Stavke ({items.length})</h3>
          {items.length === 0 ? (
            <p className="rounded-lg bg-gray-50 px-3 py-3 text-sm text-gray-500 dark:bg-white/5">Još nema stavki. Izaberite vrstu i stavku ispod, pa kliknite „Dodaj stavku”.</p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-gray-800 dark:border-gray-800">
              {items.map((it, i) => {
                const price = priceOf(it);
                return (
                  <li key={`${it.kind}-${it.ref}`} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{it.name}</p>
                      <p className="text-xs text-gray-500">
                        {bundleKindLabel(it.kind)}
                        {price === undefined ? (choices ? " · više ne postoji u cenovniku" : "") : ` · ${formatRSD(price)} za 1`}
                      </p>
                    </div>
                    <Input aria-label={`Količina: ${it.name}`} inputMode="decimal" defaultValue={qty(it.amount)} onBlur={(e) => setItemAmount(i, e.target.value)} className="w-20" />
                    <button type="button" aria-label={`Ukloni: ${it.name}`} onClick={() => setItems((cur) => cur.filter((_, x) => x !== i))} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5">
                      <LuX className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <form onSubmit={addItem} className="space-y-3 rounded-xl border border-dashed border-gray-300 p-3 dark:border-gray-700">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,11rem)_1fr]">
            <Field label="Vrsta" htmlFor={`${id}-kind`}>
              <Select
                id={`${id}-kind`}
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as BundleKind);
                  setRef("");
                }}
              >
                {BUNDLE_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Stavka" htmlFor={`${id}-ref`} hint={choices && options.length === 0 ? "U ovoj vrsti još nema ničega (dodajte u cenovnik ili na stanje)." : undefined}>
              <SearchSelect id={`${id}-ref`} value={ref} onChange={setRef} options={options} loading={!choices} placeholder="Kucajte naziv..." />
            </Field>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={meta.whole ? "Broj puta" : "Količina"} htmlFor={`${id}-amount`}>
              <Input id={`${id}-amount`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-28" />
            </Field>
            <Button type="submit" variant="outline" startIcon={<LuPlus className="h-4 w-4" />}>
              Dodaj stavku
            </Button>
          </div>
        </form>

        {items.length > 0 && (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700 dark:bg-white/5 dark:text-gray-300">
            Ukupno po cenovniku: <strong className="tabular-nums">{total === null ? "—" : formatRSD(total)}</strong>. Lekovi i materijal sa porodičnog stanja korisnika se ne naplaćuju.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={submit} loading={save.isPending} className="flex-1">
            {bundle ? "Sačuvaj izmene" : "Sačuvaj kombinaciju"}
          </Button>
          {bundle && (
            <Button variant="outline" onClick={onDone}>
              Odustani
            </Button>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
