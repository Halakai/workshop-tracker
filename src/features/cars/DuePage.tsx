import { Link } from 'react-router';
import { CalendarClock, ChevronRight, Phone } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { carTitle } from '@/domain/cars';
import type { DueState } from '@/domain/due';
import { cn } from '@/lib/utils';
import { ENTRY_ICONS } from './entryIcons';
import { dueKey, dueSummary, useDue, type CarDue } from './due';

const GROUPS: { state: DueState; title: string; empty?: string }[] = [
  { state: 'overdue', title: 'Overdue' },
  { state: 'soon', title: 'Soon (30 days or 1 000 km)' },
  { state: 'later', title: 'Later' },
];

/** Everything due on our cars and customers' cars: inspections, insurance, services, tyre swaps. */
export function DuePage() {
  const { items, ready } = useDue();
  return (
    <>
      <PageHeader title="Due" back="/" />
      <PageBody>
        {!ready && <Skeleton className="h-40 rounded-xl" />}
        {ready && items.length === 0 && (
          <div className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            Nothing to remind yet. Entries on cars (a service, an inspection, insurance, tyres) say when the next one is due.
          </div>
        )}
        {GROUPS.map((g) => {
          const list = items.filter((i) => i.state === g.state);
          if (list.length === 0) return null;
          return (
            <section key={g.state} className="flex flex-col gap-2">
              <h2 className={cn('font-semibold', g.state === 'overdue' && 'text-destructive')}>
                {g.title} <span className="font-normal text-muted-foreground">{list.length}</span>
              </h2>
              <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
                {list.map((i) => (
                  <DueRow key={dueKey(i)} item={i} />
                ))}
              </ul>
            </section>
          );
        })}
      </PageBody>
    </>
  );
}

function DueRow({ item }: { item: CarDue }) {
  const Icon = ENTRY_ICONS[item.kind] ?? CalendarClock;
  const phone = item.car.owner_kind === 'customer' ? item.car.owner_contact?.phone : null;
  return (
    <li className="flex items-center">
      <Link to={`/cars/${item.car.id}/services/${item.entryId}`} className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 active:bg-muted">
        <Icon className={cn('mt-0.5 size-5 shrink-0', item.state === 'overdue' ? 'text-destructive' : item.state === 'soon' ? 'text-warning' : 'text-muted-foreground')} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {carTitle(item.car)}
            {item.car.plate && <span className="font-normal text-muted-foreground"> · {item.car.plate}</span>}
          </p>
          <p className="text-sm text-muted-foreground">{dueSummary(item)}</p>
          {item.car.owner_kind === 'customer' && item.car.owner_contact && <p className="truncate text-xs text-muted-foreground">{item.car.owner_contact.name}</p>}
        </div>
        {!phone && <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
      </Link>
      {phone && (
        <Button variant="outline" size="sm" className="mr-3" asChild>
          <a href={`tel:${phone.replace(/\s/g, '')}`}>
            <Phone /> Call
          </a>
        </Button>
      )}
    </li>
  );
}
