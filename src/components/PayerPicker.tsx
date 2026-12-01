import { Wallet } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { PayerOption } from '@/features/money/accounts';

/** The picker's value for "paid outside the app": only a record, no money moves (R7-1). */
export const NOT_THROUGH_APP = 'not-through-app';

/** Big one-tap choice between the wallet and each partner (and, where it fits, "Not through the app"). */
export function PayerPicker({
  options,
  value,
  onChange,
  id,
  outside = false,
}: {
  options: PayerOption[];
  value: string | null;
  onChange: (accountId: string) => void;
  id?: string;
  /** offer "Not through the app" (value NOT_THROUGH_APP) */
  outside?: boolean;
}) {
  return (
    <ToggleGroup
      id={id}
      type="single"
      variant="outline"
      spacing={2}
      className="flex w-full flex-wrap"
      value={value ?? ''}
      onValueChange={(v) => v && onChange(v)}
    >
      {options.map((o) => (
        <ToggleGroupItem key={o.accountId} value={o.accountId} className="min-w-0 flex-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          {o.partnerId === null && <Wallet />}
          <span className="truncate">{o.label}</span>
        </ToggleGroupItem>
      ))}
      {outside && (
        <ToggleGroupItem value={NOT_THROUGH_APP} className="min-w-0 basis-full data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
          <span className="truncate">Not through the app</span>
        </ToggleGroupItem>
      )}
    </ToggleGroup>
  );
}
