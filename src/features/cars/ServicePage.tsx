import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { Check, Disc3, FolderInput, Package, Pencil, Receipt, Trash2, Wrench, X } from 'lucide-react';
import { PageBody, PageHeader } from '@/components/PageHeader';
import { ConfirmButton } from '@/components/ConfirmButton';
import { FormDrawer } from '@/components/FormDrawer';
import { AddedBy } from '@/components/AddedBy';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { carTitle, hasWorkshopMoney } from '@/domain/cars';
import { COVERS, entryKind, ITEM_SOURCES, REPAIR_SYSTEMS, type EntryKind } from '@/domain/carEntries';
import { partSummary } from '@/domain/carParts';
import { formatMoney } from '@/domain/money';
import { formatDate } from '@/domain/dates';
import { formatInteger, formatQuantity, toMilli } from '@/domain/quantity';
import { syncErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useGoBack } from '@/lib/navigation';
import { usePayerOptions } from '@/features/money/accounts';
import { AttachmentStrip } from '@/features/files/AttachmentStrip';
import { useCar, type Car, type CarMoneyRow, type CarStockRow } from './api';
import { CarMoneyDrawer, type CarMoneyKind } from './CarMoneyDrawer';
import { UseOnCarDrawer } from './CarStockDrawers';
import { ENTRY_ICONS } from './entryIcons';
import { serviceTitle, useCarServices, useDeleteService, useFileCost, useRemoveStockLine, useServiceMoney, type CarService, type EntryLine } from './services';
import { useOwnerPeople } from './owners';

/** One entry of a car: what kind, what was done, its lines and prices, and what else is filed under it. */
export function ServicePage() {
  const { id, serviceId } = useParams();
  const car = useCar(id);
  const services = useCarServices(id);
  const service = services.data?.find((s) => s.id === serviceId);
  if (car.isPending || services.isPending) {
    return (
      <>
        <PageHeader title="Entry" back={`/cars/${id}`} />
        <PageBody>
          <Skeleton className="h-48 rounded-xl" />
        </PageBody>
      </>
    );
  }
  if (!car.data || !service) {
    return (
      <>
        <PageHeader title="Entry" back={`/cars/${id}`} />
        <PageBody>
          <p className="text-muted-foreground">This entry doesn’t exist (anymore).</p>
        </PageBody>
      </>
    );
  }
  return <ServiceView car={car.data} service={service} />;
}

function ServiceView({ car, service }: { car: Car; service: CarService }) {
  const goBack = useGoBack();
  const money = useServiceMoney(car);
  const people = useOwnerPeople();
  const payers = usePayerOptions();
  const remove = useDeleteService();
  const file = useFileCost();
  const removeStock = useRemoveStockLine();
  const [moneyDrawer, setMoneyDrawer] = useState<{ kind: CarMoneyKind; row?: CarMoneyRow } | null>(null);
  const [usingStock, setUsingStock] = useState(false);
  const [filing, setFiling] = useState(false);
  const workshop = hasWorkshopMoney(car);
  const member = car.owner_kind === 'member';
  const customer = car.owner_kind === 'customer';
  const kind = service.kind as EntryKind;
  const hasParts = kind === 'service' || kind === 'repair' || kind === 'tyres';
  const Icon = ENTRY_ICONS[kind] ?? Wrench;
  const filed = money.of(service.id);
  const total = money.total(service);
  const locked = Boolean(car.settled_at);
  const ownerName = people.members.find((m) => m.id === car.owner_member_id)?.display_name;
  const payer = payers.find((p) => p.accountId === service.paid_by)?.label;

  // what the entry made itself is shown as its lines; the rest was filed under it by hand
  const linedStock = new Set(service.lines.map((l) => l.stock_movement_id).filter(Boolean));
  const handCosts = filed.costs.filter((r) => !r.made_by_service_id);
  const handStock = filed.stock.filter((m) => !linedStock.has(m.id));
  const unfiledCosts = money.money.filter((r) => !r.service_id && (r.category === 'car_part' || r.category === 'car_cost'));
  const unfiledStock = money.stock.filter((r) => !r.service_id);
  const items = service.lines.filter((l) => l.kind === 'item');
  const priced = service.lines.filter((l) => l.kind !== 'item');

  const takeOut = async (arg: { transactionId: string } | { movementId: string }) => {
    try {
      await file.mutateAsync({ carId: car.id, serviceId: null, ...arg });
      toast.success('Taken out of the entry');
    } catch (e) {
      toast.error(syncErrorMessage(e));
    }
  };

  return (
    <>
      <PageHeader
        title={serviceTitle(service)}
        back={`/cars/${car.id}`}
        actions={
          !locked && (
            <Button variant="ghost" size="icon" aria-label="Edit" asChild>
              <Link to={`/cars/${car.id}/services/${service.id}/edit`}>
                <Pencil className="size-5" />
              </Link>
            </Button>
          )
        }
      />
      <PageBody>
        <Card>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{entryKind(kind).label}</p>
                <Link to={`/cars/${car.id}`} className="block truncate text-primary underline-offset-2 hover:underline">
                  {carTitle(car)} · {car.ref}
                </Link>
              </div>
              {kind === 'inspection' && service.result && (
                <Badge className={cn('border-transparent', service.result === 'passed' ? 'bg-success/20 text-foreground' : 'bg-destructive text-white')}>
                  {service.result === 'passed' ? 'Passed' : 'Failed'}
                </Badge>
              )}
            </div>
            <p className="text-muted-foreground">
              {[
                formatDate(service.performed_on),
                service.mileage_km != null && `${formatInteger(service.mileage_km)} km`,
                service.garage ?? (kind === 'inspection' || kind === 'insurance' ? null : 'done by us'),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 empty:hidden">
              {service.type && <Detail label="Kind" value={service.type.name} />}
              {service.system && <Detail label="Where" value={REPAIR_SYSTEMS.find((s) => s.value === service.system)?.label ?? service.system} />}
              {service.cover && <Detail label="Cover" value={COVERS.find((c) => c.value === service.cover)?.label ?? service.cover} />}
              {service.policy_number && <Detail label="Policy" value={service.policy_number} />}
              {service.valid_from && <Detail label="Valid from" value={formatDate(service.valid_from)} />}
              {service.valid_until && <Detail label="Valid until" value={formatDate(service.valid_until)} />}
            </dl>
            {service.problem && <Text label="What was wrong" text={service.problem} />}
            {service.description && <Text label={kind === 'repair' ? 'What was done' : kind === 'service' ? 'Notes on the work' : 'What was done'} text={service.description} />}
            {service.defects && <Text label={service.result === 'failed' ? 'To fix' : 'Remarks'} text={service.defects} />}
            {service.notes && <p className="whitespace-pre-wrap text-muted-foreground">{service.notes}</p>}
            <div className="mt-1 flex items-baseline justify-between border-t pt-2 text-base font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{money.ready ? formatMoney(total) : '…'}</span>
            </div>
            {workshop && payer && <p className="text-xs text-muted-foreground">Paid by {payer}: its money entries are on the Money tab.</p>}
            {member && <p className="text-xs text-muted-foreground">Paid by {ownerName ?? 'the owner'}, not the workshop.</p>}
            {customer && <p className="text-xs text-muted-foreground">A record of work done elsewhere.</p>}
            <AddedBy by={service.created_by} at={service.created_at} />
          </CardContent>
        </Card>

        {items.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{kind === 'service' ? 'What was changed' : 'Parts'}</h2>
            <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
              {items.map((l) => (
                <ItemRow key={l.id} line={l} onTakeOut={l.source === 'stock' && !locked ? () => takeOutStock(l) : undefined} />
              ))}
            </ul>
          </section>
        )}

        {priced.length > 0 && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{kind === 'inspection' ? 'Fees' : kind === 'insurance' ? 'Premium' : kind === 'tyres' ? 'What was done' : 'Work'}</h2>
            <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
              {priced.map((l) => (
                <li key={l.id} className="flex items-baseline justify-between gap-2 px-4 py-3">
                  <span className="truncate font-medium">{l.name}</span>
                  <span className="font-semibold tabular-nums">{l.price_cents != null ? formatMoney(l.price_cents) : '—'}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(handCosts.length > 0 || handStock.length > 0 || filed.parts.length > 0 || service.labor_cents != null) && (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">Also in this entry</h2>
            <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
              {filed.parts.map((p) => (
                <li key={p.id}>
                  <Link to={`/cars/${car.id}/parts/${p.id}`} className="flex items-start gap-3 px-4 py-3 active:bg-muted">
                    <Disc3 className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <Item title={p.name} meta={[partSummary(p.kind, p.details), p.brand?.name].filter((x) => x && x !== p.name).join(' · ')} amount={workshop ? null : p.price_cents} />
                  </Link>
                </li>
              ))}
              {handCosts.map((r) => (
                <li key={r.id} className="flex items-start">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => setMoneyDrawer({ kind: r.category === 'car_part' ? 'part' : 'cost', row: r })}
                    className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 text-left active:bg-muted"
                  >
                    {r.category === 'car_part' ? <Wrench className="mt-0.5 size-5 shrink-0 text-muted-foreground" /> : <Receipt className="mt-0.5 size-5 shrink-0 text-muted-foreground" />}
                    <Item
                      title={r.category === 'car_part' ? (r.description ?? 'Part') : [r.expense_category?.name, r.description].filter(Boolean).join(': ')}
                      meta={[formatDate(r.occurred_on), r.counterparty].filter(Boolean).join(' · ')}
                      amount={r.amount_cents}
                    />
                  </button>
                  {!locked && <TakeOut onClick={() => takeOut({ transactionId: r.id })} />}
                </li>
              ))}
              {handStock.map((m) => (
                <li key={m.id} className="flex items-start">
                  <div className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3">
                    <Package className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                    <StockItem row={m} />
                  </div>
                  {!locked && <TakeOut onClick={() => takeOut({ movementId: m.id })} />}
                </li>
              ))}
              {service.labor_cents != null && (
                <li className="px-4 py-3">
                  <Item title="Work" meta="" amount={service.labor_cents} />
                </li>
              )}
            </ul>
          </section>
        )}

        {/* parts and costs belong to work on the car; an inspection or insurance only takes an earlier cost */}
        {!locked && !customer && (
          <div className="grid grid-cols-2 gap-2 empty:hidden">
            {workshop && hasParts && (
              <>
                <Quick icon={Wrench} label="Part bought" onClick={() => setMoneyDrawer({ kind: 'part' })} />
                <Quick icon={Receipt} label="Other cost" onClick={() => setMoneyDrawer({ kind: 'cost' })} />
              </>
            )}
            {hasParts && <Quick icon={Package} label="From stock" onClick={() => setUsingStock(true)} />}
            {unfiledCosts.length + unfiledStock.length > 0 && <Quick icon={FolderInput} label="An earlier cost" onClick={() => setFiling(true)} />}
          </div>
        )}

        <AttachmentStrip entityType="car_service" entityId={service.id} kind="receipt" title="Receipts & papers" allowPdf label={serviceTitle(service)} />
        <AttachmentStrip entityType="car_service" entityId={service.id} kind="photo" title="Photos" label={serviceTitle(service)} />

        {!locked && (
          <ConfirmButton
            variant="ghost"
            className="self-start text-destructive"
            title="Delete this entry?"
            description={
              workshop
                ? 'Its money entries are deleted with it; costs filed under it by hand stay on the car.'
                : member
                  ? 'Parts filed under it stay on the car.'
                  : 'It is removed from the car’s history.'
            }
            confirmLabel="Delete"
            onConfirm={async () => {
              try {
                await remove.mutateAsync(service);
                toast.success('Deleted');
                goBack(`/cars/${car.id}`);
              } catch (e) {
                toast.error(syncErrorMessage(e));
              }
            }}
          >
            <Trash2 /> Delete
          </ConfirmButton>
        )}
      </PageBody>

      {workshop && <CarMoneyDrawer car={car} kind={moneyDrawer?.kind ?? null} row={moneyDrawer?.row} serviceId={service.id} onClose={() => setMoneyDrawer(null)} />}
      {!customer && <UseOnCarDrawer car={car} serviceId={service.id} open={usingStock} onOpenChange={setUsingStock} />}
      <FileEarlierDrawer
        open={filing}
        onOpenChange={setFiling}
        costs={unfiledCosts}
        stock={unfiledStock}
        onPick={async (arg) => {
          try {
            await file.mutateAsync({ carId: car.id, serviceId: service.id, ...arg });
            toast.success('Added to the entry');
          } catch (e) {
            toast.error(syncErrorMessage(e));
          }
        }}
      />
    </>
  );

  async function takeOutStock(line: EntryLine) {
    try {
      await removeStock.mutateAsync({ carId: car.id, line });
      toast.success('Taken out of the entry: it stays used on the car');
    } catch (e) {
      toast.error(syncErrorMessage(e));
    }
  }
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Text({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className="whitespace-pre-wrap">{text}</p>
    </div>
  );
}

function ItemRow({ line, onTakeOut }: { line: EntryLine; onTakeOut?: () => void }) {
  const qty = line.qty != null ? formatQuantity(toMilli(line.qty), line.unit ?? (line.source === 'stock' ? '' : '×')) : null;
  const source = ITEM_SOURCES.find((s) => s.value === line.source)?.label;
  // its own reminder (P1): "next at 256 800 km or by 04.12.2027"
  const next = [line.next_due_km != null && `at ${formatInteger(line.next_due_km)} km`, line.next_due_on && `${line.next_due_km != null ? 'or by' : 'by'} ${formatDate(line.next_due_on)}`].filter(Boolean).join(' ');
  return (
    <li className="flex items-start">
      <div className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3">
        <Check className="mt-0.5 size-5 shrink-0 text-success" />
        <Item title={line.name} meta={[line.detail, qty, source].filter(Boolean).join(' · ')} wrap extra={next ? `Next ${next}` : undefined} amount={line.source === 'had' ? null : line.price_cents} />
      </div>
      {onTakeOut && <TakeOut onClick={onTakeOut} />}
    </li>
  );
}

function Item({ title, meta, amount, wrap, extra }: { title: string; meta: string; amount: number | null; wrap?: boolean; extra?: string }) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-medium">{title}</span>
        <span className="font-semibold tabular-nums">{amount != null ? formatMoney(amount) : '—'}</span>
      </div>
      {meta && <p className={cn('text-sm text-muted-foreground', wrap ? 'break-words' : 'truncate')}>{meta}</p>}
      {extra && <p className="text-xs text-muted-foreground">{extra}</p>}
    </div>
  );
}

function StockItem({ row }: { row: CarStockRow }) {
  const qty = Math.abs(toMilli(row.qty_delta));
  return (
    <Item
      title={`${row.type === 'return' ? 'Back to stock' : 'From stock'}: ${row.item?.name ?? 'part'}`}
      meta={[formatDate(row.occurred_on), formatQuantity(qty, row.item?.unit?.name ?? '')].join(' · ')}
      amount={-row.value_delta_cents}
    />
  );
}

function TakeOut({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" className="m-1 shrink-0" aria-label="Take out of the entry" onClick={onClick}>
      <X />
    </Button>
  );
}

function Quick({ icon: Icon, label, onClick }: { icon: typeof Wrench; label: string; onClick: () => void }) {
  return (
    <Button variant="outline" className="h-16 flex-col gap-1" onClick={onClick}>
      <Icon className="size-5 text-primary" />
      {label}
    </Button>
  );
}

/** Costs entered before the entry was: tap one to file it here. */
function FileEarlierDrawer({
  open,
  onOpenChange,
  costs,
  stock,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  costs: CarMoneyRow[];
  stock: CarStockRow[];
  onPick: (arg: { transactionId: string } | { movementId: string }) => Promise<void>;
}) {
  return (
    <FormDrawer open={open} onOpenChange={onOpenChange} title="Add an earlier cost">
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
        {costs.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => void onPick({ transactionId: r.id })} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-muted">
              <Receipt className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <Item
                title={r.category === 'car_part' ? (r.description ?? 'Part') : [r.expense_category?.name, r.description].filter(Boolean).join(': ')}
                meta={formatDate(r.occurred_on)}
                amount={r.amount_cents}
              />
            </button>
          </li>
        ))}
        {stock.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => void onPick({ movementId: m.id })} className="flex w-full items-start gap-3 px-4 py-3 text-left active:bg-muted">
              <Package className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              <StockItem row={m} />
            </button>
          </li>
        ))}
        {costs.length + stock.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">Every cost of this car is in an entry.</li>}
      </ul>
    </FormDrawer>
  );
}
