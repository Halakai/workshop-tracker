import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { FormDrawer } from '@/components/FormDrawer';
import { ConfirmButton } from '@/components/ConfirmButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { WORK_KINDS, type WorkKind } from '@/domain/work';
import { syncErrorMessage } from '@/lib/errors';
import { useWorkTypes, type WorkType } from '@/features/jobs/api';

/** The work list (Lists → Work): rename, merge two into one, change the kind, or delete (admins). */
export function EditWorkTypeDrawer({ work, uses, onClose }: { work: WorkType | null; uses: number; onClose: () => void }) {
  return (
    <FormDrawer open={!!work} onOpenChange={(o) => !o && onClose()} title="Edit work">
      {work && <EditWorkTypeForm key={work.id} work={work} uses={uses} onDone={onClose} />}
    </FormDrawer>
  );
}

function useInvalidateWork() {
  const queryClient = useQueryClient();
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: ['work-types'] }), queryClient.invalidateQueries({ queryKey: ['work-lines'] })]);
}

function EditWorkTypeForm({ work, uses, onDone }: { work: WorkType; uses: number; onDone: () => void }) {
  const types = useWorkTypes();
  const invalidate = useInvalidateWork();
  const [name, setName] = useState(work.name);
  const [kind, setKind] = useState<WorkKind | null>((work.kind as WorkKind | null) ?? null);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();
  const other = types.data?.find((t) => t.name.toLowerCase() === trimmed.toLowerCase() && t.id !== work.id);

  const save = useMutation({
    mutationFn: async () => {
      if (kind !== work.kind) {
        const { error: e } = await supabase.from('work_types').update({ kind }).eq('id', work.id);
        if (e) throw e;
      }
      if (trimmed !== work.name) {
        const { error: e } = await supabase.rpc('rename_work_type', { p_id: work.id, p_name: trimmed });
        if (e) throw e;
      }
    },
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error: e } = await supabase.from('work_types').delete().eq('id', work.id);
      if (e) throw e;
    },
    onSuccess: invalidate,
  });

  return (
    <FieldGroup>
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="work-rename">Name</FieldLabel>
        <Input id="work-rename" value={name} onChange={(e) => (setName(e.target.value), setError(null))} />
        {other ? (
          <FieldDescription className="text-foreground">“{other.name}” is already on the list: the two become one, with all their prices.</FieldDescription>
        ) : (
          <FieldDescription>Jobs keep the text they were saved with; only the list and its prices change.</FieldDescription>
        )}
        <FieldError>{error}</FieldError>
      </Field>
      <Field>
        <FieldLabel>Kind</FieldLabel>
        <ToggleGroup type="single" variant="outline" spacing={2} className="flex flex-wrap" value={kind ?? ''} onValueChange={(v) => setKind((v || null) as WorkKind | null)}>
          {WORK_KINDS.map((k) => (
            <ToggleGroupItem key={k.value} value={k.value} className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground">
              {k.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Button
        size="lg"
        disabled={save.isPending}
        onClick={async () => {
          if (!trimmed) return setError('Name is required');
          try {
            await save.mutateAsync();
            toast.success(other ? `Merged into ${other.name}` : 'Saved');
            onDone();
          } catch (e) {
            setError(syncErrorMessage(e));
          }
        }}
      >
        {save.isPending && <Loader2 className="animate-spin" />}
        {other ? 'Merge' : 'Save'}
      </Button>
      <div className="border-t pt-4">
        <ConfirmButton
          variant="destructive"
          className="w-full"
          title={`Delete “${work.name}”?`}
          description={uses > 0 ? `It goes off the list and its prices are forgotten. The ${uses} job line${uses === 1 ? '' : 's'} keep their text and price.` : 'It goes off the list.'}
          confirmLabel="Delete"
          onConfirm={async () => {
            try {
              await remove.mutateAsync();
              toast.success(`${work.name} deleted`);
              onDone();
            } catch (e) {
              toast.error(syncErrorMessage(e));
            }
          }}
        >
          <Trash2 /> Delete
        </ConfirmButton>
      </div>
    </FieldGroup>
  );
}
