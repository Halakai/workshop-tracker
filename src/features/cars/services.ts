// Services and parts of a car (docs/PLAN.md §13, V2): the database side.
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { errorMessage } from '@/lib/errors';
import type { Json, Tables, TablesInsert, TablesUpdate } from '@/lib/database.types';
import { entryTitle, entryTotal, pricesByName } from '@/domain/carEntries';
import { parseDetails, parseFields, type Details } from '@/domain/serviceItems';
import { todayIso } from '@/domain/dates';
import { buildUseOnCar } from '@/domain/stock';
import { stockOf, usePostMovement, type Item } from '@/features/inventory/api';
import { carKeys, useCarMoney, useCarStock } from './api';

export type ServiceType = Tables<'service_types'>;

export const serviceKeys = {
  types: ['service_types'] as const,
  services: (carId: string) => ['car-services', carId] as const,
  parts: (carId: string) => ['car-parts', carId] as const,
};

export function useServiceTypes() {
  return useQuery({
    queryKey: serviceKeys.types,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_types').select('*').order('sort_order').order('name');
      if (error) throw error;
      return data;
    },
  });
}

/** A car's entries (services, inspections, insurance, tyres, repairs), newest first, each with its lines. */
export function useCarServices(carId: string | undefined) {
  return useQuery({
    queryKey: serviceKeys.services(carId ?? ''),
    enabled: Boolean(carId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_services')
        .select('*, type:service_types(id, name), lines:car_service_lines(*)')
        .eq('car_id', carId!)
        .order('performed_on', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data.map((s) => ({ ...s, lines: [...(s.lines ?? [])].sort((a, b) => a.sort_order - b.sort_order) }));
    },
  });
}
export type CarService = NonNullable<ReturnType<typeof useCarServices>['data']>[number];
export type EntryLine = CarService['lines'][number];

/** The service checklist (Lists → Service checklist), each item with its fields read. */
export function useServiceItems() {
  return useQuery({
    queryKey: ['service-items'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_items').select('*').order('sort_order').order('name');
      if (error) throw error;
      return data.map((i) => ({ ...i, itemFields: parseFields(i.fields) }));
    },
  });
}
export type ServiceItem = NonNullable<ReturnType<typeof useServiceItems>['data']>[number];

/** Which items each kind of service ticks (its template). */
export function useServiceTypeItems() {
  return useQuery({
    queryKey: ['service-type-items'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('service_type_items').select('service_type_id, service_item_id');
      if (error) throw error;
      return data;
    },
  });
}

/** Values typed into an item's fields before (by item and field), to suggest them again. */
export function useDetailSuggestions() {
  const lines = useQuery({
    queryKey: ['entry-details'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [entries, specs] = await Promise.all([
        supabase.from('car_service_lines').select('name, details').eq('kind', 'item').neq('details', '{}'),
        supabase.from('car_specs').select('name, details'),
      ]);
      if (entries.error) throw entries.error;
      if (specs.error) throw specs.error;
      return [...entries.data, ...specs.data];
    },
  });
  return useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const l of lines.data ?? []) {
      for (const [key, value] of Object.entries(parseDetails(l.details))) {
        const k = `${l.name.trim().toLowerCase()}|${key}`;
        if (!map.has(k)) map.set(k, new Set());
        map.get(k)!.add(value);
      }
    }
    return (item: string, key: string) => [...(map.get(`${item.trim().toLowerCase()}|${key}`) ?? [])].sort((a, b) => a.localeCompare(b));
  }, [lines.data]);
}

/** What a car takes written on the car, without an entry (docs/PLAN.md §15, P1b). */
export function useCarSpecs(carId: string | undefined) {
  return useQuery({
    queryKey: ['car-specs', carId ?? ''],
    enabled: Boolean(carId),
    queryFn: async () => {
      const { data, error } = await supabase.from('car_specs').select('*').eq('car_id', carId!);
      if (error) throw error;
      return data;
    },
  });
}
export type CarSpec = Tables<'car_specs'>;

/** Every car's item lines and written values: what our other cars like this one took. */
export function useAllTakes(enabled = true) {
  return useQuery({
    queryKey: ['all-takes'],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [entries, specs] = await Promise.all([
        supabase.from('car_services').select('car_id, performed_on, created_at, mileage_km, lines:car_service_lines(kind, name, detail, details, qty, unit)'),
        supabase.from('car_specs').select('*'),
      ]);
      if (entries.error) throw entries.error;
      if (specs.error) throw specs.error;
      return { entries: entries.data, specs: specs.data };
    },
  });
}

/** Writes what a car takes on the car; with nothing left in it, the car's entries show again. */
export function useSaveCarSpec() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { carId: string; name: string; details: Details; qty: number | null; unit: string | null; note: string | null }) => {
      const { error } = await supabase.rpc('save_car_spec', {
        p_car_id: args.carId,
        p_name: args.name,
        p_details: args.details,
        p_qty: args.qty as number,
        p_unit: args.unit as string,
        p_note: args.note as string,
      });
      if (error) throw error;
    },
    onSettled: (_data, _error, args) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['car-specs', args.carId] }),
        queryClient.invalidateQueries({ queryKey: ['all-takes'] }),
        queryClient.invalidateQueries({ queryKey: ['entry-details'] }),
      ]),
  });
}

/** A search still running (one that says so after 5 minutes was cut off). */
export const lookupRunning = (l: { status: string; created_at: string }) => l.status === 'running' && Date.now() - Date.parse(l.created_at) < 5 * 60_000;

/** "Find online" searches of a car (docs/PLAN.md §15, P1c), newest first; followed every 3 s while one runs. */
export function useSpecLookups(carId: string | undefined) {
  return useQuery({
    queryKey: ['spec-lookups', carId ?? ''],
    enabled: Boolean(carId),
    queryFn: async () => {
      const { data, error } = await supabase.from('spec_lookups').select('*').eq('car_id', carId!).order('created_at', { ascending: false }).limit(5);
      if (error) throw error;
      return data;
    },
    refetchInterval: (query) => (query.state.data?.[0] && lookupRunning(query.state.data[0]) ? 3000 : false),
  });
}
export type SpecLookup = Tables<'spec_lookups'>;

/** Starts a search: the engine code typed in goes on the sheet first (it makes the answers surer). */
export function useStartSpecLookup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (args: { carId: string; engineCode: string; hadCode: string }) => {
      const code = args.engineCode.trim().toUpperCase();
      if (code !== args.hadCode.trim().toUpperCase()) {
        const { error } = await supabase.rpc('save_car_spec', { p_car_id: args.carId, p_name: 'Engine code', p_details: code ? { code } : {} });
        if (error) throw error;
      }
      const { data, error } = await supabase.functions.invoke('spec-lookup', { body: { car_id: args.carId } });
      if (error) throw new Error(await errorMessage(error));
      return data as { id: string };
    },
    onSettled: (_data, _error, args) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['spec-lookups', args.carId] }),
        queryClient.invalidateQueries({ queryKey: ['car-specs', args.carId] }),
      ]),
  });
}

/** Earlier entries' prices by line name: each line starts with last time's price. */
export function useEntryPrices() {
  const lines = useQuery({
    queryKey: ['entry-prices'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('car_service_lines').select('name, price_cents, created_at, source').not('price_cents', 'is', null);
      if (error) throw error;
      return data;
    },
  });
  // what stock cost us isn't a price anybody asked
  return useMemo(() => pricesByName((lines.data ?? []).filter((l) => l.source !== 'stock')), [lines.data]);
}

/** An entry's title, with a tyre entry's jobs. */
export function entryTitleOf(s: Pick<CarService, 'kind' | 'description' | 'type' | 'result' | 'cover' | 'system' | 'problem' | 'lines'>): string {
  return entryTitle(s, s.kind === 'tyres' ? s.lines.filter((l) => l.kind !== 'item').map((l) => l.name) : []);
}

export interface EntryStockPart {
  item: Item;
  qtyMilli: number;
  name: string;
  detail: string | null;
  details: Details;
  nextDueOn: string | null;
  nextDueKm: number | null;
}

export interface SaveEntryArgs {
  id?: string;
  car: { id: string };
  entry: Record<string, unknown>;
  lines: Record<string, unknown>[];
  paidBy: string | null;
  tyres: Record<string, unknown> | null;
  /** parts from workshop stock to post and add (new ones only) */
  stock: EntryStockPart[];
  /** a new entry's: made once per form, so saving it again (a retry after a lost reply) doesn't make a second one */
  requestId: string | null;
}

/**
 * Saves an entry with its lines, its money (the workshop's cars) and tyre sets, then posts the parts taken from
 * workshop stock and adds them to it.
 */
export function useSaveEntry() {
  const invalidate = useInvalidate();
  const post = usePostMovement();
  return useMutation({
    mutationFn: async (a: SaveEntryArgs) => {
      const { data: id, error } = await supabase.rpc('save_car_service', {
        p_id: (a.id ?? null) as unknown as string,
        p_car_id: a.car.id,
        p_entry: a.entry as Json,
        p_lines: a.lines as Json,
        p_paid_by: (a.paidBy ?? null) as unknown as string,
        p_tyres: (a.tyres ?? null) as unknown as Json,
        p_request_id: (a.requestId ?? null) as unknown as string,
      });
      if (error) throw error;
      const failed: string[] = [];
      for (const s of a.stock) {
        try {
          const movementId = await post.mutateAsync({
            itemId: s.item.id,
            build: (fresh) => buildUseOnCar({ stock: stockOf(fresh), qty: s.qtyMilli, carId: a.car.id, occurredOn: String(a.entry.performed_on ?? todayIso()) }),
          });
          const { error: lineError } = await supabase.rpc('add_service_stock_line', {
            p_service_id: id,
            p_movement_id: movementId,
            p_name: s.name,
            p_detail: (s.detail ?? null) as unknown as string,
            p_details: s.details,
            p_next_due_on: (s.nextDueOn ?? null) as unknown as string,
            p_next_due_km: (s.nextDueKm ?? null) as unknown as number,
          });
          if (lineError) throw lineError;
        } catch (e) {
          failed.push(`${s.name}: ${(e as Error).message}`);
        }
      }
      if (failed.length) throw new Error(`Saved, but not the parts from stock — ${failed.join('; ')}`);
      return id;
    },
    onSettled: (_d, _e, a) => invalidate(a.car.id),
  });
}

/** Takes a part from stock out of its entry (it stays used on the car, outside an entry). */
export function useRemoveStockLine() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ carId, line }: { carId: string; line: EntryLine }) => {
      const { data, error } = await supabase.from('car_service_lines').delete().eq('id', line.id).select('id');
      if (error) throw error;
      if (!data.length) throw new Error('This car is settled; its entries can’t be changed anymore.');
      if (line.stock_movement_id) {
        const { error: fileError } = await supabase.rpc('set_movement_service', { p_movement_id: line.stock_movement_id, p_service_id: null as unknown as string });
        if (fileError) throw fileError;
      }
      return carId;
    },
    onSuccess: (_d, { carId }) => invalidate(carId),
  });
}

export function useCarParts(carId: string | undefined) {
  return useQuery({
    queryKey: serviceKeys.parts(carId ?? ''),
    enabled: Boolean(carId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_parts')
        .select('*, brand:brands(id, name)')
        .eq('car_id', carId!)
        .order('bought_on', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}
export type CarPart = NonNullable<ReturnType<typeof useCarParts>['data']>[number];

/** Garages, stations or insurers typed on earlier entries of a kind (type-ahead). */
export function useGarages(kind?: string) {
  const all = useQuery({
    queryKey: ['car-service-garages'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('car_services').select('garage, kind').not('garage', 'is', null);
      if (error) throw error;
      return data;
    },
  });
  return useMemo(() => {
    const rows = (all.data ?? []).filter((r) => !kind || r.kind === kind);
    return [...new Set(rows.map((r) => r.garage).filter((g): g is string => Boolean(g)))].sort((a, b) => a.localeCompare(b));
  }, [all.data, kind]);
}

/**
 * What is filed under each service of a car, and its total: costs and stock (workshop cars), parts and stock
 * (members' cars), and the work price.
 */
export function useServiceMoney(car: { id: string; owner_kind: string }) {
  const money = useCarMoney(car.owner_kind === 'workshop' ? car.id : undefined);
  const stock = useCarStock(car.owner_kind === 'customer' ? undefined : car.id);
  const parts = useCarParts(car.owner_kind === 'member' ? car.id : undefined);
  const ready = (car.owner_kind !== 'workshop' || money.isSuccess) && (car.owner_kind === 'customer' || stock.isSuccess) && (car.owner_kind !== 'member' || parts.isSuccess);
  const of = (serviceId: string) => ({
    costs: (money.data ?? []).filter((r) => r.service_id === serviceId),
    stock: (stock.data ?? []).filter((r) => r.service_id === serviceId),
    parts: (parts.data ?? []).filter((p) => p.service_id === serviceId),
  });
  const total = (s: { id: string; labor_cents: number | null; lines: EntryLine[] }) => {
    const filed = of(s.id);
    return (
      (s.labor_cents ?? 0) +
      entryTotal({
        workshop: car.owner_kind === 'workshop',
        lines: s.lines,
        costs: filed.costs.map((r) => r.amount_cents),
        stock: filed.stock.map((r) => -r.value_delta_cents),
        parts: filed.parts.map((p) => p.price_cents),
      })
    );
  };
  return { ready, of, total, money: money.data ?? [], stock: stock.data ?? [], parts: parts.data ?? [] };
}

/** "Small service: oil and filters", "Inspection · passed" — what an entry was. */
export function serviceTitle(s: Pick<CarService, 'kind' | 'description' | 'type' | 'result' | 'cover' | 'system' | 'problem' | 'lines'>): string {
  return entryTitleOf(s);
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return (carId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: serviceKeys.services(carId) }),
      queryClient.invalidateQueries({ queryKey: serviceKeys.parts(carId) }),
      queryClient.invalidateQueries({ queryKey: carKeys.money(carId) }),
      queryClient.invalidateQueries({ queryKey: carKeys.stock(carId) }),
      queryClient.invalidateQueries({ queryKey: carKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['suppliers'] }),
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['items'] }),
      queryClient.invalidateQueries({ queryKey: ['entry-prices'] }),
      queryClient.invalidateQueries({ queryKey: ['entry-details'] }),
      queryClient.invalidateQueries({ queryKey: ['all-takes'] }),
      queryClient.invalidateQueries({ queryKey: ['car-service-garages'] }),
      queryClient.invalidateQueries({ queryKey: ['due-entries'] }),
    ]);
}

export function useSaveService() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: TablesInsert<'car_services'> }) => {
      if (id) {
        const { car_id: _car, ...editable } = values;
        const { data, error } = await supabase.from('car_services').update(editable as TablesUpdate<'car_services'>).eq('id', id).select().single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase.from('car_services').insert(values).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (s) => invalidate(s.car_id),
  });
}

export function useDeleteService() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (s: { id: string; car_id: string }) => {
      const { error } = await supabase.from('car_services').delete().eq('id', s.id);
      if (error) throw error;
    },
    onSuccess: (_d, s) => invalidate(s.car_id),
  });
}

export function useSavePart() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async ({ id, values }: { id?: string; values: TablesInsert<'car_parts'> }) => {
      if (id) {
        const { car_id: _car, ...editable } = values;
        const { data, error } = await supabase.from('car_parts').update(editable as TablesUpdate<'car_parts'>).eq('id', id).select().single();
        if (error) throw error;
        return data;
      }
      const { data, error } = await supabase.from('car_parts').insert(values).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (p) => invalidate(p.car_id),
  });
}

export function useDeletePart() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (p: { id: string; car_id: string }) => {
      const { error } = await supabase.from('car_parts').delete().eq('id', p.id);
      if (error) throw error;
    },
    onSuccess: (_d, p) => invalidate(p.car_id),
  });
}

/** Files a cost (a transaction or a use of stock) under a service of its car, or takes it out (null). */
export function useFileCost() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: async (args: { carId: string; serviceId: string | null } & ({ transactionId: string } | { movementId: string })) => {
      if ('transactionId' in args) {
        const { data, error } = await supabase.from('transactions').update({ service_id: args.serviceId }).eq('id', args.transactionId).select('id');
        if (error) throw error;
        if (!data.length) throw new Error('This car is settled; its costs can’t be changed anymore.');
      } else {
        // null takes it out of its service (the generated types don't know the argument can be null)
        const { error } = await supabase.rpc('set_movement_service', { p_movement_id: args.movementId, p_service_id: args.serviceId as string });
        if (error) throw error;
      }
    },
    onSuccess: (_d, args) => invalidate(args.carId),
  });
}
