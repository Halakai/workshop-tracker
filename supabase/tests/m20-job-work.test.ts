import { beforeAll, describe, expect, it } from 'vitest';
import { createAuthUser, service, signIn, testEmail, uniqueText, type Client } from './helpers';

// R7-2: work items in jobs, ticks, parts that belong to a work item (docs/PLAN.md §14)

let memberId: string;
let asMember: Client;
let asAdmin: Client;
let wallet: string;
let customerId: string;
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  const em = testEmail('work-member');
  const ea = testEmail('work-admin');
  memberId = await createAuthUser(em);
  const adminId = await createAuthUser(ea);
  const { error } = await service.from('profiles').insert([
    { id: memberId, display_name: 'Work Member', email: em, role: 'member', default_share_bp: 0 },
    { id: adminId, display_name: 'Work Admin', email: ea, role: 'admin', default_share_bp: 0 },
  ]);
  if (error) throw error;
  asMember = await signIn(em);
  asAdmin = await signIn(ea);
  const { data: accounts } = await service.from('accounts').select('id, kind');
  wallet = accounts!.find((a) => a.kind === 'wallet')!.id;
  customerId = (await asMember.from('contacts').insert({ name: uniqueText('Work customer') }).select().single()).data!.id;
});

async function newJob() {
  const { data, error } = await asMember
    .from('jobs')
    .insert({ ref: uniqueText('JOB'), customer_id: customerId, description: 'Brakes and oil' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function addWork(jobId: string, values: Record<string, unknown>) {
  const { data, error } = await asMember
    .from('job_lines')
    .insert({ job_id: jobId, kind: 'work', qty: 1, sale_price_cents: 0, ...values } as never)
    .select()
    .single();
  if (error) throw error;
  return data;
}

async function addPart(jobId: string, description: string) {
  const res = await asMember.rpc('save_job_bought_line', {
    p_line_id: null as unknown as string,
    p_job_id: jobId,
    p_description: description,
    p_qty: 1,
    p_cost_cents: 1000,
    p_paid_by: wallet,
    p_supplier: '',
    p_sale_price_cents: 1500,
    p_occurred_on: today,
  });
  if (res.error) throw res.error;
  return res.data!;
}

const lineOf = async (id: string) => (await service.from('job_lines').select('*').eq('id', id).single()).data!;
const jobOf = async (id: string) => (await service.from('jobs').select('*').eq('id', id).single()).data!;
const tick = (id: string, done: boolean) => asMember.rpc('set_job_line_done', { p_line_id: id, p_done: done });

describe('work lines', () => {
  it('are remembered by name with their kind; hourly work costs hours × rate', async () => {
    const job = await newJob();
    const name = uniqueText('Brake pads front');
    const fixed = await addWork(job.id, { description: `  ${name}  `, sale_price_cents: 4000, work_kind: 'repair' });
    expect(fixed).toMatchObject({ description: name, sale_price_cents: 4000, unit: null, work_kind: 'repair' });
    const { data: type } = await asMember.from('work_types').select('*').eq('id', fixed.work_type_id!).single();
    expect(type).toMatchObject({ name, kind: 'repair' });

    // the same work again (any case) is the same entry; hours × rate is worked out by the database
    const hourly = await addWork(job.id, { description: name.toLowerCase(), qty: 1.5, hourly_rate_cents: 2500, sale_price_cents: 1 });
    expect(hourly).toMatchObject({ work_type_id: fixed.work_type_id, unit: 'h', sale_price_cents: 3750 });
    const { data: changed } = await asMember.from('job_lines').update({ qty: 2 }).eq('id', hourly.id).select().single();
    expect(changed?.sale_price_cents).toBe(5000);
    // back to a fixed price
    const { data: back } = await asMember.from('job_lines').update({ hourly_rate_cents: null, qty: 1, sale_price_cents: 4500 }).eq('id', hourly.id).select().single();
    expect(back).toMatchObject({ unit: null, sale_price_cents: 4500 });
  });

  it('only work and other lines are written directly; ticks only through the function', async () => {
    const job = await newJob();
    const stock = await asMember.from('job_lines').insert({ job_id: job.id, kind: 'stock', description: 'x', sale_price_cents: 1 });
    expect(stock.error).not.toBeNull();
    const work = await addWork(job.id, { description: uniqueText('Diagnostics'), sale_price_cents: 2000 });
    const direct = await asMember.from('job_lines').update({ done_at: new Date().toISOString() } as never).eq('id', work.id);
    expect(direct.error).not.toBeNull();
    // work-only fields stay off other lines
    const odd = await asMember.from('job_lines').insert({ job_id: job.id, kind: 'other', description: 'Fee', sale_price_cents: 100, hourly_rate_cents: 100 });
    expect(odd.error?.code).toBe('23514');
    // a work line can be deleted
    expect((await asMember.from('job_lines').delete().eq('id', work.id)).error).toBeNull();
  });

  it('admins rename and merge work', async () => {
    const job = await newJob();
    const a = await addWork(job.id, { description: uniqueText('Oil change'), sale_price_cents: 3000 });
    const b = await addWork(job.id, { description: uniqueText('Oil and filters'), sale_price_cents: 3500 });
    expect((await asMember.rpc('rename_work_type', { p_id: a.work_type_id!, p_name: 'x' })).error?.code).toBe('42501');
    const { data: target } = await service.from('work_types').select('name').eq('id', b.work_type_id!).single();
    expect((await asAdmin.rpc('rename_work_type', { p_id: a.work_type_id!, p_name: target!.name.toLowerCase() })).error).toBeNull();
    expect((await lineOf(a.id)).work_type_id).toBe(b.work_type_id);
    expect((await service.from('work_types').select('id').eq('id', a.work_type_id!)).data).toEqual([]);
    // changing a merged line's price keeps it with the work it was merged into
    await asMember.from('job_lines').update({ sale_price_cents: 3200 }).eq('id', a.id);
    expect((await lineOf(a.id)).work_type_id).toBe(b.work_type_id);

    // deleting from the list sticks: the lines keep their text and price
    expect((await asMember.from('work_types').delete().eq('id', b.work_type_id!).select()).data).toEqual([]);
    expect((await asAdmin.from('work_types').delete().eq('id', b.work_type_id!)).error).toBeNull();
    expect((await service.from('work_types').select('id').eq('id', b.work_type_id!)).data).toEqual([]);
    expect(await lineOf(b.id)).toMatchObject({ work_type_id: null, sale_price_cents: 3500 });
  });
});

describe('ticks', () => {
  it('a work ticks its parts; a work whose parts are all ticked is done; the job follows', async () => {
    const job = await newJob();
    const brakes = await addWork(job.id, { description: uniqueText('Brakes'), sale_price_cents: 5000 });
    const oil = await addWork(job.id, { description: uniqueText('Oil'), sale_price_cents: 3000 });
    const pads = await addPart(job.id, 'Pads');
    const discs = await addPart(job.id, 'Discs');
    for (const p of [pads, discs]) expect((await asMember.from('job_lines').update({ work_line_id: brakes.id }).eq('id', p)).error).toBeNull();

    // ticking the work fits its parts
    expect((await tick(brakes.id, true)).error).toBeNull();
    expect((await lineOf(pads)).done_at).not.toBeNull();
    expect((await lineOf(discs)).done_at).not.toBeNull();
    expect((await jobOf(job.id)).status).toBe('open');

    // a part off again: its work isn't done any more
    await tick(pads, false);
    expect((await lineOf(brakes.id)).done_at).toBeNull();
    expect((await lineOf(discs)).done_at).not.toBeNull();
    // ticking the last part finishes the work
    await tick(pads, true);
    expect((await lineOf(brakes.id)).done_at).not.toBeNull();

    // everything ticked: the job is done today; one off again: open
    await tick(oil.id, true);
    expect(await jobOf(job.id)).toMatchObject({ status: 'done', done_on: today });
    await tick(oil.id, false);
    expect(await jobOf(job.id)).toMatchObject({ status: 'open', done_on: null });
    // a new line on a done job opens it again
    await tick(oil.id, true);
    await addWork(job.id, { description: uniqueText('Extra'), sale_price_cents: 100 });
    expect((await jobOf(job.id)).status).toBe('open');
  });

  it('when the only part not fitted goes, its work is done (and the job with it)', async () => {
    const job = await newJob();
    const belt = await addWork(job.id, { description: uniqueText('Timing belt'), sale_price_cents: 12000 });
    const kit = await addPart(job.id, 'Belt kit');
    const extra = await addPart(job.id, 'Tensioner');
    for (const p of [kit, extra]) await asMember.from('job_lines').update({ work_line_id: belt.id }).eq('id', p);
    await tick(kit, true);
    expect((await lineOf(belt.id)).done_at).toBeNull();

    // deleting the bought part deletes its purchase and its line
    const { transaction_id } = await lineOf(extra);
    expect((await asMember.from('transactions').delete().eq('id', transaction_id!)).error).toBeNull();
    expect((await lineOf(belt.id)).done_at).not.toBeNull();
    expect(await jobOf(job.id)).toMatchObject({ status: 'done', done_on: today });

    // the same when it moves to another work
    const job2 = await newJob();
    const a = await addWork(job2.id, { description: uniqueText('Brakes'), sale_price_cents: 5000 });
    const b = await addWork(job2.id, { description: uniqueText('Oil'), sale_price_cents: 3000 });
    const pads = await addPart(job2.id, 'Pads');
    const filter = await addPart(job2.id, 'Filter');
    for (const p of [pads, filter]) await asMember.from('job_lines').update({ work_line_id: a.id }).eq('id', p);
    await tick(pads, true);
    await asMember.from('job_lines').update({ work_line_id: b.id }).eq('id', filter);
    expect((await lineOf(a.id)).done_at).not.toBeNull();
    expect((await lineOf(b.id)).done_at).toBeNull();
    expect((await jobOf(job2.id)).status).toBe('open');
  });

  it('a part put under done work is fitted; other lines take no tick; a work belongs to its own job', async () => {
    const job = await newJob();
    const other = await newJob();
    const work = await addWork(job.id, { description: uniqueText('Clutch'), sale_price_cents: 20000 });
    await tick(work.id, true);
    const kit = await addPart(job.id, 'Clutch kit');
    await asMember.from('job_lines').update({ work_line_id: work.id }).eq('id', kit);
    expect((await lineOf(kit)).done_at).not.toBeNull();

    const fee = (await asMember.from('job_lines').insert({ job_id: job.id, kind: 'other', description: 'Fee', sale_price_cents: 100 }).select().single()).data!;
    expect((await tick(fee.id, true)).error?.code).toBe('23514');

    const elsewhere = await addPart(other.id, 'Wrong job');
    expect((await asMember.from('job_lines').update({ work_line_id: work.id }).eq('id', elsewhere)).error?.code).toBe('23514');
  });

  it('setting a job to done by hand ticks everything; paid jobs are left alone', async () => {
    const job = await newJob();
    const work = await addWork(job.id, { description: uniqueText('Service'), sale_price_cents: 4000 });
    const part = await addPart(job.id, 'Filter');
    expect((await asMember.from('jobs').update({ status: 'done', done_on: today }).eq('id', job.id)).error).toBeNull();
    expect((await lineOf(work.id)).done_at).not.toBeNull();
    expect((await lineOf(part)).done_at).not.toBeNull();

    await asMember.from('jobs').update({ status: 'paid' }).eq('id', job.id);
    await tick(part, false);
    expect((await jobOf(job.id)).status).toBe('paid');
  });

  it('the customer’s key page shows the ticks', async () => {
    const job = await newJob();
    const work = await addWork(job.id, { description: uniqueText('Timing belt'), sale_price_cents: 12000 });
    await tick(work.id, true);
    const { data: key, error } = await asMember.rpc('create_access_key', { p_kind: 'job', p_job_id: job.id } as never);
    expect(error).toBeNull();
    const code = (key as unknown as { code: string }).code;
    const { data: view } = await service.rpc('open_access_key', { p_code: code, p_count: false } as never);
    const lines = (view as unknown as { job: { lines: { kind: string; done: boolean }[] } }).job.lines;
    expect(lines).toEqual([expect.objectContaining({ kind: 'work', done: true, price_cents: 12000 })]);
  });
});
