// An item's fields (docs/PLAN.md §15, P1): used by an entry's checklist and by "What this car takes".
import { SuffixInput } from '@/components/SuffixInput';
import { SuggestionInput } from '@/components/SuggestionInput';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { Details, ItemField } from '@/domain/serviceItems';

const chip = 'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';

/**
 * An item's fields, each a cell of a two-column grid: text (with suggestions), a number with its unit, or a
 * choice (a whole row of chips; tapping the chosen one again clears it).
 */
export function FieldCells({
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
