// What's due on our cars (docs/PLAN.md §14, R7-4): from the newest entry of each kind, against each car's highest
// known mileage. Private cars' entries only reach their owner (the database's privacy).
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { latestMileage } from '@/domain/carServices';
import { formatDate, todayIso } from '@/domain/dates';
import { formatInteger } from '@/domain/quantity';
import { entryKind } from '@/domain/carEntries';
import { daysText, dueItems, type DueItem } from '@/domain/due';
import { useJobs } from '@/features/jobs/api';
import { useCars, type Car } from './api';

export function useDueEntries() {
  return useQuery({
    queryKey: ['due-entries'],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('car_services')
        .select('id, car_id, kind, performed_on, created_at, valid_until, next_due_on, next_due_km, mileage_km, lines:car_service_lines(kind, name, next_due_on, next_due_km)');
      if (error) throw error;
      return data;
    },
  });
}

export interface CarDue extends DueItem {
  car: Car;
}

/** Everything due, most urgent first, with its car (cars that are sold or gone are left out). */
export function useDue(): { items: CarDue[]; ready: boolean } {
  const entries = useDueEntries();
  const cars = useCars();
  const jobs = useJobs();
  return useMemo(() => {
    const byId = new Map((cars.data ?? []).map((c) => [c.id, c]));
    const km = new Map<string, number | null>();
    for (const car of cars.data ?? []) {
      const points = [
        { km: car.mileage_km, date: null },
        ...(entries.data ?? []).filter((e) => e.car_id === car.id).map((e) => ({ km: e.mileage_km, date: e.performed_on })),
        ...(jobs.data ?? []).filter((j) => j.car_id === car.id).map((j) => ({ km: j.mileage_km, date: j.done_on })),
      ];
      km.set(car.id, latestMileage(points)?.km ?? null);
    }
    const items = dueItems(entries.data ?? [], km, todayIso())
      .map((i) => ({ ...i, car: byId.get(i.carId)! }))
      .filter((i) => i.car && !i.car.sale_date && i.car.status !== 'scrapped');
    return { items, ready: entries.isSuccess && cars.isSuccess };
  }, [entries.data, entries.isSuccess, cars.data, cars.isSuccess, jobs.data]);
}

/** A reminder's key in a list (an entry can have one per item). */
export const dueKey = (i: Pick<DueItem, 'entryId' | 'item'>) => `${i.entryId}|${i.item ?? ''}`;

/** What a reminder is about: "Engine oil", "Inspection", "Tyres swap" */
export function dueLabel(i: Pick<DueItem, 'kind' | 'item'>): string {
  return i.item ?? `${entryKind(i.kind).label}${i.kind === 'tyres' ? ' swap' : ''}`;
}

/** "Inspection · valid until 28.12.2026 · in 27 days", "Engine oil · at 256 800 km · 800 km to go" */
export function dueSummary(i: Pick<DueItem, 'kind' | 'item' | 'date' | 'km' | 'daysLeft' | 'kmLeft'>): string {
  const what = i.kind === 'inspection' || i.kind === 'insurance' ? 'valid until' : i.kind === 'tyres' ? 'on' : 'due';
  const when = [i.date && `${what} ${formatDate(i.date)}`, i.km != null && `${i.date ? 'or ' : ''}at ${formatInteger(i.km)} km`].filter(Boolean);
  const left = [
    i.daysLeft !== null && daysText(i.daysLeft),
    i.kmLeft !== null && (i.kmLeft > 0 ? `${formatInteger(i.kmLeft)} km to go` : `${formatInteger(-i.kmLeft)} km over`),
  ].filter(Boolean);
  return [dueLabel(i), when.join(' '), left.join(', ')].filter(Boolean).join(' · ');
}

/** A car's most urgent reminder, for its card and page. */
export function useCarDue(): Map<string, CarDue> {
  const { items } = useDue();
  return useMemo(() => {
    const first = new Map<string, CarDue>();
    for (const i of items) if (!first.has(i.carId)) first.set(i.carId, i);
    return first;
  }, [items]);
}
