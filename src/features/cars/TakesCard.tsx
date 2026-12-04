import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Droplet, Lightbulb, Loader2, Plus, Send } from 'lucide-react';
import { FormDrawer } from '@/components/FormDrawer';
import { SuffixInput } from '@/components/SuffixInput';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { partSummary } from '@/domain/carParts';
import { carSheet, sheetText, takesText, type SheetRow } from '@/domain/carSheet';
import { carTitle } from '@/domain/cars';
import { formatDate } from '@/domain/dates';
import { formatInteger, milliToInput, parseQuantity } from '@/domain/quantity';
import { carTakes, cleanDetails, sameName, specFields, type Details, type ItemField, type Takes } from '@/domain/serviceItems';
import { syncErrorMessage } from '@/lib/errors';
import { useCars, type Car } from './api';
import { FieldCells } from './ItemFields';
import { useAllTakes, useCarParts, useCarServices, useCarSpecs, useDetailSuggestions, useSaveCarSpec, useServiceItems } from './services';

/** A part the checklist doesn't know (a repair's clutch kit): one box for what it is. */
const TEXT_FIELD: ItemField[] = [{ key: 'text', label: 'Brand, spec or part no.', type: 'text' }];

type Row = SheetRow<Car>;

/**
 * What this car takes (docs/PLAN.md §15, P1 + P1b): every checklist item in its section, from the car's entries or
 * written on the car, the tyres on it, and for what isn't known yet what our other cars like it took. A row opens
 * its form; what's saved there starts the next service too.
 */
export function TakesCard({ car }: { car: Car }) {
  const services = useCarServices(car.id);
  const specs = useCarSpecs(car.id);
  const checklist = useServiceItems().data;
  const parts = useCarParts(car.owner_kind === 'customer' ? undefined : car.id);
  const cars = useCars().data;
  const all = useAllTakes().data;
  const [editing, setEditing] = useState<Row | null>(null);

  const fieldsOf = (name: string) => checklist?.find((c) => sameName(c.name, name))?.itemFields ?? [];
  const sheet = useMemo(() => {
    if (!checklist) return [];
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
    return carSheet({ car, items: checklist, takes, others });
  }, [checklist, services.data, specs.data, cars, all, car]);

  const tyres = (parts.data ?? []).find((p) => p.kind === 'tyres' && p.state === 'fitted');
  const tyresText = tyres ? [tyres.name, partSummary(tyres.kind, tyres.details), tyres.brand?.name].filter(Boolean).join(' · ') : null;
  if (!checklist) return null;

  const known = sheet.reduce((n, s) => n + s.rows.filter((r) => r.takes).length, 0);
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
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Droplet className="size-4 text-muted-foreground" /> What this car takes
        </CardTitle>
        {known > 0 && (
          <Button variant="ghost" size="sm" className="-my-1" onClick={() => void send()}>
            <Send /> Send
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {known === 0 && <p className="text-sm text-muted-foreground">Nothing yet. Tap what you know, or it fills in from the services.</p>}
        {sheet.map((s) => {
          const shown = s.rows.filter((r) => r.takes || r.like);
          const unknown = s.rows.filter((r) => !r.takes && !r.like);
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
                {shown.map((r) => (
                  <li key={r.name}>
                    <button type="button" className="flex w-full flex-col py-2 text-left" onClick={() => setEditing(r)}>
                      {r.takes ? <Known row={r} takes={r.takes} /> : <Like row={r} />}
                    </button>
                  </li>
                ))}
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
            fields={fieldsOf(editing.name)}
            written={(specs.data ?? []).some((s) => sameName(s.name, editing.name))}
            onDone={() => setEditing(null)}
          />
        )}
      </FormDrawer>
    </Card>
  );
}

function Known({ row, takes }: { row: Row; takes: Takes }) {
  const amount = takesText({ ...takes, summary: null });
  return (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium">{row.name}</span>
        {amount && <span className="shrink-0 tabular-nums">{amount}</span>}
      </div>
      {takes.summary && <span className="break-words">{takes.summary}</span>}
      {takes.note && <span className="break-words text-muted-foreground italic">{takes.note}</span>}
      <span className="text-xs text-muted-foreground">
        {takes.written ? `Written ${formatDate(takes.on)}` : [formatDate(takes.on), takes.km != null && `${formatInteger(takes.km)} km`].filter(Boolean).join(' · ')}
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

/** Writes what the car takes of one item: its fields (not a visit's readings), how much and a note. */
function SpecForm({ car, row, fields, written, onDone }: { car: Car; row: Row; fields: ItemField[]; written: boolean; onDone: () => void }) {
  const save = useSaveCarSpec();
  const suggestionsOf = useDetailSuggestions();
  const asks = fields.length ? specFields(fields) : TEXT_FIELD;
  // starts with what the car takes, else what the car like it took
  const start = row.takes ?? row.like?.takes ?? null;
  const [values, setValues] = useState<Details>(() => {
    if (!start) return {};
    if (!fields.length) return start.summary ? { text: start.summary } : {};
    return { ...start.details };
  });
  const unit = row.unit ?? start?.unit ?? null;
  const [qty, setQty] = useState(start?.qty != null ? String(start.qty) : '');
  const [note, setNote] = useState(row.takes?.note ?? '');
  const [error, setError] = useState<string | null>(null);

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

  return (
    <FieldGroup>
      {!row.takes && row.like && (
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
