import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { FormDrawer } from '@/components/FormDrawer';
import { SuffixInput } from '@/components/SuffixInput';
import { DateField } from '@/components/DateField';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { centsToInput, parseMoney } from '@/domain/money';
import { todayIso } from '@/domain/dates';
import { syncErrorMessage } from '@/lib/errors';
import { useUpdateCar, type Car } from './api';

/**
 * What one of our vehicles is worth now (an estimate with its day), and on a member's car what it was bought for.
 * Only records: no money moves (docs/PLAN.md §14, R7-1).
 */
export function ValueDrawer({ car, open, onOpenChange }: { car: Car; open: boolean; onOpenChange: (o: boolean) => void }) {
  const update = useUpdateCar();
  const member = car.owner_kind === 'member';
  const [worth, setWorth] = useState('');
  const [on, setOn] = useState(todayIso());
  const [boughtFor, setBoughtFor] = useState('');
  useEffect(() => {
    if (!open) return;
    setWorth(car.worth_cents != null ? centsToInput(car.worth_cents) : '');
    setOn(todayIso());
    setBoughtFor(car.bought_for_cents != null ? centsToInput(car.bought_for_cents) : '');
  }, [open, car.worth_cents, car.bought_for_cents]);

  const bad = (v: string) => v.trim() !== '' && parseMoney(v) === null;
  const cents = (v: string) => (v.trim() ? parseMoney(v) : null);

  return (
    <FormDrawer open={open} onOpenChange={onOpenChange} title="What it’s worth">
      <FieldGroup>
        <div className="grid grid-cols-2 gap-3">
          <Field data-invalid={bad(worth)}>
            <FieldLabel htmlFor="value-worth">Worth now</FieldLabel>
            <SuffixInput id="value-worth" suffix="€" inputMode="decimal" autoFocus value={worth} onChange={(e) => setWorth(e.target.value)} />
            <FieldError errors={bad(worth) ? [{ message: 'Enter an amount' }] : []} />
          </Field>
          <Field>
            <FieldLabel htmlFor="value-on">As of</FieldLabel>
            <DateField id="value-on" value={on} onChange={setOn} />
          </Field>
        </div>
        {member && (
          <Field data-invalid={bad(boughtFor)}>
            <FieldLabel htmlFor="value-bought">Bought for</FieldLabel>
            <SuffixInput id="value-bought" suffix="€" inputMode="decimal" value={boughtFor} onChange={(e) => setBoughtFor(e.target.value)} />
            <FieldError errors={bad(boughtFor) ? [{ message: 'Enter a price' }] : []} />
          </Field>
        )}
        <FieldDescription>
          {member ? 'Only a record: the owner’s money, never the workshop’s.' : 'Only an estimate: no money moves.'} Leave it empty if you don’t know.
        </FieldDescription>
        <Button
          size="lg"
          disabled={bad(worth) || bad(boughtFor) || update.isPending}
          onClick={async () => {
            try {
              await update.mutateAsync({
                id: car.id,
                values: { worth_cents: cents(worth), worth_on: cents(worth) != null ? on : null, ...(member ? { bought_for_cents: cents(boughtFor) } : {}) },
              });
              toast.success('Saved');
              onOpenChange(false);
            } catch (e) {
              toast.error(syncErrorMessage(e));
            }
          }}
        >
          {update.isPending && <Loader2 className="animate-spin" />}
          Save
        </Button>
      </FieldGroup>
    </FormDrawer>
  );
}
