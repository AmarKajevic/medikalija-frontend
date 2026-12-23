import { FormEvent, useId, useMemo, useState } from "react";
import { LuBoxes, LuPencil, LuPlus, LuSearch, LuTrash2, LuX } from "react-icons/lu";
import PageHeader from "@shared/ui/page/PageHeader";
import CombinationTabs from "@widgets/combinations/CombinationTabs";
import { Card } from "@shared/ui/card/Card";
import Field from "@shared/ui/form/Field";
import { Input, Select } from "@shared/ui/form/controls";
import Button from "@shared/ui/button/Button";
import Badge from "@shared/ui/badge/Badge";
import SearchSelect, { type SearchOption } from "@shared/ui/combobox/SearchSelect";
import Dialog, { ConfirmDialog } from "@shared/ui/dialog/Dialog";
import EmptyState from "@shared/ui/feedback/EmptyState";
import { Skeleton } from "@shared/ui/feedback/Spinner";
import { notify } from "@shared/lib/notify";
import { formatRSD } from "@shared/lib/format";
import { matchesSearch } from "@shared/lib/search";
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
import BundleKindIcon from "@features/bundles/ui/BundleKindIcon";

// Kombinacije stavki (admin): unapred složena grupa lekova, potrošnog materijala, analiza,
// stručnih usluga i drugih troškova, koja se u specifikaciju dodaje jednim klikom
// (Specifikacija → Dodaj → Kombinacija).

const qty = (n: number) => String(n).replace(".", ",");
const itemsLabel = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "stavka" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "stavke" : "stavki"}`;

/** null = zatvoreno, "new" = nova kombinacija, inače izmena postojeće */
type EditorState = null | "new" | Bundle;

export default function BundlesPage() {
  const searchId = useId();
  const { data: bundles = [], isLoading } = useBundles({ all: true });
  const { data: choices } = useBundleChoices();
  const [editor, setEditor] = useState<EditorState>(null);
  const [deleting, setDeleting] = useState<Bundle | null>(null);
  const [query, setQuery] = useState("");
  const remove = useDeleteBundle();

  const q = query.trim();
  const shown = q ? bundles.filter((b) => matchesSearch(`${b.name} ${b.note} ${b.items.map((i) => i.name).join(" ")}`, q)) : bundles;

  return (
    <>
      <PageHeader
        title="Kombinacije"
        description="Unapred složene grupe lekova, potrošnog materijala, analiza, usluga i troškova. U specifikaciji se dodaju jednim klikom (Dodaj → Kombinacija)."
        actions={
          <Button startIcon={<LuPlus className="h-4 w-4" />} onClick={() => setEditor("new")}>
            Nova kombinacija
          </Button>
        }
      />
      <CombinationTabs value="items" />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : bundles.length === 0 ? (
        <Card>
          <EmptyState
            icon={<LuBoxes />}
            title="Još nema kombinacija"
            description="Napravite prvu kombinaciju, npr. „Previjanje rane”: gaza, rastvor i usluga previjanja."
            action={
              <Button startIcon={<LuPlus className="h-4 w-4" />} onClick={() => setEditor("new")}>
                Napravi prvu kombinaciju
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:max-w-md">
              <Input id={searchId} aria-label="Pretraži kombinacije" leading={<LuSearch className="h-4 w-4" />} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pretraži po nazivu ili stavci..." />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">{q ? `Pronađeno ${shown.length} od ${bundles.length}` : `Ukupno kombinacija: ${bundles.length}`}</p>
          </div>

          {shown.length === 0 ? (
            <Card>
              <EmptyState compact title={`Nema kombinacija za „${q}”`} description="Proverite naziv ili pretražite po nazivu leka ili materijala." />
            </Card>
          ) : (
            <ul className="grid items-start gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {shown.map((b) => (
                <BundleCard key={b._id} bundle={b} choices={choices} onEdit={() => setEditor(b)} onDelete={() => setDeleting(b)} />
              ))}
            </ul>
          )}
        </div>
      )}

      <Dialog
        open={editor !== null}
        onClose={() => setEditor(null)}
        size="lg"
        title={editor && editor !== "new" ? `Izmena kombinacije: ${editor.name}` : "Nova kombinacija"}
        description="Dodajte stavke jednu po jednu. Cena se računa po trenutnom cenovniku."
      >
        {editor !== null && <BundleEditor key={editor === "new" ? "new" : editor._id} bundle={editor === "new" ? null : editor} choices={choices} onDone={() => setEditor(null)} />}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting._id, {
            onSuccess: (r) => {
              setDeleting(null);
              notify.success(r.message);
            },
            onError: (err) => notify.error(err),
          })
        }
        loading={remove.isPending}
        title={`Obrisati kombinaciju „${deleting?.name ?? ""}”?`}
        description="Ono što je već dodato u specifikacije ostaje."
        confirmText="Obriši"
      />
    </>
  );
}

function BundleCard({ bundle: b, choices, onEdit, onDelete }: { bundle: Bundle; choices: Choices | undefined; onEdit: () => void; onDelete: () => void }) {
  const total = bundleTotal(b.items, choices);
  const priceOf = (it: BundleItem) => choices?.[it.kind]?.find((c) => c._id === it.ref)?.price;
  return (
    <li className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-theme-xs dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="flex items-start gap-3 border-b border-gray-100 px-5 py-4 dark:border-gray-800">
        <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-lg text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
          <LuBoxes />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{b.name}</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {itemsLabel(b.items.length)}
            {b.note && ` · ${b.note}`}
          </p>
        </div>
      </div>

      <ul aria-label={`Stavke: ${b.name}`} className="flex-1 divide-y divide-gray-100 px-5 dark:divide-gray-800">
        {b.items.map((it, i) => {
          const price = priceOf(it);
          return (
            <li key={i} className="flex items-center gap-3 py-2.5">
              <BundleKindIcon kind={it.kind} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium text-gray-800 dark:text-gray-200">
                  {it.name}
                </p>
                <p className="text-xs text-gray-500">{bundleKindLabel(it.kind)}</p>
              </div>
              <span className="shrink-0 text-sm tabular-nums text-gray-600 dark:text-gray-400">× {qty(it.amount)}</span>
              <span className="w-24 shrink-0 text-right text-sm tabular-nums text-gray-800 dark:text-gray-200">{price === undefined ? (choices ? "—" : "") : formatRSD(price * it.amount)}</span>
            </li>
          );
        })}
      </ul>

      <div className="flex items-center justify-between gap-3 bg-gray-50 px-5 py-3 dark:bg-white/[0.03]">
        <span className="text-sm text-gray-600 dark:text-gray-400">Ukupno po cenovniku</span>
        {choices && (total === null ? <Badge color="error">Neka stavka više ne postoji</Badge> : <span className="text-lg font-semibold tabular-nums text-gray-900 dark:text-white">{formatRSD(total)}</span>)}
      </div>
      <div className="flex gap-2 border-t border-gray-100 px-5 py-3 dark:border-gray-800">
        <Button size="sm" variant="outline" className="flex-1" startIcon={<LuPencil className="h-4 w-4" />} onClick={onEdit}>
          Izmeni
        </Button>
        <Button size="sm" variant="dangerSoft" startIcon={<LuTrash2 className="h-4 w-4" />} onClick={onDelete}>
          Obriši
        </Button>
      </div>
    </li>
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
          onDone();
        },
        onError: (err) => notify.error(err),
      }
    );
  };

  return (
    <div className="space-y-6">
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
        <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-gray-500">Još nema stavki. Izaberite vrstu i stavku ispod, pa kliknite „Dodaj stavku”.</p>
          ) : (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {items.map((it, i) => {
                const price = priceOf(it);
                return (
                  <li key={`${it.kind}-${it.ref}`} className="flex items-center gap-3 px-4 py-2.5">
                    <BundleKindIcon kind={it.kind} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{it.name}</p>
                      <p className="text-xs text-gray-500">
                        {bundleKindLabel(it.kind)}
                        {price === undefined ? (choices ? " · više ne postoji u cenovniku" : "") : ` · ${formatRSD(price)} za 1`}
                      </p>
                    </div>
                    <div className="w-20 shrink-0">
                      <Input aria-label={`Količina: ${it.name}`} inputMode="decimal" defaultValue={qty(it.amount)} onBlur={(e) => setItemAmount(i, e.target.value)} className="text-right" />
                    </div>
                    <span className="w-24 text-right text-sm font-medium tabular-nums text-gray-800 dark:text-gray-200">{price === undefined ? "—" : formatRSD(price * it.amount)}</span>
                    <button type="button" aria-label={`Ukloni: ${it.name}`} onClick={() => setItems((cur) => cur.filter((_, x) => x !== i))} className="rounded-lg p-2 text-gray-500 hover:bg-error-50 hover:text-error-600 dark:hover:bg-error-500/10">
                      <LuX className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-800 dark:bg-white/[0.03]">
            <span className="text-sm text-gray-600 dark:text-gray-400">Ukupno po cenovniku</span>
            <strong className="text-lg tabular-nums text-gray-900 dark:text-white">{total === null ? "—" : formatRSD(total)}</strong>
          </div>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">Lekovi i materijal sa porodičnog stanja korisnika se ne naplaćuju.</p>
      </section>

      <form onSubmit={addItem} className="space-y-3 rounded-xl border border-dashed border-gray-300 bg-gray-50/60 p-4 dark:border-gray-700 dark:bg-white/[0.02]">
        <p className="text-sm font-semibold text-gray-900 dark:text-white">Dodaj stavku</p>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,11rem)_1fr_7rem]">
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
          <Field label={meta.whole ? "Broj puta" : "Količina"} htmlFor={`${id}-amount`}>
            <Input id={`${id}-amount`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" variant="outline" startIcon={<LuPlus className="h-4 w-4" />}>
          Dodaj stavku
        </Button>
      </form>

      <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800">
        <Button variant="outline" onClick={onDone}>
          Odustani
        </Button>
        <Button onClick={submit} loading={save.isPending}>
          {bundle ? "Sačuvaj izmene" : "Sačuvaj kombinaciju"}
        </Button>
      </div>
    </div>
  );
}
