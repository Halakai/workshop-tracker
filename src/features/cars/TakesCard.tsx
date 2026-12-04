import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Droplet, ExternalLink, Globe, Lightbulb, Loader2, Plus, Search, Send } from 'lucide-react';
import { FormDrawer } from '@/components/FormDrawer';
import { SuffixInput } from '@/components/SuffixInput';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { partSummary } from '@/domain/carParts';
import { carSheet, lookupTopic, sheetText, takesText, type SheetRow } from '@/domain/carSheet';
import { googleUrl, webQuery } from '@/domain/manualSearch';
import { carTitle } from '@/domain/cars';
import { formatDate } from '@/domain/dates';
import { formatInteger, milliToInput, parseQuantity } from '@/domain/quantity';
import { carTakes, cleanDetails, parseDetails, sameName, specFields, type Details, type ItemField, type Takes } from '@/domain/serviceItems';
import { syncErrorMessage } from '@/lib/errors';
import { useCars, type Car } from './api';
import { FieldCells } from './ItemFields';
import {
  lookupRunning,
  useAllTakes,
  useCarParts,
  useCarServices,
  useCarSpecs,
  useDetailSuggestions,
  useSaveCarSpec,
  useServiceItems,
  useSpecLookups,
  useStartSpecLookup,
  type SpecLookup,
} from './services';

/** A part the checklist doesn't know (a repair's clutch kit): one box for what it is. */
const TEXT_FIELD: ItemField[] = [{ key: 'text', label: 'Brand, spec or part no.', type: 'text' }];

type Row = SheetRow<Car>;

/** What the last search found for an item: as the sheet would show it, whether it was sure, and its note. */
interface Online {
  takes: Takes;
  sure: boolean;
  note: string | null;
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** The engine code written on the car's sheet. */
const codeOf = (takes: Takes | null | undefined) => takes?.details.code ?? '';

/**
 * What this car takes (docs/PLAN.md §15, P1 + P1b + P1c): every checklist item in its section, from the car's
 * entries, written on the car or found online, the tyres on it, and for what isn't known yet what the last search
 * wasn't sure of or what our other cars like it took. A row opens its form; what's saved there starts the next
 * service too.
 */
export function TakesCard({ car }: { car: Car }) {
  const services = useCarServices(car.id);
  const specs = useCarSpecs(car.id);
  const checklist = useServiceItems().data;
  const parts = useCarParts(car.owner_kind === 'customer' ? undefined : car.id);
  const cars = useCars().data;
  const all = useAllTakes().data;
  const lookups = useSpecLookups(car.id).data ?? [];
  const [editing, setEditing] = useState<Row | null>(null);
  const [finding, setFinding] = useState<{ code: string } | null>(null);

  const fieldsOf = (name: string) => checklist?.find((c) => sameName(c.name, name))?.itemFields ?? [];
  const { sheet, takes } = useMemo(() => {
    if (!checklist) return { sheet: [], takes: [] };
    const fieldsOf = (name: string) => checklist.find((c) => sameName(c.name, name))?.itemFields ?? [];
    const order = checklist.map((c) => c.name);
    const takes = carTakes(services.data ?? [], fieldsOf, order, specs.data ?? []);
    // our other cars, each with what it takes
    const others = (cars ?? [])
      .filter((c) => c.id !== car.id)
      .map((c) => ({
        car: c,
        takes: carTakes(
          (all?.entries ?? []).filter((e) => e.car_id === c.id),
          fieldsOf,
          order,
          (all?.specs ?? []).filter((s) => s.car_id === c.id),
        ),
      }))
      .filter((o) => o.takes.length > 0);
    return { sheet: carSheet({ car, items: checklist, takes, others }), takes };
  }, [checklist, services.data, specs.data, cars, all, car]);

  // the newest search, and what it found for each item
  const latest = lookups[0] ?? null;
  const lastDone = lookups.find((l) => l.status === 'done') ?? null;
  const online = useMemo(() => {
    const map = new Map<string, Online>();
    if (!lastDone || !checklist) return map;
    const rows = Array.isArray(lastDone.found) ? (lastDone.found as Record<string, unknown>[]) : [];
    for (const r of rows) {
      const name = String(r.name ?? '');
      const [t] = carTakes([], (n) => checklist.find((c) => sameName(c.name, n))?.itemFields ?? [], [], [
        { name, details: r.details, qty: (r.qty as number | null) ?? null, unit: (r.unit as string | null) ?? null, note: null, updated_at: lastDone.created_at, found_online: true, source_url: String(r.source_url ?? '') },
      ]);
      if (t) map.set(name.toLowerCase(), { takes: t, sure: r.sure === true, note: typeof r.note === 'string' ? r.note : null });
    }
    return map;
  }, [lastDone, checklist]);
  const onlineOf = (name: string) => online.get(name.toLowerCase()) ?? null;

  // a search that just finished: its values are on the sheet now
  const queryClient = useQueryClient();
  const wasRunning = useRef(false);
  useEffect(() => {
    const running = latest ? lookupRunning(latest) : false;
    if (wasRunning.current && !running && latest) {
      void queryClient.invalidateQueries({ queryKey: ['car-specs', car.id] });
      void queryClient.invalidateQueries({ queryKey: ['all-takes'] });
      void queryClient.invalidateQueries({ queryKey: ['entry-details'] });
      if (latest.status === 'done') toast.success(latest.filled.length ? `Found online: ${latest.filled.length} filled in` : 'Searched online: nothing new to fill in');
      else toast.error('Couldn’t search online');
    }
    wasRunning.current = running;
  }, [latest, car.id, queryClient]);

  const tyres = (parts.data ?? []).find((p) => p.kind === 'tyres' && p.state === 'fitted');
  const tyresText = tyres ? [tyres.name, partSummary(tyres.kind, tyres.details), tyres.brand?.name].filter(Boolean).join(' · ') : null;
  if (!checklist) return null;

  const known = sheet.reduce((n, s) => n + s.rows.filter((r) => r.takes).length, 0);
  const engineCode = codeOf(takes.find((t) => sameName(t.name, 'Engine code')));
  const title = [carTitle(car), car.engine, car.plate].filter(Boolean).join(' · ');
  const send = async () => {
    const text = sheetText(title, sheet, tyresText ? [`Tyres on it: ${tyresText}`] : []);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'What this car takes', text });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied: paste it into a message');
    } catch {
      toast.error('Couldn’t copy here.');
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-1">
        <CardTitle className="flex items-center gap-2 text-base">
          <Droplet className="size-4 text-muted-foreground" /> What this car takes
        </CardTitle>
        <div className="-my-1 flex shrink-0 items-center">
          <Button variant="ghost" size="sm" disabled={latest ? lookupRunning(latest) : false} onClick={() => setFinding({ code: engineCode })}>
            <Globe /> Find online
          </Button>
          {known > 0 && (
            <Button variant="ghost" size="icon" className="size-8" aria-label="Send the list" onClick={() => void send()}>
              <Send />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {latest && <LookupStatus lookup={latest} engineCode={engineCode} onSearch={(code) => setFinding({ code })} />}
        {known === 0 && !latest && <p className="text-sm text-muted-foreground">Nothing yet. Tap what you know, let it find it online, or it fills in from the services.</p>}
        {sheet.map((s) => {
          const shown = s.rows.filter((r) => r.takes || r.like || onlineOf(r.name));
          const unknown = s.rows.filter((r) => !r.takes && !r.like && !onlineOf(r.name));
          return (
            <section key={s.section} className="flex flex-col">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{s.label}</h3>
              <ul className="flex flex-col divide-y text-sm">
                {s.section === 'other' && tyresText && (
                  <li className="flex flex-col py-2">
                    <span className="font-medium">Tyres on it</span>
                    <span className="break-words">{tyresText}</span>
                  </li>
                )}
                {shown.map((r) => {
                  const found = onlineOf(r.name);
                  return (
                    <li key={r.name}>
                      <button type="button" className="flex w-full flex-col py-2 text-left" onClick={() => setEditing(r)}>
                        {r.takes ? <Known row={r} takes={r.takes} online={found} /> : found ? <Unsure row={r} online={found} /> : <Like row={r} />}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {unknown.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-muted-foreground">Not known yet:</span>
                  {unknown.map((r) => (
                    <Button key={r.name} type="button" variant="outline" size="sm" className="h-7 rounded-full px-2.5 text-xs" onClick={() => setEditing(r)}>
                      <Plus className="size-3" /> {r.name}
                    </Button>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </CardContent>
      <FormDrawer open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} title={editing?.name ?? ''} description="What this car takes. The next service starts with it.">
        {editing && (
          <SpecForm
            key={editing.name}
            car={car}
            row={editing}
            online={onlineOf(editing.name)}
            engineCode={engineCode}
            fields={fieldsOf(editing.name)}
            written={(specs.data ?? []).some((s) => sameName(s.name, editing.name))}
            onDone={() => setEditing(null)}
          />
        )}
      </FormDrawer>
      <FormDrawer open={finding !== null} onOpenChange={(o) => !o && setFinding(null)} title="Find online" description="Searches the internet for what this car takes.">
        {finding && <FindOnlineForm car={car} hadCode={engineCode} startCode={finding.code} codes={lastDone?.codes ?? []} onDone={() => setFinding(null)} />}
      </FormDrawer>
    </Card>
  );
}

/** The newest search: running, what it did, or why it failed. */
function LookupStatus({ lookup, engineCode, onSearch }: { lookup: SpecLookup; engineCode: string; onSearch: (code: string) => void }) {
  if (lookupRunning(lookup)) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
        <Loader2 className="size-4 shrink-0 animate-spin" /> Searching online. It takes a minute or two; you can leave this page.
      </p>
    );
  }
  if (lookup.status !== 'done') {
    return (
      <div className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2 text-sm">
        <span>Couldn’t search online: {lookup.status === 'running' ? 'it didn’t finish.' : (lookup.message ?? 'it failed.')}</span>
        <Button variant="outline" size="sm" className="self-start" onClick={() => onSearch(engineCode)}>
          Try again
        </Button>
      </div>
    );
  }
  // what it wasn't sure of and couldn't fill: shown as "check it"
  const found = Array.isArray(lookup.found) ? (lookup.found as { name?: unknown; sure?: unknown }[]) : [];
  const toCheck = found.filter((r) => r.sure !== true && !lookup.filled.includes(String(r.name))).length;
  return (
    <div className="flex flex-col gap-1.5 rounded-lg bg-muted px-3 py-2 text-sm">
      <span>
        Searched online {formatDate(lookup.created_at.slice(0, 10))}
        {lookup.engine_code ? ` for ${lookup.engine_code}` : ''}: {lookup.filled.length} filled in
        {toCheck > 0 ? `, ${toCheck} to check` : ''}
        {lookup.cost_usd != null ? ` · cost $${Number(lookup.cost_usd).toFixed(2)}` : ''}
      </span>
      {lookup.message && <span className="text-xs text-muted-foreground">{lookup.message}</span>}
      {lookup.codes.length > 0 && !engineCode && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">It depends on the engine code. Which is it?</span>
          {lookup.codes.map((c) => (
            <Button key={c} variant="outline" size="sm" className="h-7 rounded-full px-2.5 text-xs" onClick={() => onSearch(c)}>
              {c}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function Source({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
      {hostOf(url)} <ExternalLink className="size-3" />
    </a>
  );
}

/**
 * Whether the internet says something else than the car knows: a field both have with another value, or another
 * amount (more than 5% apart). A field only one of them has isn't a disagreement (the web rarely knows the brand).
 */
function disagrees(online: Takes, own: Takes): boolean {
  if (Object.keys(own.details).length === 0) return Boolean(online.summary && own.summary && online.summary.toLowerCase() !== own.summary.toLowerCase());
  const other = Object.entries(online.details).some(([k, v]) => own.details[k] && own.details[k].trim().toLowerCase() !== v.trim().toLowerCase());
  const amount = online.qty !== null && own.qty !== null && Math.abs(online.qty - own.qty) > 0.05 * Math.max(online.qty, own.qty);
  return other || amount;
}

function Known({ row, takes, online }: { row: Row; takes: Takes; online: Online | null }) {
  const amount = takesText({ ...takes, summary: null });
  const differs = online && takes.foundAt === null && disagrees(online.takes, takes) ? online : null;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{row.name}</span>
        {amount && <span className="shrink-0 tabular-nums">{amount}</span>}
      </div>
      {takes.summary && <span className="break-words">{takes.summary}</span>}
      {takes.note && <span className="break-words text-muted-foreground italic">{takes.note}</span>}
      <span className="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
        {takes.foundAt !== null ? (
          <>
            <Globe className="size-3" /> Found online {formatDate(takes.on)}
            {takes.foundAt && (
              <>
                {' · '}
                <Source url={takes.foundAt} />
              </>
            )}
          </>
        ) : takes.written ? (
          `Written ${formatDate(takes.on)}`
        ) : (
          [formatDate(takes.on), takes.km != null && `${formatInteger(takes.km)} km`].filter(Boolean).join(' · ')
        )}
      </span>
      {differs && (
        <span className="mt-0.5 flex items-start gap-1.5 text-xs text-muted-foreground">
          <Globe className="mt-0.5 size-3 shrink-0" />
          <span className="break-words">
            Online says: {takesText(differs.takes)} · <Source url={differs.takes.foundAt!} />
          </span>
        </span>
      )}
    </>
  );
}

/** What the search found but wasn't sure of (or the car knew otherwise once): to check and save by hand. */
function Unsure({ row, online }: { row: Row; online: Online }) {
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{row.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">check it</span>
      </div>
      <span className="flex items-start gap-1.5 text-muted-foreground">
        <Globe className="mt-0.5 size-3.5 shrink-0" />
        <span className="break-words">
          Online says: {takesText(online.takes)}
          {online.note ? ` (${online.note})` : ''} · <Source url={online.takes.foundAt!} />
        </span>
      </span>
    </>
  );
}

function Like({ row }: { row: Row }) {
  const like = row.like!;
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{row.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">not known yet</span>
      </div>
      <span className="flex items-start gap-1.5 text-muted-foreground">
        <Lightbulb className="mt-0.5 size-3.5 shrink-0" />
        <span className="break-words">
          {[like.car.make, like.car.model, like.car.plate].filter(Boolean).join(' ')} took: {takesText(like.takes) || like.takes.note}
        </span>
      </span>
    </>
  );
}

/** Starts a search, with the engine code first: the answers often depend on it. */
function FindOnlineForm({ car, hadCode, startCode, codes, onDone }: { car: Car; hadCode: string; startCode: string; codes: string[]; onDone: () => void }) {
  const start = useStartSpecLookup();
  const [code, setCode] = useState(startCode);
  const [error, setError] = useState<string | null>(null);
  const about = [carTitle(car), car.engine, car.fuel].filter(Boolean).join(' · ');

  const submit = async () => {
    setError(null);
    if (code.trim().length > 40) return setError('The engine code: at most 40 letters');
    try {
      await start.mutateAsync({ carId: car.id, engineCode: code, hadCode });
      toast.success('Searching online. It takes a minute or two.');
      onDone();
    } catch (e) {
      setError(syncErrorMessage(e));
    }
  };

  return (
    <FieldGroup>
      <FieldDescription>
        It fills in what this car doesn’t know yet, each with a link to the page it came from. What you or a service entered stays as it is; where the internet
        says something else, it shows next to it.
      </FieldDescription>
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        {about}
        <span className="block text-xs text-muted-foreground">Only this and the engine code are sent: no plate, VIN or owner.</span>
      </p>
      {!car.engine && <FieldDescription>Add the engine on the car first (Edit) for answers that fit.</FieldDescription>}
      <Field>
        <FieldLabel htmlFor="find-code">Engine code (makes it surer)</FieldLabel>
        <Input id="find-code" placeholder="e.g. ASZ" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
        <FieldDescription>On the engine, on the data sticker in the service book or in the spare-wheel well.</FieldDescription>
        {codes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {codes.map((c) => (
              <Button key={c} type="button" variant="outline" size="sm" className="h-7 rounded-full px-2.5 text-xs" onClick={() => setCode(c)}>
                {c}
              </Button>
            ))}
          </div>
        )}
      </Field>
      <FieldDescription>
        It takes a minute or two and costs about $0.30 to $1 from the Claude account’s credit. Free instead: open an item and use Look it up (its repair manual
        page or Google).
      </FieldDescription>
      {error && <FieldError>{error}</FieldError>}
      <Button size="lg" disabled={start.isPending} onClick={() => void submit()}>
        {start.isPending ? <Loader2 className="animate-spin" /> : <Globe />}
        Search
      </Button>
    </FieldGroup>
  );
}

/** Writes what the car takes of one item: its fields (not a visit's readings), how much and a note. */
function SpecForm({
  car,
  row,
  online,
  engineCode,
  fields,
  written,
  onDone,
}: {
  car: Car;
  row: Row;
  online: Online | null;
  engineCode: string;
  fields: ItemField[];
  written: boolean;
  onDone: () => void;
}) {
  const save = useSaveCarSpec();
  const suggestionsOf = useDetailSuggestions();
  const asks = fields.length ? specFields(fields) : TEXT_FIELD;
  // starts with what the car takes, else what the search found, else what the car like it took
  const fromOnline = !row.takes && online ? online : null;
  const start = row.takes ?? fromOnline?.takes ?? row.like?.takes ?? null;
  const [values, setValues] = useState<Details>(() => {
    if (!start) return {};
    if (!fields.length) return start.summary ? { text: start.summary } : {};
    return { ...parseDetails(start.details) };
  });
  const unit = row.unit ?? start?.unit ?? null;
  const [qty, setQty] = useState(start?.qty != null ? String(start.qty) : '');
  const [note, setNote] = useState(row.takes?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const foundAt = row.takes?.foundAt ?? fromOnline?.takes.foundAt ?? null;

  const submit = async (clear = false) => {
    setError(null);
    let details: Details = {};
    let amount: number | null = null;
    if (!clear) {
      const cleaned = cleanDetails(asks, values);
      if ('error' in cleaned) return setError(cleaned.error);
      details = cleaned.details;
      if (qty.trim()) {
        const milli = parseQuantity(qty);
        if (milli === null || milli <= 0) return setError('How much: a number, like 4.3');
        amount = Number(milliToInput(milli));
      }
    }
    try {
      await save.mutateAsync({ carId: car.id, name: row.name, details, qty: amount, unit: amount !== null ? unit : null, note: clear ? null : note.trim() || null });
      toast.success(clear ? 'Cleared' : 'Saved');
      onDone();
    } catch (e) {
      setError(syncErrorMessage(e));
    }
  };

  // free: the item in the car's repair manual, and a Google search for exactly this car and item
  const topic = lookupTopic(row.name);
  const web = webQuery(car, [engineCode, topic.web].filter(Boolean).join(' '));

  return (
    <FieldGroup>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Look it up:</span>
        {car.make && car.model && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/cars/${car.id}/manual?q=${encodeURIComponent(topic.manual)}`}>
              <BookOpen /> Repair manual
            </Link>
          </Button>
        )}
        <Button asChild variant="outline" size="sm">
          <a href={googleUrl(web)} target="_blank" rel="noreferrer noopener">
            <Search /> Google
          </a>
        </Button>
      </div>
      {foundAt !== null && (
        <FieldDescription className="flex items-start gap-1.5">
          <Globe className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Found online{foundAt && <> at <Source url={foundAt} /></>}
            {fromOnline?.note ? ` (${fromOnline.note})` : ''}. Check it fits this car; saving makes it yours.
          </span>
        </FieldDescription>
      )}
      {!row.takes && !fromOnline && row.like && (
        <FieldDescription className="flex items-start gap-1.5">
          <Lightbulb className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Filled in from our {[row.like.car.year, row.like.car.make, row.like.car.model, row.like.car.plate].filter(Boolean).join(' ')}
            {row.like.car.engine ? ` (${row.like.car.engine})` : ''}. Check it fits this car before you save.
          </span>
        </FieldDescription>
      )}
      {fields.length > 0 && start?.summary && Object.keys(start.details).length === 0 && <FieldDescription>Written before: {start.summary}</FieldDescription>}
      <div className="grid grid-cols-2 gap-3">
        <FieldCells fields={asks} values={values} onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))} suggestions={(key) => suggestionsOf(row.name, key)} />
        {(unit || start?.qty != null) && (
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted-foreground">How much it takes</span>
            <SuffixInput className="h-9" suffix={unit ?? ''} inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
        )}
      </div>
      <Field>
        <FieldLabel htmlFor="spec-note">Note (optional)</FieldLabel>
        <Input id="spec-note" placeholder="Anything to remember about it" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <FieldError>{error}</FieldError>}
      <Button size="lg" disabled={save.isPending} onClick={() => void submit()}>
        {save.isPending && <Loader2 className="animate-spin" />}
        Save
      </Button>
      {written && (
        <Button type="button" variant="ghost" disabled={save.isPending} onClick={() => void submit(true)}>
          Clear what’s written here
        </Button>
      )}
      {written && <FieldDescription>Clearing it shows what the services say again.</FieldDescription>}
    </FieldGroup>
  );
}
