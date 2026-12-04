import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Loader2, Package, Plus, X } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/PageHeader';
import { SuffixInput } from '@/components/SuffixInput';
import { SuggestionInput } from '@/components/SuggestionInput';
import { DateField } from '@/components/DateField';
import { PayerPicker } from '@/components/PayerPicker';
import { FormDrawer } from '@/components/FormDrawer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { carTitle } from '@/domain/cars';
import { addYears, COVERS, ENTRY_KINDS, INSPECTION_FEES, ITEM_SOURCES, REPAIR_SYSTEMS, TYRE_JOBS, type EntryKind, type NamePrices } from '@/domain/carEntries';
import { latestMileage } from '@/domain/carServices';
import { nextDueDefaults, nextSwapDate, type PreviousDue } from '@/domain/due';
import { partSummary } from '@/domain/carParts';
import { centsToInput, formatMoney, parseMoney } from '@/domain/money';
import { formatDate, todayIso } from '@/domain/dates';
import { carTakes, cleanDetails, detailSummary, parseDetails, sameName, templateItems, type Details, type ItemField } from '@/domain/serviceItems';
import { newId } from '@/lib/ids';
import { formatInteger, formatQuantity, parseQuantity, toMilli } from '@/domain/quantity';
import { issueDelta } from '@/domain/stock';
import { syncErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useGoBack } from '@/lib/navigation';
import { getLastPayer, setLastPayer, usePayerOptions } from '@/features/money/accounts';
import { ensureBrand, useBrands } from '@/features/catalog/api';
import { stockOf, unitOf, type Item } from '@/features/inventory/api';
import { useJobsByCar } from '@/features/jobs/api';
import { useCar, type Car } from './api';
import { ItemPicker } from './CarStockDrawers';
import { ENTRY_ICONS } from './entryIcons';
import {
  useCarParts,
  useCarServices,
  useDetailSuggestions,
  useEntryPrices,
  useGarages,
  useSaveEntry,
  useServiceItems,
  useServiceTypeItems,
  useServiceTypes,
  type CarService,
  type EntryLine,
  type EntryStockPart,
} from './services';

const chip = 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';


/** A new entry (/cars/:id/entries/new?kind=…) or a change to one (/cars/:id/services/:serviceId/edit). */
export function EntryFormPage() {
  const { id, serviceId } = useParams();
  const car = useCar(id);
  const services = useCarServices(id);
  const items = useServiceItems();
  const service = services.data?.find((s) => s.id === serviceId);
  if (car.isPending || services.isPending || items.isPending) {
    return (
      <>
        <PageHeader title={serviceId ? 'Edit' : 'New entry'} back />
        <PageBody>
          <Skeleton className="h-96 rounded-xl" />
        </PageBody>
      </>
    );
  }
  if (!car.data || (serviceId && !service)) {
    return (
      <>
        <PageHeader title="Entry" back={`/cars/${id}`} />
        <PageBody>
          <p className="text-muted-foreground">This doesn’t exist (anymore).</p>
        </PageBody>
      </>
    );
  }
  return <EntryForm car={car.data} entry={service} />;
}

// ---------------------------------------------------------------------------
// What the form holds
// ---------------------------------------------------------------------------

/** When an item is due next, once it's been changed by hand (otherwise it follows the form). */
interface NextDue {
  remind: boolean;
  km: string;
  on: string;
}

/** A part or consumable: a ticked checklist item (service) or a part of a repair. */
interface ItemRow {
  key: string;
  lineId?: string;
  name: string;
  /** on the checklist: ticked or not; repair parts are always in */
  checked: boolean;
  fromList: boolean;
  /** free text: brand, spec or part no. (items without fields) */
  detail: string;
  /** the item's fields as filled in */
  details: Details;
  /** an older line's free text, from before the item had fields */
  legacy: string | null;
  /** what this car took last time, when it was only written as text (shown, not saved) */
  lastText: string | null;
  qty: string;
  unit: string | null;
  source: 'bought' | 'stock' | 'had';
  price: string;
  /** a new part from stock */
  stockItem: Item | null;
  /** a part from stock saved earlier: its amount and price stay, its details can change */
  savedStock: EntryLine | null;
  /** ticked by the kind of service and not touched since: picking another kind takes it off again */
  auto: boolean;
  next: NextDue | null;
}

/** A priced line: work, a fee, a tyre job, an insurance premium. */
interface PriceRow {
  key: string;
  lineId?: string;
  kind: 'work' | 'fee';
  name: string;
  price: string;
  on: boolean;
}

let keySeq = 0;
const newKey = () => `row-${++keySeq}`;
const money = (v: string) => (v.trim() ? parseMoney(v) : null);
const badMoney = (v: string) => v.trim() !== '' && parseMoney(v) === null;

function EntryForm({ car, entry }: { car: Car; entry?: CarService }) {
  const navigate = useNavigate();
  const goBack = useGoBack();
  const [params] = useSearchParams();
  const save = useSaveEntry();
  const payers = usePayerOptions();
  const prices = useEntryPrices();
  const checklist = useServiceItems().data ?? [];
  const types = useServiceTypes();
  const templates = useServiceTypeItems();
  const suggestionsOf = useDetailSuggestions();
  const brands = useBrands();
  const parts = useCarParts(car.owner_kind === 'customer' ? undefined : car.id);
  const jobs = useJobsByCar().get(car.id) ?? [];
  const services = useCarServices(car.id);
  const workshop = car.owner_kind === 'workshop';
  const customer = car.owner_kind === 'customer';
  // a new entry's request ID: saving it again (a retry after a lost reply) doesn't make a second one
  const [requestId] = useState(newId);

  // the checklist item a line is (by name), its fields, and what this car took last time
  const itemOf = (name: string) => checklist.find((c) => sameName(c.name, name));
  const fieldsOf = (name: string): ItemField[] => itemOf(name)?.itemFields ?? [];
  const others = useMemo(() => (services.data ?? []).filter((s) => s.id !== entry?.id), [services.data, entry?.id]);
  const takes = useMemo(
    () => carTakes(others, (name) => checklist.find((c) => sameName(c.name, name))?.itemFields ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [others, checklist.length],
  );
  /** this car's newest line of an item that said when it's due next, for the car's own interval */
  const previousDue = (name: string): PreviousDue | null => {
    for (const s of others) {
      const l = s.lines.find((x) => x.kind === 'item' && sameName(x.name, name) && (x.next_due_on || x.next_due_km != null));
      if (l) return { performed_on: s.performed_on, mileage_km: s.mileage_km, next_due_on: l.next_due_on, next_due_km: l.next_due_km };
    }
    return null;
  };
  const brandNames = useMemo(() => (brands.data ?? []).map((b) => b.name), [brands.data]);
  const suggestionsFor = (item: string, key: string) => {
    const earlier = suggestionsOf(item, key);
    return key === 'brand' ? [...new Set([...earlier, ...brandNames])] : earlier;
  };

  const [kind, setKind] = useState<EntryKind>((entry?.kind as EntryKind) ?? (ENTRY_KINDS.find((k) => k.value === params.get('kind'))?.value ?? 'service'));
  const garages = useGarages(kind);
  const [date, setDate] = useState(entry?.performed_on ?? todayIso());
  const [mileage, setMileage] = useState(entry?.mileage_km != null ? String(entry.mileage_km) : '');
  const [where, setWhere] = useState<'us' | 'garage'>(entry ? (entry.garage ? 'garage' : 'us') : customer ? 'garage' : 'us');
  const [garage, setGarage] = useState(entry?.garage ?? '');
  const [typeId, setTypeId] = useState(entry?.service_type_id ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [notes, setNotes] = useState(entry?.notes ?? '');
  const [result, setResult] = useState<'passed' | 'failed'>((entry?.result as 'passed' | 'failed') ?? 'passed');
  const [defects, setDefects] = useState(entry?.defects ?? '');
  const [validFrom, setValidFrom] = useState(entry?.valid_from ?? todayIso());
  const [validUntil, setValidUntil] = useState(entry?.valid_until ?? addYears(todayIso()));
  const [policy, setPolicy] = useState(entry?.policy_number ?? '');
  const [cover, setCover] = useState(entry?.cover ?? 'ao');
  const [problem, setProblem] = useState(entry?.problem ?? '');
  const [system, setSystem] = useState(entry?.system ?? '');
  const lastPayer = getLastPayer();
  const [paidBy, setPaidBy] = useState<string | null>(entry?.paid_by ?? null);
  useEffect(() => {
    if (!paidBy && workshop && payers.length) setPaidBy(payers.some((p) => p.accountId === lastPayer) ? lastPayer : payers[0].accountId);
  }, [paidBy, workshop, payers, lastPayer]);

  const last = (name: string) => prices.get(name.trim().toLowerCase());
  const lastPrice = (name: string) => {
    const p = last(name);
    return p ? centsToInput(p.last) : '';
  };

  // items: the checklist (a service) or the parts (a repair), with what was saved before
  const savedItems = (entry?.lines ?? []).filter((l) => l.kind === 'item');
  const [items, setItems] = useState<ItemRow[]>(() =>
    savedItems.map((l): ItemRow => {
      const details = parseDetails(l.details);
      const hasFields = fieldsOf(l.name).length > 0;
      const oldText = hasFields && Object.keys(details).length === 0 && l.source !== 'stock' ? l.detail : null;
      return {
        key: newKey(),
        lineId: l.id,
        name: l.name,
        checked: true,
        fromList: Boolean(itemOf(l.name)),
        detail: oldText ? '' : (l.detail ?? ''),
        details,
        legacy: oldText,
        lastText: null,
        qty: l.qty != null ? String(Number(l.qty)) : '',
        unit: l.unit,
        source: (l.source as ItemRow['source']) ?? 'bought',
        price: l.price_cents != null && l.source !== 'stock' ? centsToInput(l.price_cents) : '',
        stockItem: null,
        savedStock: l.source === 'stock' ? l : null,
        auto: false,
        next: { remind: l.next_due_on != null || l.next_due_km != null, km: l.next_due_km != null ? String(l.next_due_km) : '', on: l.next_due_on ?? '' },
      };
    }),
  );
  // the checklist's items that aren't ticked yet (or don't fit the engine), after the ticked ones
  const unticked = checklist.filter((c) => !items.some((i) => sameName(i.name, c.name)));

  /** A ticked checklist item, starting with what this car took last time and last time's price. */
  const startRow = (name: string, unit: string | null, auto: boolean): ItemRow => {
    const last = takes.find((t) => sameName(t.name, name));
    const hasFields = fieldsOf(name).length > 0;
    return {
      key: newKey(),
      name,
      checked: true,
      fromList: true,
      detail: hasFields ? '' : (last?.summary ?? ''),
      details: hasFields ? { ...(last?.details ?? {}) } : {},
      legacy: null,
      lastText: hasFields && last && Object.keys(last.details).length === 0 ? last.summary : null,
      qty: last?.qty != null ? String(last.qty) : '',
      unit: unit ?? last?.unit ?? null,
      source: 'bought',
      price: lastPrice(name),
      stockItem: null,
      savedStock: null,
      auto,
      next: null,
    };
  };
  /** Picking a kind of service ticks its items; ones it ticked before and nobody touched come off again. */
  const pickType = (id: string) => {
    setTypeId(id);
    const ids = (templates.data ?? []).filter((t) => t.service_type_id === id).map((t) => t.service_item_id);
    const wanted = templateItems(ids, checklist, car.fuel);
    setItems((rows) => {
      const kept = rows.filter((r) => !r.auto || wanted.some((w) => sameName(w.name, r.name)));
      const added = wanted.filter((w) => !kept.some((r) => sameName(r.name, w.name))).map((w) => startRow(w.name, w.unit, true));
      return [...kept, ...added];
    });
  };

  // priced lines: work, fees, tyre jobs, insurance
  const savedPriced = (entry?.lines ?? []).filter((l) => l.kind !== 'item');
  const [priced, setPriced] = useState<PriceRow[]>(() => savedPriced.map((l) => ({ key: newKey(), lineId: l.id, kind: l.kind as 'work' | 'fee', name: l.name, price: l.price_cents != null ? centsToInput(l.price_cents) : '', on: true })));
  // a new entry starts with the lines its kind usually has, at last time's prices
  const [seeded, setSeeded] = useState<string | null>(entry ? entry.kind : null);
  useEffect(() => {
    if (entry || seeded === kind) return;
    setSeeded(kind);
    const fees = (names: string[], on: boolean) => names.map((name) => ({ key: newKey(), kind: 'fee' as const, name, price: lastPrice(name), on }));
    if (kind === 'inspection') setPriced(fees(INSPECTION_FEES, true));
    else if (kind === 'insurance') setPriced(fees(['AO insurance', 'Kasko'], false).map((r, i) => ({ ...r, on: i === 0 })));
    else if (kind === 'tyres') setPriced(TYRE_JOBS.map((name) => ({ key: newKey(), kind: 'work' as const, name, price: lastPrice(name), on: false })));
    else setPriced([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, entry, seeded, prices]);
  // insurance: the cover decides the lines
  useEffect(() => {
    if (kind !== 'insurance') return;
    const wanted = COVERS.find((c) => c.value === cover)?.lines ?? [];
    setPriced((rows) => {
      const names = new Set(rows.map((r) => r.name));
      const extra = wanted.filter((n) => !names.has(n)).map((name) => ({ key: newKey(), kind: 'fee' as const, name, price: lastPrice(name), on: true }));
      return [...rows, ...extra].map((r) => (r.kind === 'fee' && ['AO insurance', 'Kasko'].includes(r.name) ? { ...r, on: wanted.includes(r.name) } : r));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cover, kind]);

  // the garage's work (a garage did it, or it's a customer's car)
  const workRow = priced.find((r) => r.kind === 'work' && r.name.startsWith('Work'));
  const [work, setWork] = useState(workRow?.price ?? '');
  // our own work costs nothing; a garage's work is paid
  const showsWork = (kind === 'service' || kind === 'repair' || kind === 'tyres') && (where === 'garage' || customer);

  // tyres: sets on the car
  const sets = (parts.data ?? []).filter((p) => p.kind === 'tyres' && p.state !== 'gone');
  const fitted = sets.find((p) => p.state === 'fitted');
  const [setOn, setSetOn] = useState<string>('');
  const [offState, setOffState] = useState<'stored' | 'gone'>('stored');
  const [storedAt, setStoredAt] = useState('');
  const [tread, setTread] = useState('');
  const [newTyres, setNewTyres] = useState(false);
  const [tyre, setTyre] = useState({ name: 'Tyres', brand: '', season: '', size: '', dot: '', count: '4', price: '' });
  const swapping = priced.some((r) => r.on && r.name === 'Seasonal swap');
  const tyresTouchSets = kind === 'tyres' && !entry && !customer;

  const mileagePoint = latestMileage([
    { km: car.mileage_km, date: null },
    ...jobs.map((j) => ({ km: j.mileage_km, date: j.done_on })),
    ...(services.data ?? []).map((s) => ({ km: s.mileage_km, date: s.performed_on })),
  ]);

  // what's due next: the next tyre swap (R7-4) follows the form until it is changed by hand
  const [remind, setRemind] = useState(entry ? Boolean(entry.next_due_on || entry.next_due_km != null) : true);
  const [nextOn, setNextOn] = useState(entry?.next_due_on ?? '');
  const [nextTouched, setNextTouched] = useState(Boolean(entry));
  const seasonOn = newTyres ? tyre.season : swapping ? String((sets.find((s) => s.id === setOn)?.details as Record<string, unknown> | undefined)?.season ?? '') : '';
  const kmTyped = mileage.trim() ? Number(mileage.replace(/\s/g, '')) : null;
  const kmNow = kmTyped !== null && Number.isFinite(kmTyped) ? kmTyped : (mileagePoint?.km ?? null);
  useEffect(() => {
    if (nextTouched || kind !== 'tyres') return;
    setNextOn(nextSwapDate(seasonOn, date) ?? '');
  }, [nextTouched, kind, date, seasonOn]);
  const remindable = kind === 'tyres';

  // and each item (P1): from this car's own last interval for it, else the checklist's
  const itemDefaults = (row: ItemRow) => {
    const def = itemOf(row.name);
    return nextDueDefaults({ date, km: kmNow, intervalKm: def?.interval_km, intervalMonths: def?.interval_months, previous: previousDue(row.name) });
  };
  const itemNext = (row: ItemRow): { date: string | null; km: number | null } | null => {
    if (!row.next) return itemDefaults(row);
    if (!row.next.remind) return null;
    const km = row.next.km.replace(/\s/g, '');
    const out = { date: row.next.on || null, km: /^\d{1,7}$/.test(km) ? Number(km) : null };
    return out.date || out.km != null ? out : null;
  };
  const itemsRemind = kind === 'service' || kind === 'repair';

  // what it all comes to
  const itemsIn = items.filter((i) => i.checked);
  const stockCost = (i: ItemRow) => {
    if (i.savedStock) return i.savedStock.price_cents ?? 0;
    if (!i.stockItem) return 0;
    const q = parseQuantity(i.qty, { wholeOnly: unitOf(i.stockItem).wholeOnly });
    const stock = stockOf(i.stockItem);
    return q !== null && q <= stock.qty ? -issueDelta(stock, q).value : 0;
  };
  const total =
    itemsIn.reduce((s, i) => s + (i.source === 'bought' ? (money(i.price) ?? 0) : i.source === 'stock' ? stockCost(i) : 0), 0) +
    priced.filter((r) => r.on && r !== workRow).reduce((s, r) => s + (money(r.price) ?? 0), 0) +
    (showsWork ? (money(work) ?? 0) : 0) +
    (tyresTouchSets && newTyres ? (money(tyre.price) ?? 0) : 0);
  const paidMoney = total - itemsIn.filter((i) => i.source === 'stock').reduce((s, i) => s + stockCost(i), 0);

  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);

  // anything changed by hand stays when another kind of service is picked
  const updateItem = (key: string, change: Partial<ItemRow>) => setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...change, auto: false } : r)));
  const tick = (name: string, unit: string | null) => setItems((rows) => [...rows, startRow(name, unit, false)]);
  const addPart = (name = '') =>
    setItems((rows) => [
      ...rows,
      { key: newKey(), name, checked: true, fromList: false, detail: '', details: {}, legacy: null, lastText: null, qty: '', unit: null, source: 'bought', price: name ? lastPrice(name) : '', stockItem: null, savedStock: null, auto: false, next: null },
    ]);
  /** Changes an item's reminder; the first change starts from what it showed. */
  const changeNext = (row: ItemRow, change: Partial<NextDue>) => {
    const d = itemDefaults(row);
    const base = row.next ?? { remind: Boolean(d), km: d?.km != null ? String(d.km) : '', on: d?.date ?? '' };
    updateItem(row.key, { next: { ...base, ...change } });
  };
  const detailsOf = (i: ItemRow) => cleanDetails(fieldsOf(i.name), i.details);
  /** What the line shows in the history: its details' summary, else its old text, else what was typed. */
  const detailOf = (i: ItemRow, details: Details) => detailSummary(fieldsOf(i.name), details) ?? i.legacy ?? (i.detail.trim() || null);
  const dueRows = itemsRemind ? itemsIn.filter((i) => i.name.trim() && (i.next || itemDefaults(i))) : [];

  const submit = async () => {
    setError(null);
    if (!date) return setError('When was it?');
    const km = mileage.replace(/\s/g, '');
    if (km && !/^\d{1,7}$/.test(km)) return setError('Mileage: whole kilometres');
    if (kind === 'repair' && !problem.trim() && !description.trim()) return setError('What was wrong, or what was done?');
    if (kind === 'service' && !typeId && !description.trim() && itemsIn.length === 0) return setError('Tick what was changed, or pick the kind of service');
    if (kind === 'tyres' && !priced.some((r) => r.on) && !newTyres && !description.trim()) return setError('What was done to the tyres?');
    for (const i of itemsIn) {
      if (!i.name.trim()) return setError('Give each part a name');
      const d = detailsOf(i);
      if ('error' in d) return setError(`${i.name}: ${d.error}`);
      if (i.next?.remind && i.next.km.trim() && !/^\d{1,7}$/.test(i.next.km.replace(/\s/g, ''))) return setError(`${i.name}: next at whole kilometres`);
      if (i.source === 'bought' && badMoney(i.price)) return setError(`${i.name}: enter a price (or leave it empty)`);
      if (i.source === 'stock' && !i.savedStock) {
        if (!i.stockItem) return setError(`${i.name}: pick it from stock`);
        const q = parseQuantity(i.qty, { wholeOnly: unitOf(i.stockItem).wholeOnly });
        if (q === null) return setError(`${i.name}: how much from stock?`);
        if (q > stockOf(i.stockItem).qty) return setError(`${i.name}: only ${formatQuantity(stockOf(i.stockItem).qty, unitOf(i.stockItem).name)} in stock`);
      } else if (i.qty.trim() && parseQuantity(i.qty) === null) return setError(`${i.name}: enter an amount (or leave it empty)`);
    }
    if (priced.some((r) => r.on && badMoney(r.price)) || badMoney(work) || badMoney(tyre.price)) return setError('Check the prices');
    if (workshop && paidMoney > 0 && !paidBy) return setError('Who paid?');

    const lines: Record<string, unknown>[] = [];
    const cleanOf = (i: ItemRow) => (detailsOf(i) as { details: Details }).details;
    const dueOf = (i: ItemRow) => {
      const next = itemsRemind ? itemNext(i) : null;
      return { next_due_on: next?.date ?? null, next_due_km: next?.km ?? null };
    };
    for (const i of itemsIn) {
      const details = cleanOf(i);
      if (i.source === 'stock') {
        if (i.savedStock) lines.push({ id: i.lineId, source: 'stock', detail: detailOf(i, details), details, ...dueOf(i) });
        continue;
      }
      const q = i.qty.trim() ? parseQuantity(i.qty) : null;
      lines.push({
        id: i.lineId,
        kind: 'item',
        name: i.name.trim(),
        detail: detailOf(i, details),
        details,
        qty: q !== null ? q / 1000 : null,
        unit: q !== null ? i.unit : null,
        source: i.source,
        price_cents: i.source === 'bought' ? money(i.price) : null,
        ...dueOf(i),
      });
    }
    if (tyresTouchSets && newTyres) {
      lines.push({ kind: 'item', name: 'New tyres', detail: [tyre.brand, tyre.size].filter(Boolean).join(' ') || null, qty: Number(tyre.count) || null, unit: null, source: 'bought', price_cents: money(tyre.price) });
    }
    for (const r of priced) {
      if (!r.on || r === workRow) continue;
      lines.push({ id: r.lineId, kind: r.kind, name: r.name, price_cents: money(r.price) });
    }
    if (showsWork && money(work) !== null) {
      lines.push({ id: workRow?.lineId, kind: 'work', name: garage.trim() && where === 'garage' ? `Work (${garage.trim()})` : 'Work', price_cents: money(work) });
    }

    const stock: EntryStockPart[] = itemsIn
      .filter((i) => i.source === 'stock' && !i.savedStock && i.stockItem)
      .map((i) => {
        const details = cleanOf(i);
        const due = dueOf(i);
        return { item: i.stockItem!, qtyMilli: parseQuantity(i.qty)!, name: i.name.trim(), detail: detailOf(i, details), details, nextDueOn: due.next_due_on, nextDueKm: due.next_due_km };
      });

    const where_ = where === 'garage' || customer || kind === 'inspection' || kind === 'insurance' ? garage.trim() || null : null;
    try {
      let tyres: Record<string, unknown> | null = null;
      if (tyresTouchSets && (swapping || newTyres)) {
        const brand = newTyres && tyre.brand.trim() ? await ensureBrand(tyre.brand) : null;
        tyres = {
          on_id: swapping && !newTyres ? setOn || null : null,
          off_id: fitted && fitted.id !== setOn ? fitted.id : null,
          off_state: offState,
          stored_at: storedAt,
          tread_mm: tread,
          new_set: newTyres
            ? {
                name: tyre.name.trim() || 'Tyres',
                brand_id: brand?.id ?? null,
                details: Object.fromEntries(Object.entries({ season: tyre.season, size: tyre.size, dot: tyre.dot, count: tyre.count }).filter(([, v]) => v.trim())),
              }
            : null,
        };
      }
      const id = await save.mutateAsync({
        id: entry?.id,
        car,
        entry: {
          kind,
          performed_on: date,
          mileage_km: kind === 'insurance' || !km ? null : Number(km),
          service_type_id: kind === 'service' ? typeId || null : null,
          description: kind === 'service' || kind === 'repair' || kind === 'tyres' ? description : null,
          garage: where_,
          notes,
          result: kind === 'inspection' ? result : null,
          defects: kind === 'inspection' ? defects : null,
          valid_from: kind === 'insurance' ? validFrom : null,
          valid_until: kind === 'inspection' || kind === 'insurance' ? validUntil || null : null,
          policy_number: kind === 'insurance' ? policy : null,
          cover: kind === 'insurance' ? cover : null,
          problem: kind === 'repair' ? problem : null,
          system: kind === 'repair' ? system || null : null,
          // a service's own reminder from before items had theirs stays as it was; tyres: the next swap
          next_due_on: kind === 'service' ? (entry?.kind === 'service' ? entry.next_due_on : null) : remindable && remind ? nextOn || null : null,
          next_due_km: kind === 'service' && entry?.kind === 'service' ? entry.next_due_km : null,
        },
        lines,
        paidBy: workshop ? paidBy : null,
        tyres,
        stock,
        requestId: entry ? null : requestId,
      });
      if (workshop && paidBy) setLastPayer(paidBy);
      toast.success(entry ? 'Saved' : `${ENTRY_KINDS.find((k) => k.value === kind)!.label} added`);
      if (entry) goBack(`/cars/${car.id}/services/${entry.id}`);
      else navigate(`/cars/${car.id}/services/${id}`, { replace: true });
    } catch (e) {
      toast.error(syncErrorMessage(e));
    }
  };

  const whereLabel = kind === 'inspection' ? 'Station' : kind === 'insurance' ? 'Insurance company' : 'Garage';
  const Icon = ENTRY_ICONS[kind];

  return (
    <>
      <PageHeader title={entry ? 'Edit' : customer ? 'Done elsewhere' : 'New entry'} back />
      <PageBody>
        <p className="-mt-1 text-sm text-muted-foreground">
          {carTitle(car)} · {car.ref}
        </p>
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-muted p-1" role="tablist">
          {ENTRY_KINDS.map((k) => {
            const KIcon = ENTRY_ICONS[k.value];
            return (
              <button
                key={k.value}
                type="button"
                role="tab"
                aria-selected={kind === k.value}
                onClick={() => setKind(k.value)}
                className={cn(
                  'flex h-14 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium text-muted-foreground',
                  kind === k.value && 'bg-background text-foreground shadow-sm',
                )}
              >
                <KIcon className="size-5" />
                {k.label}
              </button>
            );
          })}
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Icon className="size-4" /> {ENTRY_KINDS.find((k) => k.value === kind)!.hint}
        </p>

        <FieldGroup>
          <div className="grid grid-cols-2 gap-3">
            <Field>
              <FieldLabel htmlFor="entry-date">Date</FieldLabel>
              <DateField
                id="entry-date"
                value={date}
                onChange={(d) => {
                  // a year from the day, unless it was changed by hand
                  if (validUntil === addYears(date)) setValidUntil(addYears(d));
                  if (validFrom === date) setValidFrom(d);
                  setDate(d);
                }}
              />
            </Field>
            {kind !== 'insurance' && (
              <Field>
                <FieldLabel htmlFor="entry-km">Mileage</FieldLabel>
                <SuffixInput id="entry-km" suffix="km" inputMode="numeric" placeholder={mileagePoint ? formatInteger(mileagePoint.km) : ''} value={mileage} onChange={(e) => setMileage(e.target.value)} />
              </Field>
            )}
          </div>

          {/* who did it: us or a garage; a station; an insurance company */}
          {(kind === 'service' || kind === 'repair' || kind === 'tyres') && !customer && (
            <Field>
              <FieldLabel>Who did it</FieldLabel>
              <ToggleGroup type="single" variant="outline" spacing={2} className="flex w-full" value={where} onValueChange={(v) => v && setWhere(v as 'us' | 'garage')}>
                <ToggleGroupItem value="us" className={`flex-1 ${chip}`}>
                  We did
                </ToggleGroupItem>
                <ToggleGroupItem value="garage" className={`flex-1 ${chip}`}>
                  Another garage
                </ToggleGroupItem>
              </ToggleGroup>
            </Field>
          )}
          {(where === 'garage' || kind === 'inspection' || kind === 'insurance' || customer) && (
            <Field>
              <FieldLabel htmlFor="entry-where">{whereLabel}</FieldLabel>
              <SuggestionInput
                id="entry-where"
                value={garage}
                onChange={setGarage}
                options={garages}
                limit={5}
                placeholder={kind === 'inspection' ? 'e.g. STP Jankomir' : kind === 'insurance' ? 'e.g. Croatia osiguranje' : 'e.g. Auto Kovač'}
              />
            </Field>
          )}

          {kind === 'service' && (
            <>
              <Field>
                <FieldLabel>Kind of service</FieldLabel>
                <ToggleGroup type="single" variant="outline" spacing={2} className="flex flex-wrap" value={typeId} onValueChange={pickType}>
                  {(types.data ?? []).map((t) => (
                    <ToggleGroupItem key={t.id} value={t.id} className={chip}>
                      {t.name}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <FieldDescription>Ticks what that kind of service changes, with what this car took last time.</FieldDescription>
              </Field>
              <FieldSet>
                <FieldLegend>What was changed</FieldLegend>
                <ItemList
                  rows={items}
                  prices={prices}
                  customer={customer}
                  fieldsOf={fieldsOf}
                  suggestionsFor={suggestionsFor}
                  onChange={updateItem}
                  onRemove={(key) => setItems((rows) => rows.filter((r) => r.key !== key))}
                  onPick={setPicking}
                />
                {unticked.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {unticked.map((c) => (
                      <Button key={c.id} type="button" variant="outline" size="sm" className="rounded-full" onClick={() => tick(c.name, c.unit)}>
                        <Plus /> {c.name}
                      </Button>
                    ))}
                  </div>
                )}
                <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => addPart()}>
                  <Plus /> Something else
                </Button>
                <FieldDescription>Tap what was changed; each asks for its own details, the amount and where it came from. The lists are under More → Lists.</FieldDescription>
              </FieldSet>
              <Field>
                <FieldLabel htmlFor="entry-desc">Notes on the work (optional)</FieldLabel>
                <Textarea id="entry-desc" rows={2} placeholder="e.g. checked the brakes, all good" value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
            </>
          )}

          {kind === 'inspection' && (
            <>
              <Field>
                <FieldLabel>Result</FieldLabel>
                <ToggleGroup type="single" variant="outline" spacing={2} className="flex w-full" value={result} onValueChange={(v) => v && setResult(v as 'passed' | 'failed')}>
                  <ToggleGroupItem value="passed" className={`flex-1 ${chip}`}>
                    Passed
                  </ToggleGroupItem>
                  <ToggleGroupItem value="failed" className={`flex-1 data-[state=on]:bg-destructive data-[state=on]:text-white`}>
                    Failed
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>
              <Field>
                <FieldLabel htmlFor="entry-defects">{result === 'failed' ? 'What has to be fixed' : 'Remarks (optional)'}</FieldLabel>
                <Textarea id="entry-defects" rows={2} value={defects} onChange={(e) => setDefects(e.target.value)} />
              </Field>
              <PricedList title="Fees" rows={priced} prices={prices} onChange={setPriced} addLabel="Another fee" addKind="fee" />
              <Field>
                <FieldLabel htmlFor="entry-until">Valid until</FieldLabel>
                <DateField id="entry-until" max={null} value={validUntil} onChange={setValidUntil} />
                <FieldDescription>When the next inspection and registration are due.</FieldDescription>
              </Field>
            </>
          )}

          {kind === 'insurance' && (
            <>
              <Field>
                <FieldLabel>Cover</FieldLabel>
                <ToggleGroup type="single" variant="outline" spacing={2} className="flex w-full" value={cover} onValueChange={(v) => v && setCover(v)}>
                  {COVERS.map((c) => (
                    <ToggleGroupItem key={c.value} value={c.value} className={`flex-1 ${chip}`}>
                      {c.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
              <PricedList title="Premium" rows={priced.filter((r) => r.on)} prices={prices} onChange={(next) => setPriced((rows) => rows.map((r) => next.find((n) => n.key === r.key) ?? r))} />
              <Field>
                <FieldLabel htmlFor="entry-policy">Policy number</FieldLabel>
                <Input id="entry-policy" value={policy} onChange={(e) => setPolicy(e.target.value)} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="entry-from">Valid from</FieldLabel>
                  <DateField id="entry-from" max={null} value={validFrom} onChange={(d) => (validUntil === addYears(validFrom) && setValidUntil(addYears(d)), setValidFrom(d))} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="entry-until">Valid until</FieldLabel>
                  <DateField id="entry-until" max={null} value={validUntil} onChange={setValidUntil} />
                </Field>
              </div>
            </>
          )}

          {kind === 'tyres' && (
            <>
              <PricedList title="What was done" rows={priced.filter((r) => r !== workRow)} prices={prices} toggles onChange={(next) => setPriced((rows) => rows.map((r) => next.find((n) => n.key === r.key) ?? r))} />
              {tyresTouchSets && (
                <FieldSet>
                  <FieldLegend>Tyre sets</FieldLegend>
                  <label className="flex items-center gap-3 rounded-xl border px-4 py-3">
                    <input type="checkbox" className="size-5 accent-primary" checked={newTyres} onChange={(e) => setNewTyres(e.target.checked)} />
                    <span className="font-medium">New tyres</span>
                  </label>
                  {newTyres && <NewTyres tyre={tyre} setTyre={setTyre} prices={prices} />}
                  {swapping && !newTyres && (
                    <Field>
                      <FieldLabel>Going on</FieldLabel>
                      {sets.filter((s) => s.state === 'stored').length === 0 ? (
                        <FieldDescription>No stored set yet: add one on the Parts tab, or tick New tyres.</FieldDescription>
                      ) : (
                        <ToggleGroup type="single" variant="outline" spacing={2} className="flex flex-col items-stretch" value={setOn} onValueChange={setSetOn}>
                          {sets
                            .filter((s) => s.state === 'stored')
                            .map((s) => (
                              <ToggleGroupItem key={s.id} value={s.id} className={`h-auto min-w-0 justify-start py-2 text-left whitespace-normal ${chip}`}>
                                {s.name} · {partSummary(s.kind, s.details)}
                              </ToggleGroupItem>
                            ))}
                        </ToggleGroup>
                      )}
                    </Field>
                  )}
                  {fitted && (swapping || newTyres) && (
                    <>
                      <p className="min-w-0 text-sm break-words">
                        Coming off: <span className="font-medium">{fitted.name}</span> <span className="text-muted-foreground">· {partSummary(fitted.kind, fitted.details)}</span>
                      </p>
                      <ToggleGroup type="single" variant="outline" spacing={2} className="flex w-full" value={offState} onValueChange={(v) => v && setOffState(v as 'stored' | 'gone')}>
                        <ToggleGroupItem value="stored" className={`flex-1 ${chip}`}>
                          Stored
                        </ToggleGroupItem>
                        <ToggleGroupItem value="gone" className={`flex-1 ${chip}`}>
                          Thrown away / sold
                        </ToggleGroupItem>
                      </ToggleGroup>
                      {offState === 'stored' && (
                        <div className="grid grid-cols-2 gap-3">
                          <Field>
                            <FieldLabel htmlFor="entry-stored">Stored at</FieldLabel>
                            <Input id="entry-stored" placeholder="e.g. garage, attic" value={storedAt} onChange={(e) => setStoredAt(e.target.value)} />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor="entry-tread">Tread left</FieldLabel>
                            <SuffixInput id="entry-tread" suffix="mm" inputMode="decimal" value={tread} onChange={(e) => setTread(e.target.value)} />
                          </Field>
                        </div>
                      )}
                    </>
                  )}
                  {!swapping && !newTyres && <FieldDescription>Tick Seasonal swap or New tyres and the sets on the Parts tab change by themselves.</FieldDescription>}
                </FieldSet>
              )}
            </>
          )}

          {kind === 'repair' && (
            <>
              <Field>
                <FieldLabel htmlFor="entry-problem">What was wrong</FieldLabel>
                <Textarea id="entry-problem" rows={2} placeholder="e.g. clutch slips in 3rd gear" value={problem} onChange={(e) => setProblem(e.target.value)} />
              </Field>
              <Field>
                <FieldLabel>Where</FieldLabel>
                <ToggleGroup type="single" variant="outline" spacing={2} className="flex flex-wrap" value={system} onValueChange={setSystem}>
                  {REPAIR_SYSTEMS.map((s) => (
                    <ToggleGroupItem key={s.value} value={s.value} className={chip}>
                      {s.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
              <Field>
                <FieldLabel htmlFor="entry-done">What was done</FieldLabel>
                <Textarea id="entry-done" rows={2} placeholder="e.g. new clutch kit and flywheel" value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              <FieldSet>
                <FieldLegend>Parts</FieldLegend>
                <ItemList
                  rows={items}
                  prices={prices}
                  customer={customer}
                  fieldsOf={fieldsOf}
                  suggestionsFor={suggestionsFor}
                  onChange={updateItem}
                  onRemove={(key) => setItems((rows) => rows.filter((r) => r.key !== key))}
                  onPick={setPicking}
                />
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => addPart()}>
                  <Plus /> Part
                </Button>
              </FieldSet>
            </>
          )}

          {dueRows.length > 0 && (
            <FieldSet>
              <FieldLegend>What’s due next</FieldLegend>
              <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
                {dueRows.map((r) => (
                  <NextDueRow key={r.key} row={r} next={itemNext(r)} remind={r.next ? r.next.remind : Boolean(itemDefaults(r))} onChange={(change) => changeNext(r, change)} />
                ))}
              </ul>
              <FieldDescription>Each starts with this car’s own interval from last time, else the list’s (More → Lists). Untick what shouldn’t remind us.</FieldDescription>
            </FieldSet>
          )}

          {remindable && (
            <FieldSet>
              <FieldLegend>Next swap</FieldLegend>
              <label className="flex items-center gap-3">
                <input type="checkbox" className="size-5 accent-primary" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
                <span className="text-sm">Remind us on Home</span>
              </label>
              {remind && (
                <Field>
                  <FieldLabel htmlFor="entry-next-on">On</FieldLabel>
                  <DateField id="entry-next-on" max={null} value={nextOn} placeholder="No date" onClear={() => (setNextOn(''), setNextTouched(true))} onChange={(d) => (setNextOn(d), setNextTouched(true))} />
                </Field>
              )}
              {remind && <FieldDescription>Winter tyres come off on 15 April, summer ones on 15 November.</FieldDescription>}
            </FieldSet>
          )}

          {showsWork && (
            <Field data-invalid={badMoney(work)}>
              <FieldLabel htmlFor="entry-work">{where === 'garage' ? 'The garage’s work' : 'Work'}</FieldLabel>
              <SuffixInput id="entry-work" suffix="€" inputMode="decimal" value={work} onChange={(e) => setWork(e.target.value)} />
              <FieldDescription>Labour only; the parts are above.</FieldDescription>
            </Field>
          )}

          <Field>
            <FieldLabel htmlFor="entry-notes">Notes</FieldLabel>
            <Textarea id="entry-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>

          <div className="flex items-baseline justify-between rounded-xl bg-muted px-4 py-3">
            <span className="font-medium">Total</span>
            <span className="text-lg font-semibold tabular-nums">{formatMoney(total)}</span>
          </div>
          {workshop && paidMoney > 0 && (
            <Field>
              <FieldLabel>Who paid?</FieldLabel>
              <PayerPicker options={payers} value={paidBy} onChange={setPaidBy} />
              <FieldDescription>The money entries are made from this: {formatMoney(paidMoney)} out of {payers.find((p) => p.accountId === paidBy)?.label ?? '…'}.</FieldDescription>
            </Field>
          )}
          {car.owner_kind === 'member' && total > 0 && <FieldDescription>The owner’s money, not the workshop’s. Parts from stock are charged to the owner at cost.</FieldDescription>}
          {customer && <FieldDescription>Only a record of what was done elsewhere; no money moves.</FieldDescription>}

          {error && <FieldError>{error}</FieldError>}
          <Button size="lg" disabled={save.isPending} onClick={() => void submit()}>
            {save.isPending && <Loader2 className="animate-spin" />}
            {entry ? 'Save' : `Add ${ENTRY_KINDS.find((k) => k.value === kind)!.label.toLowerCase()}`}
          </Button>
        </FieldGroup>
      </PageBody>

      <FormDrawer open={picking !== null} onOpenChange={(o) => !o && setPicking(null)} title="From workshop stock">
        {picking !== null && (
          <ItemPicker
            onPick={(item) => {
              const row = items.find((r) => r.key === picking);
              updateItem(picking, { stockItem: item, unit: unitOf(item).name, qty: row?.qty || (unitOf(item).wholeOnly ? '1' : ''), detail: row?.detail || item.name });
              setPicking(null);
            }}
          />
        )}
      </FormDrawer>
    </>
  );
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function pricesHint(p: NamePrices | undefined): string | null {
  if (!p) return null;
  return p.times > 1 && p.min !== p.max ? `last ${formatMoney(p.last)} · ${formatMoney(p.min)}–${formatMoney(p.max)}` : `last ${formatMoney(p.last)}`;
}

/** Ticked items (a service) or parts (a repair): what, its details, how much, and where it came from with its price. */
function ItemList({
  rows,
  prices,
  customer,
  fieldsOf,
  suggestionsFor,
  onChange,
  onRemove,
  onPick,
}: {
  rows: ItemRow[];
  prices: Map<string, NamePrices>;
  customer: boolean;
  fieldsOf: (name: string) => ItemField[];
  suggestionsFor: (item: string, key: string) => string[];
  onChange: (key: string, change: Partial<ItemRow>) => void;
  onRemove: (key: string) => void;
  onPick: (key: string) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const fields = fieldsOf(r.name);
        const setField = (key: string, value: string) => onChange(r.key, { details: { ...r.details, [key]: value } });
        const amount = (
          <SuffixInput aria-label="How much" className="h-9" suffix={r.stockItem ? unitOf(r.stockItem).name : (r.unit ?? '×')} inputMode="decimal" value={r.qty} onChange={(e) => onChange(r.key, { qty: e.target.value })} />
        );
        return (
        <li key={r.key} className="flex flex-col gap-2 rounded-xl border p-3">
          <div className="flex items-center gap-2">
            <input type="checkbox" checked readOnly className="size-5 shrink-0 accent-[var(--color-success)]" aria-hidden />
            {r.fromList || r.savedStock ? (
              <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
            ) : (
              <Input aria-label="Part" placeholder="What part?" className="h-9 flex-1" value={r.name} onChange={(e) => onChange(r.key, { name: e.target.value })} />
            )}
            <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Remove ${r.name}`} onClick={() => onRemove(r.key)} disabled={Boolean(r.savedStock)}>
              <X />
            </Button>
          </div>
          {fields.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <FieldCells fields={fields} values={r.details} onChange={setField} suggestions={(key) => suggestionsFor(r.name, key)} />
              {!r.savedStock && (
                <label className="flex min-w-0 flex-col gap-1">
                  <span className="text-xs text-muted-foreground">How much</span>
                  {amount}
                </label>
              )}
            </div>
          )}
          {r.legacy && Object.values(r.details).every((v) => !v.trim()) && <p className="text-xs text-muted-foreground">Written before: {r.legacy}</p>}
          {r.lastText && Object.values(r.details).every((v) => !v.trim()) && <p className="text-xs text-muted-foreground">Last time: {r.lastText}</p>}
          {r.savedStock ? (
            <p className="text-sm text-muted-foreground">
              <Package className="mr-1 inline size-4" />
              From stock · {formatQuantity(toMilli(r.savedStock.qty ?? 0), r.savedStock.unit ?? '')} · {formatMoney(r.savedStock.price_cents ?? 0)}
              <span className="block text-xs">Take it out on the entry’s page.</span>
            </p>
          ) : (
            <>
              {fields.length === 0 && (
                <div className="grid grid-cols-[1fr_6rem] gap-2">
                  <Input aria-label="Brand or spec" placeholder={r.unit === 'L' ? 'e.g. 5W-30 Castrol' : 'Brand, spec or part no.'} className="h-9" value={r.detail} onChange={(e) => onChange(r.key, { detail: e.target.value })} />
                  {amount}
                </div>
              )}
              <ToggleGroup type="single" variant="outline" spacing={1} className="flex w-full" value={r.source} onValueChange={(v) => v && onChange(r.key, { source: v as ItemRow['source'] })}>
                {ITEM_SOURCES.filter((s) => !customer || s.value !== 'stock').map((s) => (
                  <ToggleGroupItem key={s.value} value={s.value} size="sm" className={`flex-1 text-xs ${chip}`}>
                    {s.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {r.source === 'bought' && (
                <div className="flex items-center gap-2">
                  <SuffixInput aria-label="Price" className="h-9" suffix="€" inputMode="decimal" placeholder="Price" value={r.price} onChange={(e) => onChange(r.key, { price: e.target.value })} />
                  <span className="shrink-0 text-xs text-muted-foreground">{pricesHint(prices.get(r.name.trim().toLowerCase()))}</span>
                </div>
              )}
              {r.source === 'stock' && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => onPick(r.key)}>
                  <Package /> {r.stockItem ? `${r.stockItem.name} (${formatQuantity(stockOf(r.stockItem).qty, unitOf(r.stockItem).name)} on the shelf)` : 'Pick from stock'}
                </Button>
              )}
            </>
          )}
        </li>
        );
      })}
    </ul>
  );
}

/**
 * An item's fields, each a cell of a two-column grid: text (with suggestions), a number with its unit, or a
 * choice (a whole row of chips; tapping the chosen one again clears it).
 */
function FieldCells({
  fields,
  values,
  onChange,
  suggestions,
}: {
  fields: ItemField[];
  values: Details;
  onChange: (key: string, value: string) => void;
  suggestions: (key: string) => string[];
}) {
  return (
    <>
      {fields.map((f) => {
        const value = values[f.key] ?? '';
        if (f.type === 'choice') {
          return (
            <div key={f.key} className="col-span-2 flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{f.label}</span>
              <ToggleGroup type="single" variant="outline" spacing={1} className="flex w-full flex-wrap" value={value} onValueChange={(v) => onChange(f.key, v)}>
                {(f.options ?? []).map((o) => (
                  <ToggleGroupItem key={o} value={o} size="sm" className={`flex-1 text-xs ${chip}`}>
                    {o}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          );
        }
        if (f.type === 'number') {
          return (
            <label key={f.key} className="flex min-w-0 flex-col gap-1">
              <span className="text-xs text-muted-foreground">{f.label}</span>
              {/* temperatures go below zero, and a phone's decimal keypad has no minus */}
              <SuffixInput className="h-9" suffix={f.unit ?? ''} inputMode={f.unit === '°C' ? 'text' : 'decimal'} placeholder={f.placeholder} value={value} onChange={(e) => onChange(f.key, e.target.value)} />
            </label>
          );
        }
        const options = [...new Set([...(f.options ?? []), ...suggestions(f.key)])];
        return (
          <div key={f.key} className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted-foreground">{f.label}</span>
            <SuggestionInput className="h-9" aria-label={f.label} placeholder={f.placeholder} value={value} onChange={(v) => onChange(f.key, v)} options={options} limit={4} />
          </div>
        );
      })}
    </>
  );
}

/** An item's next reminder: on or off, when, and the fields to change it. */
function NextDueRow({
  row,
  next,
  remind,
  onChange,
}: {
  row: ItemRow;
  next: { date: string | null; km: number | null } | null;
  remind: boolean;
  onChange: (change: Partial<NextDue>) => void;
}) {
  const [open, setOpen] = useState(false);
  const when = next ? [next.km != null && `at ${formatInteger(next.km)} km`, next.date && `${next.km != null ? 'or by' : 'by'} ${formatDate(next.date)}`].filter(Boolean).join(' ') : 'no reminder';
  return (
    <li className="flex flex-col gap-2 px-3 py-2">
      <div className="flex items-center gap-3">
        <input type="checkbox" className="size-5 shrink-0 accent-primary" aria-label={`Remind us about ${row.name}`} checked={remind} onChange={(e) => onChange({ remind: e.target.checked })} />
        <div className="min-w-0 flex-1">
          <p className={cn('truncate text-sm font-medium', !remind && 'text-muted-foreground')}>{row.name}</p>
          {remind && <p className="truncate text-xs text-muted-foreground">{when}</p>}
        </div>
        {remind && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(!open)}>
            {open ? 'Done' : 'Change'}
          </Button>
        )}
      </div>
      {remind && open && (
        <div className="flex flex-col gap-2">
          <SuffixInput aria-label={`${row.name}: next at`} className="h-9" suffix="km" inputMode="numeric" value={row.next?.km ?? (next?.km != null ? String(next.km) : '')} onChange={(e) => onChange({ km: e.target.value })} />
          <DateField max={null} value={row.next?.on ?? next?.date ?? ''} placeholder="No date" onClear={() => onChange({ on: '' })} onChange={(d) => onChange({ on: d })} />
        </div>
      )}
    </li>
  );
}

/** Fees, premiums or tyre jobs, each with its price; with `toggles` each can be switched on. */
function PricedList({
  title,
  rows,
  prices,
  onChange,
  toggles,
  addLabel,
  addKind = 'fee',
}: {
  title: string;
  rows: PriceRow[];
  prices: Map<string, NamePrices>;
  onChange: (rows: PriceRow[]) => void;
  toggles?: boolean;
  addLabel?: string;
  addKind?: 'work' | 'fee';
}) {
  const set = (key: string, change: Partial<PriceRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));
  return (
    <FieldSet>
      <FieldLegend>{title}</FieldLegend>
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center gap-2 px-3 py-2">
            {toggles && <input type="checkbox" className="size-5 shrink-0 accent-primary" aria-label={r.name} checked={r.on} onChange={(e) => set(r.key, { on: e.target.checked })} />}
            <div className="min-w-0 flex-1">
              <p className={cn('truncate text-sm font-medium', toggles && !r.on && 'text-muted-foreground')}>{r.name}</p>
              {pricesHint(prices.get(r.name.toLowerCase())) && <p className="truncate text-xs text-muted-foreground">{pricesHint(prices.get(r.name.toLowerCase()))}</p>}
            </div>
            {(!toggles || r.on) && (
              <SuffixInput aria-label={`${r.name} price`} className="h-9 w-28" suffix="€" inputMode="decimal" value={r.price} onChange={(e) => set(r.key, { price: e.target.value })} />
            )}
            {!toggles && addLabel && (
              <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Remove ${r.name}`} onClick={() => onChange(rows.filter((x) => x.key !== r.key))}>
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {addLabel && <AddPriced label={addLabel} onAdd={(name) => onChange([...rows, { key: newKey(), kind: addKind, name, price: prices.get(name.toLowerCase()) ? centsToInput(prices.get(name.toLowerCase())!.last) : '', on: true }])} />}
    </FieldSet>
  );
}

function AddPriced({ label, onAdd }: { label: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setOpen(true)}>
        <Plus /> {label}
      </Button>
    );
  return (
    <div className="flex gap-2">
      <Input autoFocus placeholder="What for?" value={name} onChange={(e) => setName(e.target.value)} />
      <Button
        type="button"
        variant="outline"
        disabled={!name.trim()}
        onClick={() => {
          onAdd(name.trim());
          setName('');
          setOpen(false);
        }}
      >
        Add
      </Button>
    </div>
  );
}

const SEASONS = [
  { value: 'summer', label: 'Summer' },
  { value: 'winter', label: 'Winter' },
  { value: 'all_season', label: 'All-season' },
];

function NewTyres({
  tyre,
  setTyre,
  prices,
}: {
  tyre: { name: string; brand: string; season: string; size: string; dot: string; count: string; price: string };
  setTyre: (t: typeof tyre) => void;
  prices: Map<string, NamePrices>;
}) {
  const set = (change: Partial<typeof tyre>) => setTyre({ ...tyre, ...change });
  const hint: ReactNode = pricesHint(prices.get('new tyres'));
  return (
    <div className="flex flex-col gap-3 rounded-xl border p-3">
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        className="flex w-full"
        value={tyre.season}
        onValueChange={(v) => set({ season: v, name: tyre.name === 'Tyres' || /tyres$/i.test(tyre.name) ? `${SEASONS.find((s) => s.value === v)?.label ?? ''} tyres`.trim() : tyre.name })}
      >
        {SEASONS.map((s) => (
          <ToggleGroupItem key={s.value} value={s.value} className={`flex-1 ${chip}`}>
            {s.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="grid grid-cols-2 gap-2">
        <Input aria-label="Brand" placeholder="Brand" value={tyre.brand} onChange={(e) => set({ brand: e.target.value })} />
        <Input aria-label="Size" placeholder="205/55 R16" value={tyre.size} onChange={(e) => set({ size: e.target.value })} />
        <Input aria-label="DOT" placeholder="DOT e.g. 3825" inputMode="numeric" value={tyre.dot} onChange={(e) => set({ dot: e.target.value })} />
        <SuffixInput aria-label="How many" suffix="×" inputMode="numeric" value={tyre.count} onChange={(e) => set({ count: e.target.value })} />
      </div>
      <div className="flex items-center gap-2">
        <SuffixInput aria-label="Price of the tyres" suffix="€" inputMode="decimal" placeholder="Price of the tyres" value={tyre.price} onChange={(e) => set({ price: e.target.value })} />
        {hint && <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>}
      </div>
      <FieldDescription>They go on the Parts tab as the fitted set; the old set comes off below.</FieldDescription>
    </div>
  );
}
