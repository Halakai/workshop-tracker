// Lists → Kinds of service and Service checklist (docs/PLAN.md §15, P1): a kind of service with the items it ticks,
// and a checklist item with its fields, how often it's due and which engines it's for. Everyone can add; only an
// admin can change or delete (RLS enforces it too).
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { FormDrawer } from '@/components/FormDrawer';
import { SuffixInput } from '@/components/SuffixInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { supabase } from '@/lib/supabase';
import { syncErrorMessage } from '@/lib/errors';
import type { Json } from '@/lib/database.types';
import { FIELD_TYPES, fieldKey, type FieldType, type ItemField } from '@/domain/serviceItems';
import { SECTIONS, sectionOf, type Section } from '@/domain/carSheet';
import { formatInteger } from '@/domain/quantity';
import { useServiceItems, useServiceTypeItems, type ServiceItem, type ServiceType } from '@/features/cars/services';

const chip = 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

function duplicateMessage(e: unknown, what: string) {
  const err = e as { code?: string };
  if (err?.code === '23505') return `That ${what} already exists.`;
  return syncErrorMessage(e);
}

function useInvalidateServiceLists() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['service_types'] }),
      queryClient.invalidateQueries({ queryKey: ['service-type-items'] }),
      queryClient.invalidateQueries({ queryKey: ['service-items'] }),
    ]);
}

/** "every 15 000 km / 12 months" */
export function intervalText(i: { interval_km: number | null; interval_months: number | null }): string | null {
  const parts = [i.interval_km != null && `${formatInteger(i.interval_km)} km`, i.interval_months != null && `${i.interval_months} months`].filter(Boolean);
  return parts.length ? `every ${parts.join(' / ')}` : null;
}

// ---------------------------------------------------------------------------
// A kind of service and its template
// ---------------------------------------------------------------------------

export function ServiceTypeDrawer({
  open,
  type,
  usedBy,
  isAdmin,
  onClose,
}: {
  open: boolean;
  /** null: a new one */
  type: ServiceType | null;
  usedBy: number;
  isAdmin: boolean;
  onClose: () => void;
}) {
  return (
    <FormDrawer open={open} onOpenChange={(o) => !o && onClose()} title={type ? 'Kind of service' : 'New kind of service'} description="Picking it on an entry ticks these items.">
      {open && <ServiceTypeForm key={type?.id ?? 'new'} type={type} usedBy={usedBy} isAdmin={isAdmin} onDone={onClose} />}
    </FormDrawer>
  );
}

function ServiceTypeForm({ type, usedBy, isAdmin, onDone }: { type: ServiceType | null; usedBy: number; isAdmin: boolean; onDone: () => void }) {
  const checklist = useServiceItems().data ?? [];
  const links = useServiceTypeItems().data ?? [];
  const had = type ? links.filter((l) => l.service_type_id === type.id).map((l) => l.service_item_id) : [];
  const [name, setName] = useState(type?.name ?? '');
  const [picked, setPicked] = useState<string[]>(had);
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidateServiceLists();
  const editable = !type || isAdmin;

  const save = useMutation({
    mutationFn: async () => {
      let id = type?.id;
      if (!type) {
        const { data, error } = await supabase.from('service_types').insert({ name: name.trim(), sort_order: 80 }).select().single();
        if (error) throw error;
        id = data.id;
      } else if (name.trim() !== type.name) {
        const { data, error } = await supabase.from('service_types').update({ name: name.trim() }).eq('id', type.id).select();
        if (error) throw error;
        if (!data.length) throw new Error('Only an admin can change it.');
      }
      const add = picked.filter((p) => !had.includes(p));
      const remove = had.filter((h) => !picked.includes(h));
      if (add.length) {
        const { error } = await supabase.from('service_type_items').insert(add.map((service_item_id) => ({ service_type_id: id!, service_item_id })));
        if (error) throw error;
      }
      if (remove.length) {
        const { data, error } = await supabase.from('service_type_items').delete().eq('service_type_id', id!).in('service_item_id', remove).select('service_item_id');
        if (error) throw error;
        if (data.length < remove.length) throw new Error('Only an admin can take items off.');
      }
    },
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('service_types').delete().eq('id', type!.id).select();
      if (error) throw error;
      if (!data.length) throw new Error('Only an admin can delete it.');
    },
    onSettled: invalidate,
  });

  const submit = async () => {
    setError(null);
    if (!name.trim()) return setError('Give it a name');
    if (name.trim().length > 40) return setError('At most 40 letters');
    try {
      await save.mutateAsync();
      toast.success(type ? 'Saved' : `${name.trim()} added`);
      onDone();
    } catch (e) {
      setError(duplicateMessage(e, 'kind of service'));
    }
  };

  return (
    <FieldGroup>
      <Field>
        <FieldLabel htmlFor="service-type-name">Name</FieldLabel>
        <Input id="service-type-name" placeholder="e.g. Clutch, DPF cleaning" value={name} disabled={!editable} onChange={(e) => setName(e.target.value)} />
      </Field>
      <FieldSet>
        <FieldLegend>It ticks</FieldLegend>
        <ToggleGroup type="multiple" variant="outline" spacing={2} className="flex flex-wrap" value={picked} disabled={!editable} onValueChange={setPicked}>
          {checklist
            .filter((i) => i.on_services || picked.includes(i.id))
            .map((i) => (
            <ToggleGroupItem key={i.id} value={i.id} size="sm" className={chip}>
              {i.name}
            </ToggleGroupItem>
            ))}
        </ToggleGroup>
        <FieldDescription>Items for petrol or diesel engines only are left out on cars with the other fuel.</FieldDescription>
      </FieldSet>
      {error && <FieldError>{error}</FieldError>}
      {editable && (
        <Button size="lg" disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {type ? 'Save' : 'Add kind of service'}
        </Button>
      )}
      {type && isAdmin && (
        <div className="border-t pt-4">
          {usedBy > 0 ? (
            <p className="text-sm text-muted-foreground">
              Used on {usedBy} entr{usedBy === 1 ? 'y' : 'ies'}, so it can’t be deleted.
            </p>
          ) : (
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              disabled={remove.isPending}
              onClick={() =>
                remove.mutateAsync().then(
                  () => (toast.success(`${type.name} deleted`), onDone()),
                  (e) => toast.error(syncErrorMessage(e)),
                )
              }
            >
              <Trash2 /> Delete kind of service
            </Button>
          )}
        </div>
      )}
    </FieldGroup>
  );
}

// ---------------------------------------------------------------------------
// A checklist item: its fields, interval and engines
// ---------------------------------------------------------------------------

interface FieldDraft {
  /** kept for fields that exist, so what was filled in before still belongs to them */
  key: string | null;
  label: string;
  type: FieldType;
  unit: string;
  options: string;
  /** a reading taken at the visit: not what the car takes */
  measured: boolean;
  /** kept as it was (not edited here) */
  placeholder?: string;
  short?: string;
}

const draftOf = (f: ItemField): FieldDraft => ({
  key: f.key,
  label: f.label,
  type: f.type,
  unit: f.unit ?? '',
  options: (f.options ?? []).join(', '),
  measured: Boolean(f.measured),
  placeholder: f.placeholder,
  short: f.short,
});

export function ServiceItemDrawer({ open, item, isAdmin, onClose }: { open: boolean; item: ServiceItem | null; isAdmin: boolean; onClose: () => void }) {
  return (
    <FormDrawer open={open} onOpenChange={(o) => !o && onClose()} title={item ? item.name : 'New checklist item'} description="What a service can change, what it asks about it, and where it is in “What this car takes”.">
      {open && <ServiceItemForm key={item?.id ?? 'new'} item={item} isAdmin={isAdmin} onDone={onClose} />}
    </FormDrawer>
  );
}

function ServiceItemForm({ item, isAdmin, onDone }: { item: ServiceItem | null; isAdmin: boolean; onDone: () => void }) {
  const editable = !item || isAdmin;
  const [name, setName] = useState(item?.name ?? '');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [onlyFuel, setOnlyFuel] = useState(item?.only_fuel ?? 'any');
  const [section, setSection] = useState<Section>(sectionOf(item?.section));
  const [onServices, setOnServices] = useState(item?.on_services ?? true);
  const [everyKm, setEveryKm] = useState(item?.interval_km != null ? String(item.interval_km) : '');
  const [everyMonths, setEveryMonths] = useState(item?.interval_months != null ? String(item.interval_months) : '');
  const [fields, setFields] = useState<FieldDraft[]>(() => (item?.itemFields ?? []).map(draftOf));
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidateServiceLists();

  const setField = (index: number, change: Partial<FieldDraft>) => setFields((rows) => rows.map((r, i) => (i === index ? { ...r, ...change } : r)));

  const save = useMutation({
    mutationFn: async (values: {
      name: string;
      unit: string | null;
      only_fuel: string | null;
      interval_km: number | null;
      interval_months: number | null;
      fields: Json[];
      section: Section;
      on_services: boolean;
    }) => {
      if (!item) {
        const { error } = await supabase.from('service_items').insert({ ...values, sort_order: 200 });
        if (error) throw error;
        return;
      }
      const { data, error } = await supabase.from('service_items').update(values).eq('id', item.id).select();
      if (error) throw error;
      if (!data.length) throw new Error('Only an admin can change it.');
    },
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('service_items').delete().eq('id', item!.id).select();
      if (error) throw error;
      if (!data.length) throw new Error('Only an admin can delete it.');
    },
    onSettled: invalidate,
  });

  const submit = async () => {
    setError(null);
    if (!name.trim()) return setError('Give it a name');
    if (name.trim().length > 60) return setError('The name: at most 60 letters');
    const km = everyKm.replace(/\s/g, '');
    if (km && !/^\d{3,7}$/.test(km)) return setError('Every … km: whole kilometres, at least 100');
    const months = everyMonths.trim();
    if (months && !(/^\d{1,3}$/.test(months) && Number(months) >= 1 && Number(months) <= 240)) return setError('Every … months: 1 to 240');
    const out: ItemField[] = [];
    const taken = fields.map((f) => f.key).filter((k): k is string => Boolean(k));
    for (const f of fields) {
      const label = f.label.trim();
      if (!label) return setError('Give each field a name');
      const options = f.options
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
      if (f.type === 'choice' && options.length < 2) return setError(`${label}: at least two choices, separated by commas`);
      let key = f.key;
      if (!key) {
        key = fieldKey(label, taken);
        taken.push(key);
      }
      out.push({
        key,
        label,
        type: f.type,
        ...(f.type === 'number' && f.unit.trim() && { unit: f.unit.trim() }),
        ...(f.type !== 'number' && options.length > 0 && { options }),
        ...(f.placeholder && { placeholder: f.placeholder }),
        ...(f.short && { short: f.short }),
        ...(f.measured && { measured: true }),
      });
    }
    try {
      await save.mutateAsync({
        name: name.trim(),
        unit: unit.trim() || null,
        only_fuel: onlyFuel === 'any' ? null : onlyFuel,
        interval_km: km ? Number(km) : null,
        interval_months: months ? Number(months) : null,
        fields: out as unknown as Json[],
        section,
        on_services: onServices,
      });
      toast.success(item ? 'Saved' : `${name.trim()} added to the checklist`);
      onDone();
    } catch (e) {
      setError(duplicateMessage(e, 'checklist item'));
    }
  };

  return (
    <FieldGroup>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field>
          <FieldLabel htmlFor="service-item-name">Name</FieldLabel>
          <Input id="service-item-name" placeholder="e.g. DPF cleaning, AdBlue" value={name} disabled={!editable} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field>
          <FieldLabel htmlFor="service-item-unit">Counted in</FieldLabel>
          <Input id="service-item-unit" placeholder="e.g. L" value={unit} disabled={!editable} onChange={(e) => setUnit(e.target.value)} />
        </Field>
      </div>

      <Field>
        <FieldLabel>For</FieldLabel>
        <ToggleGroup type="single" variant="outline" spacing={2} className="flex w-full" value={onlyFuel} disabled={!editable} onValueChange={(v) => v && setOnlyFuel(v)}>
          {[
            ['any', 'Any engine'],
            ['petrol', 'Petrol only'],
            ['diesel', 'Diesel only'],
          ].map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} className={`flex-1 ${chip}`}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>

      <Field>
        <FieldLabel>In “What this car takes” under</FieldLabel>
        <ToggleGroup type="single" variant="outline" spacing={2} className="flex flex-wrap" value={section} disabled={!editable} onValueChange={(v) => v && setSection(v as Section)}>
          {SECTIONS.map((s) => (
            <ToggleGroupItem key={s.value} value={s.value} size="sm" className={chip}>
              {s.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>

      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={!onServices} disabled={!editable} onChange={(e) => setOnServices(!e.target.checked)} />
        <span>
          Only on the car’s sheet
          <span className="block text-muted-foreground">Not on a service’s checklist: something a car has rather than something a service changes (engine code, bulbs, wheels).</span>
        </span>
      </label>

      <FieldSet>
        <FieldLegend>Due again every</FieldLegend>
        <div className="grid grid-cols-2 gap-3">
          <SuffixInput aria-label="Every … km" suffix="km" inputMode="numeric" placeholder="—" value={everyKm} disabled={!editable} onChange={(e) => setEveryKm(e.target.value)} />
          <SuffixInput aria-label="Every … months" suffix="months" inputMode="numeric" placeholder="—" value={everyMonths} disabled={!editable} onChange={(e) => setEveryMonths(e.target.value)} />
        </div>
        <FieldDescription>Whichever comes first. Leave both empty for no reminder (pads and discs wear as they wear). A car’s own interval from last time comes first.</FieldDescription>
      </FieldSet>

      <FieldSet>
        <FieldLegend>What it asks</FieldLegend>
        {fields.length === 0 && <FieldDescription>Nothing yet: entries get one box for the brand, spec or part number.</FieldDescription>}
        <ul className="flex flex-col gap-2">
          {fields.map((f, index) => (
            <li key={index} className="flex flex-col gap-2 rounded-xl border p-3">
              <div className="flex items-center gap-2">
                <Input aria-label="Field name" placeholder="e.g. Part no., Thickness" className="h-9 flex-1" value={f.label} disabled={!editable} onChange={(e) => setField(index, { label: e.target.value })} />
                {editable && (
                  <Button type="button" variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`Remove ${f.label || 'field'}`} onClick={() => setFields((rows) => rows.filter((_, i) => i !== index))}>
                    <X />
                  </Button>
                )}
              </div>
              <ToggleGroup type="single" variant="outline" spacing={1} className="flex w-full" value={f.type} disabled={!editable} onValueChange={(v) => v && setField(index, { type: v as FieldType })}>
                {FIELD_TYPES.map((t) => (
                  <ToggleGroupItem key={t.value} value={t.value} size="sm" className={`flex-1 text-xs ${chip}`}>
                    {t.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {f.type === 'number' ? (
                <Input aria-label="Unit" placeholder="Unit, e.g. mm, %, Ah" className="h-9" value={f.unit} disabled={!editable} onChange={(e) => setField(index, { unit: e.target.value })} />
              ) : (
                <Input
                  aria-label={f.type === 'choice' ? 'Choices' : 'Suggestions'}
                  placeholder={f.type === 'choice' ? 'Choices, separated by commas' : 'Suggestions, separated by commas (optional)'}
                  className="h-9"
                  value={f.options}
                  disabled={!editable}
                  onChange={(e) => setField(index, { options: e.target.value })}
                />
              )}
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <input type="checkbox" className="size-4 accent-primary" checked={f.measured} disabled={!editable} onChange={(e) => setField(index, { measured: e.target.checked })} />
                Measured each time (stays on the entry, not what the car takes)
              </label>
            </li>
          ))}
        </ul>
        {editable && fields.length < 12 && (
          <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setFields((rows) => [...rows, { key: null, label: '', type: 'text', unit: '', options: '', measured: false }])}>
            <Plus /> Field
          </Button>
        )}
      </FieldSet>

      {error && <FieldError>{error}</FieldError>}
      {editable ? (
        <Button size="lg" disabled={save.isPending} onClick={() => void submit()}>
          {save.isPending && <Loader2 className="animate-spin" />}
          {item ? 'Save' : 'Add to the checklist'}
        </Button>
      ) : (
        <FieldDescription>Only an admin can change it.</FieldDescription>
      )}
      {item && isAdmin && (
        <div className="border-t pt-4">
          <Button
            type="button"
            variant="destructive"
            className="w-full"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutateAsync().then(
                () => (toast.success(`${item.name} deleted`), onDone()),
                (e) => toast.error(syncErrorMessage(e)),
              )
            }
          >
            <Trash2 /> Delete from the checklist
          </Button>
          <FieldDescription className="mt-2">Entries that have it keep it; it only stops being on the checklist.</FieldDescription>
        </div>
      )}
    </FieldGroup>
  );
}
