import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { Link } from 'react-router';
import { Car, ChevronRight, Lock, Plus } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useCurrentProfile } from '@/features/auth/profiles';
import { useItems } from '@/features/inventory/api';
import { useTools } from '@/features/tools/api';
import {
  useBrands,
  useCategories,
  useExpenseCategories,
  usePhotoAlbums,
  useSupplierList,
  useToolCategories,
  useUnits,
  type Brand,
  type Supplier,
} from './api';
import {
  AddCategoryDrawer,
  AddExpenseCategoryDrawer,
  AddPhotoAlbumDrawer,
  AddToolCategoryDrawer,
  AddUnitDrawer,
  EditEntryDrawer,
  type EditTarget,
} from './EntryDrawers';
import { useServiceItems, useServiceTypeItems, useServiceTypes, type ServiceItem, type ServiceType } from '@/features/cars/services';
import { intervalText, ServiceItemDrawer, ServiceTypeDrawer } from './ServiceListDrawers';
import { sectionLabel } from '@/domain/carSheet';
import { AddBrandDrawer } from './AddBrandDrawer';
import { AddSupplierDrawer, EditSupplierDrawer } from './SupplierDrawers';
import { EditWorkTypeDrawer } from './WorkTypeDrawer';
import { useWorkLines, useWorkTypes, type WorkType } from '@/features/jobs/api';
import { workKindLabel } from '@/domain/work';

/** Car makes, categories, units, brands, suppliers, cost types, photo albums and tool categories. Everyone can add; admins can rename and delete. */
export function ListsPage() {
  const me = useCurrentProfile();
  const isAdmin = me.role === 'admin';
  const categories = useCategories();
  const units = useUnits();
  const brands = useBrands();
  const items = useItems();
  const tools = useTools();
  const toolCategories = useToolCategories();
  const expenseCategories = useExpenseCategories();
  const expenseUsage = useQuery({
    queryKey: ['expense-category-usage'],
    queryFn: async () => {
      const { data, error } = await supabase.from('transactions').select('expense_category_id').not('expense_category_id', 'is', null);
      if (error) throw error;
      const map = new Map<string, number>();
      for (const r of data) map.set(r.expense_category_id!, (map.get(r.expense_category_id!) ?? 0) + 1);
      return map;
    },
  });
  const photoAlbums = usePhotoAlbums();
  const albumUsage = useQuery({
    queryKey: ['photo-album-usage'],
    queryFn: async () => {
      const { data, error } = await supabase.from('attachments').select('album_id').not('album_id', 'is', null);
      if (error) throw error;
      const map = new Map<string, number>();
      for (const r of data) map.set(r.album_id!, (map.get(r.album_id!) ?? 0) + 1);
      return map;
    },
  });
  const workTypes = useWorkTypes();
  const workLines = useWorkLines();
  const workUsage = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of workLines.data ?? []) if (l.work_type_id) map.set(l.work_type_id, (map.get(l.work_type_id) ?? 0) + 1);
    return map;
  }, [workLines.data]);
  const [editingWork, setEditingWork] = useState<WorkType | null>(null);
  const serviceTypes = useServiceTypes();
  const serviceItems = useServiceItems();
  const templates = useServiceTypeItems();
  const [serviceType, setServiceType] = useState<{ type: ServiceType | null; usedBy: number } | null>(null);
  const [serviceItem, setServiceItem] = useState<{ item: ServiceItem | null } | null>(null);
  const serviceUsage = useQuery({
    queryKey: ['service-type-usage'],
    queryFn: async () => {
      const { data, error } = await supabase.from('car_services').select('service_type_id').not('service_type_id', 'is', null);
      if (error) throw error;
      const map = new Map<string, number>();
      for (const r of data) map.set(r.service_type_id!, (map.get(r.service_type_id!) ?? 0) + 1);
      return map;
    },
  });
  const suppliers = useSupplierList();
  const sortedSuppliers = useMemo(() => [...(suppliers.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [suppliers.data]);
  const [adding, setAdding] = useState<'category' | 'unit' | 'brand' | 'supplier' | 'cost' | 'tool-category' | 'album' | null>(null);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);

  const usage = useMemo(() => {
    const count = (ids: (string | null)[]) => {
      const map = new Map<string, number>();
      for (const id of ids) if (id) map.set(id, (map.get(id) ?? 0) + 1);
      return map;
    };
    const itemRows = items.data ?? [];
    const toolRows = tools.data ?? [];
    return {
      categories: count(itemRows.map((i) => i.category_id)),
      units: count(itemRows.map((i) => i.unit_id)),
      // brands are shared by items and tools
      brands: count([...itemRows.map((i) => i.brand_id), ...toolRows.map((t) => t.brand_id)]),
      toolCategories: count(toolRows.map((t) => t.category_id)),
    };
  }, [items.data, tools.data]);

  return (
    <>
      <PageHeader title="Lists" back="/more" />
      <PageBody>
        {!isAdmin && (
          <p className="flex items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
            <Lock className="size-4" /> You can add entries. Only an admin can rename or delete them.
          </p>
        )}

        <Link to="/lists/cars" className="flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 active:bg-muted">
          <Car className="size-5 text-muted-foreground" />
          <span className="flex-1">
            <span className="block font-medium">Car makes & models</span>
            <span className="block text-sm text-muted-foreground">Makes, models, generations and engines for the car forms</span>
          </span>
          <ChevronRight className="size-5 text-muted-foreground" />
        </Link>

        <Section title="Categories" onAdd={() => setAdding('category')} loading={categories.isPending}>
          {categories.data?.map((c) => (
            <Row
              key={c.id}
              title={c.name}
              badge={c.code}
              usedBy={usage.categories.get(c.id) ?? 0}
              onEdit={isAdmin ? () => setEditing({ table: 'item_categories', entry: c, usedBy: usage.categories.get(c.id) ?? 0 }) : undefined}
            />
          ))}
        </Section>

        <Section title="Units" onAdd={() => setAdding('unit')} loading={units.isPending}>
          {units.data?.map((u) => (
            <Row
              key={u.id}
              title={u.name}
              subtitle={u.whole_only ? 'whole numbers only' : 'decimals allowed'}
              usedBy={usage.units.get(u.id) ?? 0}
              onEdit={isAdmin ? () => setEditing({ table: 'units', entry: u, usedBy: usage.units.get(u.id) ?? 0 }) : undefined}
            />
          ))}
        </Section>

        <Section title="Brands" onAdd={() => setAdding('brand')} loading={brands.isPending}>
          {brands.data?.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">No brands yet.</li>}
          {brands.data?.map((b: Brand) => (
            <Row
              key={b.id}
              title={b.name}
              badge={b.code}
              usedBy={usage.brands.get(b.id) ?? 0}
              usedLabel="use"
              onEdit={isAdmin ? () => setEditing({ table: 'brands', entry: b, usedBy: usage.brands.get(b.id) ?? 0 }) : undefined}
            />
          ))}
        </Section>

        <Section title="Suppliers" onAdd={() => setAdding('supplier')} loading={suppliers.isPending}>
          {sortedSuppliers.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">No suppliers yet.</li>}
          {sortedSuppliers.map((s) => (
            <Row key={s.id} title={s.name} usedBy={s.uses} usedLabel="purchase" onEdit={isAdmin ? () => setEditingSupplier(s) : undefined} />
          ))}
        </Section>

        <Section title="Photo albums" onAdd={() => setAdding('album')} loading={photoAlbums.isPending}>
          {photoAlbums.data?.map((a) => {
            const used = albumUsage.data?.get(a.id) ?? 0;
            return (
              <Row
                key={a.id}
                title={a.name}
                usedBy={used}
                usedLabel="photo"
                onEdit={isAdmin ? () => setEditing({ table: 'photo_albums', entry: a, usedBy: used }) : undefined}
              />
            );
          })}
        </Section>

        <Section title="Tool categories" onAdd={() => setAdding('tool-category')} loading={toolCategories.isPending}>
          {toolCategories.data?.map((c) => {
            const used = usage.toolCategories.get(c.id) ?? 0;
            return (
              <Row
                key={c.id}
                title={c.name}
                usedBy={used}
                usedLabel="tool"
                onEdit={isAdmin ? () => setEditing({ table: 'tool_categories', entry: c, usedBy: used }) : undefined}
              />
            );
          })}
        </Section>

        <Section title="Kinds of service" onAdd={() => setServiceType({ type: null, usedBy: 0 })} loading={serviceTypes.isPending}>
          {serviceTypes.data?.map((t) => {
            const used = serviceUsage.data?.get(t.id) ?? 0;
            const ticks = (templates.data ?? [])
              .filter((l) => l.service_type_id === t.id)
              .map((l) => serviceItems.data?.find((i) => i.id === l.service_item_id))
              .filter((i): i is ServiceItem => Boolean(i))
              .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
              .map((i) => i.name);
            return (
              <Row
                key={t.id}
                title={t.name}
                subtitle={ticks.length ? ticks.join(', ') : 'ticks nothing'}
                usedBy={used}
                usedLabel="service"
                onEdit={isAdmin ? () => setServiceType({ type: t, usedBy: used }) : undefined}
              />
            );
          })}
        </Section>

        <Section title="Service checklist" onAdd={() => setServiceItem({ item: null })} loading={serviceItems.isPending}>
          {serviceItems.data?.map((i) => (
            <Row
              key={i.id}
              title={i.name}
              subtitle={[
                sectionLabel(i.section),
                !i.on_services && 'only on the car sheet',
                i.unit && `in ${i.unit}`,
                i.only_fuel && `${i.only_fuel} only`,
                intervalText(i),
                i.itemFields.length > 0 && `asks: ${i.itemFields.map((f) => f.label.toLowerCase()).join(', ')}`,
              ]
                .filter(Boolean)
                .join(' · ') || undefined}
              onEdit={isAdmin ? () => setServiceItem({ item: i }) : undefined}
            />
          ))}
        </Section>

        <Section title="Work" loading={workTypes.isPending}>
          {workTypes.data?.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Work added to jobs is remembered here, with its prices.</li>}
          {workTypes.data?.map((w) => {
            const used = workUsage.get(w.id) ?? 0;
            return (
              <Row
                key={w.id}
                title={w.name}
                subtitle={workKindLabel(w.kind) ?? undefined}
                usedBy={used}
                usedLabel="job line"
                onEdit={isAdmin ? () => setEditingWork(w) : undefined}
              />
            );
          })}
        </Section>

        <Section title="Cost types" onAdd={() => setAdding('cost')} loading={expenseCategories.isPending}>
          {expenseCategories.data?.map((c) => {
            const used = expenseUsage.data?.get(c.id) ?? 0;
            return (
              <Row
                key={c.id}
                title={c.name}
                usedBy={used}
                usedLabel="use"
                onEdit={isAdmin ? () => setEditing({ table: 'expense_categories', entry: c, usedBy: used }) : undefined}
              />
            );
          })}
        </Section>
      </PageBody>

      <AddExpenseCategoryDrawer open={adding === 'cost'} onOpenChange={(o) => !o && setAdding(null)} />
      <AddCategoryDrawer open={adding === 'category'} onOpenChange={(o) => !o && setAdding(null)} />
      <AddUnitDrawer open={adding === 'unit'} onOpenChange={(o) => !o && setAdding(null)} />
      <AddBrandDrawer open={adding === 'brand'} onOpenChange={(o) => !o && setAdding(null)} />
      <AddSupplierDrawer open={adding === 'supplier'} onOpenChange={(o) => !o && setAdding(null)} />
      <EditSupplierDrawer supplier={editingSupplier} onClose={() => setEditingSupplier(null)} />
      <AddToolCategoryDrawer open={adding === 'tool-category'} onOpenChange={(o) => !o && setAdding(null)} />
      <AddPhotoAlbumDrawer open={adding === 'album'} onOpenChange={(o) => !o && setAdding(null)} />
      <ServiceTypeDrawer open={serviceType !== null} type={serviceType?.type ?? null} usedBy={serviceType?.usedBy ?? 0} isAdmin={isAdmin} onClose={() => setServiceType(null)} />
      <ServiceItemDrawer open={serviceItem !== null} item={serviceItem?.item ?? null} isAdmin={isAdmin} onClose={() => setServiceItem(null)} />
      <EditEntryDrawer target={editing} onClose={() => setEditing(null)} />
      <EditWorkTypeDrawer work={editingWork} uses={editingWork ? (workUsage.get(editingWork.id) ?? 0) : 0} onClose={() => setEditingWork(null)} />
    </>
  );
}

function Section({
  title,
  onAdd,
  loading,
  children,
}: {
  title: string;
  /** none: entries are added by using them */
  onAdd?: () => void;
  loading: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center justify-between">
        <h2 className="font-semibold">{title}</h2>
        {onAdd && (
          <Button variant="outline" size="sm" onClick={onAdd}>
            <Plus /> Add
          </Button>
        )}
      </div>
      {loading ? <Skeleton className="h-24 rounded-xl" /> : <ul className="divide-y overflow-hidden rounded-xl border">{children}</ul>}
    </section>
  );
}

function Row({
  title,
  subtitle,
  badge,
  usedBy,
  usedLabel = 'item',
  onEdit,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  /** how often it is used; undefined: not counted */
  usedBy?: number;
  usedLabel?: string;
  onEdit?: () => void;
}) {
  const content = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="font-medium">{title}</span>
          {badge && (
            <Badge variant="outline" className="font-mono">
              {badge}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {[subtitle, usedBy === undefined ? null : usedBy === 0 ? 'not used' : `${usedBy} ${usedLabel}${usedBy === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
        </p>
      </div>
      {onEdit && <ChevronRight className="size-5 text-muted-foreground" />}
    </>
  );
  return (
    <li>
      {onEdit ? (
        <button type="button" onClick={onEdit} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-muted">
          {content}
        </button>
      ) : (
        <div className="flex min-h-14 items-center gap-3 px-4 py-2">{content}</div>
      )}
    </li>
  );
}
