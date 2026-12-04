import { useMemo } from 'react';
import { Droplet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { partSummary } from '@/domain/carParts';
import { formatDate } from '@/domain/dates';
import { formatInteger, formatQuantity, toMilli } from '@/domain/quantity';
import { carTakes, sameName } from '@/domain/serviceItems';
import type { Car } from './api';
import { useCarParts, useCarServices, useServiceItems } from './services';

/**
 * What this car takes (docs/PLAN.md §15, P1): the newest of each item from its entries (oil 4.3 L 5W-30 VW 507.00,
 * filters' part numbers …) and the tyres on it. The next service starts from the same.
 */
export function TakesCard({ car }: { car: Car }) {
  const services = useCarServices(car.id);
  const checklist = useServiceItems().data;
  const parts = useCarParts(car.owner_kind === 'customer' ? undefined : car.id);
  const takes = useMemo(
    () =>
      carTakes(
        services.data ?? [],
        (name) => checklist?.find((c) => sameName(c.name, name))?.itemFields ?? [],
        (checklist ?? []).map((c) => c.name),
      ),
    [services.data, checklist],
  );
  const tyres = (parts.data ?? []).find((p) => p.kind === 'tyres' && p.state === 'fitted');
  if (takes.length === 0 && !tyres) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Droplet className="size-4 text-muted-foreground" /> What this car takes
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y text-sm">
          {takes.map((t) => (
            <li key={t.name} className="flex flex-col py-2 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{t.name}</span>
                {t.qty !== null && <span className="shrink-0 tabular-nums">{formatQuantity(toMilli(t.qty), t.unit ?? '×')}</span>}
              </div>
              {t.summary && <span className="break-words">{t.summary}</span>}
              <span className="text-xs text-muted-foreground">
                {[formatDate(t.on), t.km != null && `${formatInteger(t.km)} km`].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
          {tyres && (
            <li className="flex flex-col py-2 first:pt-0 last:pb-0">
              <span className="font-medium">Tyres on it</span>
              <span className="break-words">{[tyres.name, partSummary(tyres.kind, tyres.details), tyres.brand?.name].filter(Boolean).join(' · ')}</span>
            </li>
          )}
        </ul>
      </CardContent>
    </Card>
  );
}
