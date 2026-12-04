# Workshop Tracker: plan

Status: **approved 10.10.2026, M1–M7 built and deployed; changes after testing done (R1–R7); v2 planned in §15**.
Your answers are recorded in §9 and worked into the sections below. Changes made along the way:
- categories, units and brands became editable lists;
- part numbers became unique auto-generated IDs;
- Adjust replaced Count, with Damaged, Lost and Found;
- contacts are shared by sellers, buyers and customers;
- cost types became a list.

R1 (after the first test round, 10.10.2026):
- Home became a dashboard (figures, money in/out chart, recently opened) with one search for everything;
- Stock was renamed Inventory; back arrows return to the previous page;
- backups can be restored (`admin_restore()`, all or nothing; people are matched to today's users);
- a car catalogue (makes with logos, models, generations, engines) feeds type-ahead on the car and job forms and
  grows with what is typed; customers' cars gained generation, year and engine.

R2 (10.10.2026):
- tools & equipment (Inventory → Tools): tool IDs `T-001`, categories list, owner (workshop or a partner), place,
  condition, lending, "gone" (kept on record), purchase and warranty, photos and receipts in Drive; a workshop
  tool's purchase can go into Money as a workshop expense (`save_tool_payment()`, cost type Tools).

R3 (10.10.2026):
- car pages start with a swipeable photo gallery and a full-screen viewer; photo albums (a shared list, Before and
  After to start) on cars and jobs; a cover photo per record (`set_cover_photo()`), shown in the tools and parts
  lists; parts and supplies can have photos;
- invoices get a link for the customer: the `files` function signs `/files/invoice/<job>` for a year and always
  serves the job's latest invoice copy from Drive.

Public website (11.10.2026, §10, W1–W3 built): a marketing site at the main address with the cars we've done, cars
for sale, services and contacts; the app moved to `/app`.

---

## 0. Things that could cause trouble (read first)

| # | Issue | What I'll do about it |
|---|-------|------------------------|
| 1 | **GitHub Pages on a private repo needs a paid plan** (GitHub Pro or higher). | I recommend a **public** repo, the same as `troskovi`. The code holds no secrets, the publishable key is meant to be public, and your data lives only in Supabase behind RLS. |
| 2 | **Supabase free plan pauses a project after about 7 days of low activity.** You can restore it from the dashboard within 90 days. You also get only **2 active free projects**, and `troskovi` plus this app would use both. | Optional GitHub Actions "keep-alive" job that runs a tiny query every 3 days. Caveat: GitHub disables scheduled workflows in a repo with no commits for 60 days. The app will remind you. |
| 3 | **No downloadable backups on the free plan.** | An admin **Export** page that downloads all tables as JSON plus a ZIP of CSVs, and a dashboard reminder if the last export is older than 30 days. |
| 4 | **Supabase is retiring the legacy `anon` / `service_role` keys by the end of 2026.** | We use the new **publishable** (`sb_publishable_…`) and **secret** (`sb_secret_…`) keys from day one. |
| 5 | **Supabase's built-in email only delivers to your Supabase team members**, so "forgot password" emails won't reach your friend. | The admin sets a temporary password in the app, and every user can change their own password on the Account page. Custom SMTP can be added later. |
| 6 | **Sharing a Supabase project with `troskovi`:** auth users and the "allow sign-ups" switch are project-wide. Turning sign-ups off here would turn them off for `troskovi` too, and `troskovi` users could sign in to this app (RLS would show them nothing). | I recommend a **new project**. If you prefer the existing one, everything goes into a separate `workshop` schema and access is granted only through this app's `profiles` table. |
| 7 | **The Google refresh token can stop working**: if the OAuth app stays in "Testing" (7-day expiry), if it goes unused for 6 months, if you revoke access in your Google account, or if more than 100 tokens are issued for the same client. | We publish the OAuth app to "In production" (see §6). The app shows a clear "Google Drive disconnected" message, and the README has the 5-minute re-connect steps. Everything except uploads keeps working while Drive is disconnected. |
| 8 | **Photos are private, so they are served through the Edge Function.** That counts toward Supabase egress (5 GB/month free) and function calls (500k/month free). | Small thumbnails are generated in the browser. The full-size image is only loaded when you open it, and the browser caches it. |
| 9 | **The app only works online in v1.** | Confirmed OK: the workshop has good internet. IDs are still generated on the client, so retries are safe and an offline queue stays possible later. |

Sources: Google OAuth refresh-token rules (developers.google.com/identity/protocols/oauth2), Drive scope classification, where `drive.file` is **non-sensitive** (developers.google.com/workspace/drive/api/guides/api-specific-auth), Supabase API keys and Edge Function limits (supabase.com/docs).

---

## 1. Stack

The stack you suggested, with a few additions (reasons given):

- **Vite + React 19 + TypeScript**, **Tailwind v4 + shadcn/ui**, **TanStack Query v5**, **react-hook-form + zod**, **supabase-js v2**: as you suggested.
- **React Router with `HashRouter`**: URLs look like `…github.io/workshop-tracker/#/cars/…`. Deep links and refreshes always work on Pages, with none of the quirks of the 404.html trick. We only use password login, so Supabase's own `#access_token` redirects never collide with the routes.
- **vite-plugin-pwa**: "Add to Home Screen" so the app opens full-screen like a native app, the same as `troskovi`.
- **@react-pdf/renderer** (only loaded on the invoice screen) for PDF invoices.
- **JSZip** for the CSV backup export.
- **Supabase CLI** as an npm dev dependency, so nothing needs a global install. Edge Functions deploy with `--use-api`, so **you don't need Docker locally**.
- **Vitest** for unit tests. The **RLS integration tests run in GitHub Actions** against a throwaway local Supabase stack (CI runners have Docker).

---

## 2. Number and money rules

- **Money:** `bigint` **cents** in the database and integer cents in TypeScript (`type Cents = number`). Never floats.
- **Quantities:** `numeric(12,3)` in the database (4.5 L, 0.25 kg). In code they are converted to integer **thousandths** before any math.
- **Shares:** integer **basis points** (5000 = 50.00 %). Splits use the largest-remainder method, so the cents always add up exactly.
- **Display:** money as `1 234.56€` (non-breaking space between thousands, dot for decimals), dates as `DD.MM.YYYY`, distances in km, volumes in L.
- **Input:** number fields accept both `12,50` and `12.50` and open the decimal keypad on phones.

### Stock valuation: moving weighted average *(recommended)*
Each item keeps two cached numbers that only the database function may change: **qty on hand** and **stock value (cents)**. They always equal the sums of the item's movements.

| Movement | qty | value |
|---|---|---|
| Purchase | `+q` | `+total cost` |
| Use (car / job / workshop overhead) | `−q` | `−round(value × q / qty)`. If you use up the whole stock, it takes exactly the remaining value, so no rounding crumbs are left behind |
| Adjustment down | `−q` | same as use (the value lost is booked as overhead) |
| Adjustment up | `+q` | at the current average cost, or at a unit cost you enter if stock was 0 |
| Return to stock | `+q` | at the average cost **that car or job was actually charged** for the item, so returning reverses the car's cost exactly. You can't return more than was used there |

Rules: stock can't go negative ("only 2 in stock: record a purchase or count adjustment first"). Movements are **immutable**: you can **undo the latest movement** of an item (which restores the exact previous state), and older mistakes are fixed with an adjustment. Descriptive fields (note, supplier, date) stay editable.

I chose this over FIFO because FIFO needs lot tracking, and for a hobby workshop the difference in cost is cents.

**Where the math lives:** pure TypeScript functions in `src/domain/` cover all money and stock math, with Vitest tests. The browser computes the movement and sends it to a database function `post_stock_movement(…, expected_version)`. That function locks the item row, checks nobody changed it in the meantime (optimistic concurrency, with an automatic retry if they did), and enforces the invariants (`qty ≥ 0`, `value ≥ 0`, `value = 0 when qty = 0`).

---

## 3. Database schema

Every table has `created_by`, `created_at`, `updated_by` and `updated_at`. A trigger fills them from `auth.uid()` / `now()`, so they can't be faked. The UI shows "added by David, 12.03.2026".

### Users, partners, settings
| Table | Key columns |
|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `email`, `role` (admin / member), `is_active`, `default_share_bp`. **Every user is a partner.** Supports any number of partners. |
| `accounts` | `id`, `kind` (wallet / partner / external), `partner_id` (unique, null for wallet and external). One **Wallet** row, one **External** row, and one row per partner (created automatically). |
| `settings` | Single row: workshop name, address, phone, email, IBAN (optional), logo (stored as a small, resized data URL so the PDF can always load it), invoice title (default "Invoice"), footer note (e.g. "Not subject to VAT"), invoice number format. |
| `counters` | `name` (e.g. `invoice-2026`), `value`. Used to give invoices gapless sequential numbers. |
| `activity_log` | `at`, `actor_id`, `entity_type`, `entity_id`, `action`, `summary`. Written by triggers and drives "Recent activity". |

### Inventory
| Table | Key columns |
|---|---|
| `items` | `name`, `category` (part / consumable / fluid / other), `brand`, `part_number`, `unit` (pcs / L / ml / kg / m), `min_qty`, `location`, `notes`, `archived_at`, cached `qty_on_hand` and `stock_value_cents` (members can't update these columns directly; only the movement function can), `version` |
| `stock_movements` | `item_id`, `type` (purchase / use_car / use_job / overhead / adjustment / return), `occurred_on`, `qty_delta`, `value_delta_cents`, `car_id?`, `job_id?`, `supplier?`, `reason?` (**required for adjustments**), `note`, `transaction_id?` (the payment for a purchase), `reverses_id?`. Insert only, through the function. |

### Cars
| Table | Key columns |
|---|---|
| `cars` | `make`, `model`, `year`, `vin`, `plate`, `engine`, `fuel`, `mileage_km`, `colour`, `notes`, `status` (bought / in_repair / ready / listed / sold / scrapped), `purchase_date`, `purchased_from`, `asking_price_cents?`, `listing_url?`, `sale_date?`, `buyer?`, `sale_mileage_km?`, `settled_at?` |
| `car_shares` | `car_id`, `partner_id`, `share_bp`. Copied from the partners' default shares when the car is created and editable per car. Must add up to 100 %. |

Money on a car is never stored on the car itself. It comes from:
- the **purchase**: an expense transaction with `category = car_purchase` (it records who paid);
- **parts and consumables from stock**: `stock_movements` of type `use_car` / `return`;
- **car-specific parts**: expense transactions with `category = car_part` plus name and supplier (these never touch inventory);
- **other costs**: expense transactions with `category` set to registration / inspection / transport / ads / insurance / other, plus a free-text label;
- the **sale**: an income transaction with `category = car_sale` (it records where the money went).

### Customer jobs
| Table | Key columns |
|---|---|
| `customers` | `name`, `phone`, `notes`. Reused for repeat customers. |
| `jobs` | `customer_id`, `car_make`, `car_model`, `car_plate`, `car_vin?`, `description`, `status` (open / done / paid), `labor_price_cents`, `invoice_number?`, `invoice_date?`, `settled_at?` |
| `job_lines` | `job_id`, `kind` (stock / bought / other), `description`, `qty`, `sale_price_cents` (defaults to cost, can be overridden), `stock_movement_id?` or `transaction_id?`. The cost comes from the linked movement or transaction. |
| `job_shares` | Same as `car_shares`. |

### Money ledger
| Table | Key columns |
|---|---|
| `transactions` | `occurred_on`, `amount_cents > 0`, `kind`, `category`, `from_account_id`, `to_account_id`, `description`, `counterparty` (supplier / buyer / customer), `car_id?`, `job_id?`, `settlement_id?`, `currency` (always `EUR` for now, so multi-currency stays possible later) |
| `settlements` | `car_id?` or `job_id?`, `settled_on`, `payout_mode` (retain / payout), `breakdown` (a JSON snapshot of the calculation, kept for the record) |
| `allocations` | `partner_id`, `amount_cents` (signed), `occurred_on`, and the source: `settlement_id?`, `transaction_id?` or `stock_movement_id?`. These are **non-cash** entries that give each partner their share of a profit or loss. |

Allowed kinds, enforced by a check constraint:
- **deposit**: partner → wallet
- **withdrawal**: wallet → partner
- **expense**: wallet or partner → external
- **income**: external → wallet or partner
- **transfer**: partner → partner, or wallet ↔ partner (settlements and reimbursements)

**The wallet balance is always computed** (money in minus money out). **A partner's balance** (their capital: what the workshop owes them) is computed as
*put in* (deposits, personal expenses for the workshop, transfers they paid)
− *taken out* (withdrawals, workshop income they received personally, transfers they received)
\+ *profit share* (the sum of their `allocations`).

Allocations are created:
- **when a car or job is settled**: the profit or loss, split by that car's or job's shares;
- **when general overhead is recorded**: an expense or income not tied to a car or job, consumables used as workshop overhead, or a stock count correction. These are split by the **default shares at that moment**. Every overhead cost is therefore shared fairly, and later changes to the default shares don't rewrite history.

The result is that the partners' balances always add up to what the workshop is worth: wallet + stock value + money invested in cars and jobs that aren't settled yet. A unit test checks this invariant.

**Compound writes** (a purchase plus its payment, an expense plus its allocations, a settlement) go through database functions. The pure TypeScript functions calculate the rows, and the database function checks the invariants (for example, that allocations add up to the amount) and writes everything in one transaction.

### Files
| Table | Key columns |
|---|---|
| `attachments` | `entity_type` (car / job / stock_movement / transaction), `entity_id`, `kind` (photo / receipt / invoice / document), `drive_file_id`, `drive_thumb_id?`, `file_name`, `mime_type`, `size_bytes` |
| `drive_folders` | `path` → `drive_folder_id` cache. Only the Edge Function can read or write it. |

### Views (all `security_invoker`, so RLS still applies)
`account_balances`, `car_cost_summary` (sums per car by bucket), `job_summary`, `low_stock_items`.

### Database functions
`post_stock_movement`, `undo_stock_movement`, `issue_invoice_number`, `record_settlement`, `undo_settlement`, and `bootstrap_admin`, which runs only from the SQL editor and only works while no admin exists.

### Row Level Security
- RLS is **on for every table**. The `anon` role gets **no grants at all**, so a signed-out user can't read or write anything.
- Helper functions `app.is_member()` and `app.is_admin()` live in a private schema and check for an **active row in `profiles`**. Being signed in alone is not enough, which also covers the "shared project" case.
- Members can read everything and insert or update business records. Deletes are limited, e.g. a transaction that belongs to a settlement can't be deleted until the settlement is undone.
- `stock_movements` and `settlements` have **no direct write policies**. They change only through the database functions above.
- `profiles`: a member can change only their own `display_name`. Role, active flag and default share change **only through the admin Edge Function**.
- `settings` and the Export page are admin only.
- The **secret key is used only inside Edge Functions** (Supabase injects it there). It is never in the frontend, the repo or GitHub.

### Kept open for later (out of scope for v1 but not blocked)
- **Time tracking**: a new `job_lines.kind = labor_time`.
- **VAT**: add a `vat_rate` column to `job_lines` and a VAT block on the invoice. The numbering stays the same.
- **Multiple currencies**: the `currency` column already exists.
- **Customer portal**: `customers` is its own table, and the role model can gain a `customer` role later.

---

## 4. Money math, settling up

All of this lives in pure, tested functions in `src/domain/`.

- **Car totals:** invested = purchase + stock parts (net of returns) + car-specific parts + other costs. After the sale: **profit** = sale − invested, **margin** = profit ÷ sale, and I also show **ROI** = profit ÷ invested.
- **Settling up a sold car (or a paid job)** has two parts:
  1. **Profit or loss → allocations.** The profit (or loss) is split by the car's shares and added to each partner's balance. This is the same in every mode.
  2. **Cash → suggested transfers.** These decide where the actual money ends up:
     - each partner's **out-of-pocket costs are paid back** from the sale money first (on by default, can be unticked);
     - **payout mode**:
       - **Keep profit in wallet** *(default)*: everything else goes to the wallet.
       - **Pay out profit**: each partner also receives their profit share in cash.
     - The app compares where the money should end up with who actually holds it (who received the sale money), works out the **fewest transfers** needed, and shows them as "who owes whom". Each transfer can be unticked. **Record settlement** writes the allocations and the ticked transfers in one go and marks the car as settled. **Undo settlement** removes them again.

  A cash transfer between a partner and the wallet never changes anyone's balance; it only changes *where* the money sits. That's why unticking a transfer is always safe.

  **Worked example: profit, keep in wallet (default).** The wallet bought the car for 1 000.00€. You paid 200.00€ for parts. 50.00€ of stock was used. The buyer paid **you** 2 000.00€ in cash. The shares are 50/50.
  - Invested 1 250.00€, profit 750.00€, so **+375.00€ is added to each partner's balance**.
  - Cash: you keep 200.00€ (your parts paid back), and the rest goes to the wallet, so **You → Wallet 1 800.00€**.

  **The same car in "Pay out profit" mode:** **You → Wallet 1 050.00€**, **You → Friend 375.00€**, and you keep 575.00€.

  **Worked example: loss, keep in wallet.** The wallet bought the car for 1 000.00€. You paid 200.00€ for parts. The sale brought 900.00€ into the wallet.
  - Invested 1 200.00€, loss 300.00€, so **−150.00€ for each partner**.
  - Cash: **Wallet → You 200.00€** (your parts paid back).

- **Jobs** have the same shares as cars, with two one-tap presets: **"Split by default shares"** or **"All to <name>"**. For a job that's all yours where you took the cash, the settlement just asks you to pay back the wallet for any stock you used. You keep the rest as your profit.
- **Personal purchases not tied to a car** (stock, tools) count toward that partner's "put in". The Partners page has a "Pay back from wallet" shortcut.
- **Partners page:** for each partner it shows Put in · Taken out · Profit share · **Balance**, plus each partner's percentage of the total capital.

---

## 5. App structure and pages

The app is mobile-first. Touch targets are at least 48 px, forms open as bottom sheets, and the decimal keypad opens for numbers. Pickers show your **recent** items and cars first. "Who paid" remembers your last choice, and the date defaults to today.

**Bottom navigation:** Home · Stock (with a red badge showing the low-stock count) · Cars · Jobs · More.
A floating **+** button opens the quick actions: *Add expense, Use from stock, Buy stock, New car, New job*.

| Route | Page |
|---|---|
| `/login` | Email and password |
| `/` | **Dashboard**: wallet balance, each partner's position, cars in progress with the amount invested, open jobs, low stock, recent activity, quick actions |
| `/stock` | Items with search, category chips and a "low only" filter |
| `/stock/:id` | Item: qty, average cost, value, movement history. Buttons: **Buy · Use · Adjust · Return**, plus Undo on the last movement |
| `/stock/shopping-list` | All items at or below minimum, with the last supplier and last price |
| `/cars`, `/cars/:id` | Car cards with status, invested and profit; filter by status; sort. The car page has Details · Costs (grouped) · Photos · Sale · Settle up |
| `/jobs`, `/jobs/:id` | Jobs (Open / Done / Paid). The job page has lines (from stock / bought / other), labor, totals, payment, **PDF invoice**, photos |
| `/money` | Wallet balance and full history, filterable by kind, partner, car or job |
| `/money/new` | Deposit / withdrawal / expense / transfer |
| `/partners`, `/partners/:id` | Positions and history for each partner |
| `/customers` | Customer list with their past jobs |
| `/settings` | Workshop details, logo, invoice settings, default shares *(admin)* |
| `/users` | Create a user, reset a password, disable, set role *(admin)* |
| `/export` | JSON and CSV backup *(admin)* |
| `/account` | Display name, change password, sign out |

**Code layout:**
```
src/
  app/          router, providers, layout, bottom nav
  domain/       PURE + TESTED: money, quantity, stock, carTotals, jobTotals, shares, settlement, ledger, format
  features/     auth, users, inventory, cars, jobs, money, partners, files, dashboard, settings, export
                (each: api.ts with queries and mutations, schemas.ts with zod, components/, pages/)
  lib/          supabase client, generated database.types.ts, query client, image resize
  components/ui shadcn
supabase/
  config.toml, migrations/, functions/{admin-users,files,_shared}/, tests/ (RLS integration tests)
.github/workflows/  ci-deploy.yml (tests, build, Pages), keepalive.yml (optional)
```

**Edge Function `admin-users`:** it checks the caller's token, then requires an **active admin** profile. Actions: list, create (email, display name, temporary password, role, default share; the email is auto-confirmed), set password, disable / enable (Supabase ban plus `is_active = false`), and set role. It refuses to disable or demote the last admin.

**Bootstrap (one-time):** you create your own user in the Supabase dashboard, then run one SQL line: `select app.bootstrap_admin('you@email');`.

---

## 6. Google Drive design

**Why OAuth and not a service account:** a service account has **no storage quota** and can't own files in a personal "My Drive". It only works with Shared Drives, which need Google Workspace. So the Edge Function acts as **you**, using a refresh token for your Google account.

**Scope `drive.file`:** this is a **non-sensitive** scope, so you can publish the OAuth app to **"In production"** without a Google review. That is what stops the 7-day refresh-token expiry you'd get in "Testing". With `drive.file` the app can see only the files it created itself. So:
- don't create the `Workshop` folder by hand; the function creates it;
- you *can* move or rename things in Drive freely, because we store file IDs, not paths.

**Secrets (Supabase → Edge Functions → Secrets):** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `FILE_URL_SIGNING_SECRET`.

**Edge Function `files`:**
- `POST /upload` (signed-in member): accepts the file, a browser-made thumbnail, the record it belongs to and the kind of file. It gets an access token (cached while it's valid), finds or creates the folder path (cached in `drive_folders`), uploads the file, and inserts the `attachments` row.
- `POST /sign`: returns **signed URLs** that expire, so a plain `<img src>` works and the browser can cache images. The URLs stay stable for a day, which means repeat views cost nothing.
- `GET /file/:id?v=thumb|full&exp&sig`: checks the signature and streams the file from Drive.
- `DELETE /:id`: moves the file to **Drive trash** (recoverable for 30 days) and removes the row.

**In the browser:** images are resized to at most 2000 px on the longest side, as JPEG at about 80 % quality (roughly 300–700 KB), plus a 320 px thumbnail. PDFs are passed through, up to 8 MB. Supabase doesn't clearly document a request-size limit for Edge Functions (third-party sources say about 10 MB), and functions get only 2 s of CPU time. That's why all image work happens on the phone and the function only moves bytes.

**Camera:** every upload spot has two buttons, **Take photo**, which opens the rear camera, and **Choose file**.

**Folders:** the app creates **one new folder, `Workshop Tracker`, in your My Drive** and keeps everything inside it:
```
Workshop Tracker/
  Cars/<year> <make> <model> <plate>/Photos
  Cars/<year> <make> <model> <plate>/Receipts      receipts for that car
  Jobs/<year>/<job no> <customer> <plate>/
  Receipts/<year>/                                 stock purchases and general expenses
  Invoices/<year>/<invoice no> <customer>.pdf
  .thumbs/                                         small previews (safe to ignore)
```
File names start with the date: `2026-03-12 brake pads.jpg`.

**Your one-time Google setup** (the full click-by-click guide comes in M6):
1. Google Cloud Console: create the project `workshop-tracker` and enable the **Google Drive API**.
2. Google Auth Platform: set up Branding (app name, your email), set Audience to **External**, and add yourself as a test user.
3. Data access: add the scope `…/auth/drive.file`.
4. Clients: create an OAuth client of type **Web application** with the redirect URI `https://developers.google.com/oauthplayground`.
5. Audience: click **Publish app** to move it to "In production".
6. OAuth 2.0 Playground: under ⚙ check "Use your own OAuth credentials" and enter the client ID and secret. Authorize the scope `https://www.googleapis.com/auth/drive.file`, then click **Exchange authorization code for tokens** and copy the **refresh token**.
7. Paste the four secrets into Supabase. I deploy the function, and the Settings page gets a **"Test Drive connection"** button.

---

## 7. Testing and deployment

- **Unit tests (Vitest):** everything in `src/domain/`, including parsing and formatting, average cost, use, return and undo, car and job totals, share splitting with rounding, settlement (profit, loss, 3 partners, wallet-held and partner-held proceeds), and invoice numbering.
- **RLS integration tests**, run in CI against a local Supabase started in GitHub Actions:
  - a signed-out user can't read or write any table;
  - a signed-in user with no profile sees nothing;
  - a member gets 403 from `admin-users`, can't change roles or settings, can't write `stock_movements` or `items.qty_on_hand` directly, and can't delete a settled transaction;
  - an admin can do all of these.
- **CI/CD (`.github/workflows/ci-deploy.yml`):** on every push: typecheck, unit tests, RLS tests, build. On `main` it also deploys to GitHub Pages, but only if everything passed. The Supabase URL and publishable key are GitHub **repository variables**, as in `troskovi`.
- **Database and functions:** migrations live in `supabase/migrations`. I apply them with `supabase db push` and deploy functions with `supabase functions deploy --use-api` from this machine, after you run `npx supabase login` once. Types come from `supabase gen types`. This keeps a powerful Supabase access token out of GitHub. I can move it into CI later if you want.
- `.env.example` is committed and `.env.local` is git-ignored. No secrets are ever committed.

---

## 8. Milestones

Each milestone ends **deployed and working**, with a commit and a short "test this on your phone" list. When you need to click something in a dashboard, I'll stop and tell you exactly what to click.

| | Scope | What you'll need to do |
|---|---|---|
| **M1** | Repo, scaffold, PWA shell and navigation, CI and Pages deploy; base migration (profiles, accounts, settings, activity log, RLS helpers); login; `admin-users` function plus the Users page; Account page; RLS test harness | Create the Supabase project, turn off sign-ups, create your user, run the bootstrap SQL, `npx supabase login`, set 2 GitHub variables, enable Pages |
| **M2** | Inventory: items, movements function, average-cost math and tests, Buy (with who paid, which also creates the expense; the `transactions` table arrives here), workshop-overhead use, adjustment, undo, shopping list, low-stock badge | Try it on the phone |
| **M3** | Cars: details, status, purchase (who paid), use from stock and return, car-specific parts, other costs, sale, live totals, list with sort and filter | Try it |
| **M4** | Wallet and ledger screens, deposit / withdraw / expense / transfer, partners and positions, car shares, **settle up** plus tests | Check the settlement math against a real car |
| **M5** | Customers, jobs, lines with sale prices, labor, payment, invoice numbering, **PDF** (download), job settlement | Fill in Settings (name, logo, contact) |
| **M6** | Google Drive: `files` function, uploads on cars, jobs, purchases and expenses, thumbnails, viewer, invoice copy to Drive | The Google Cloud setup (§6) and pasting the secrets |
| **M7** | Dashboard, activity feed, quick-actions polish, Export (JSON/CSV), keep-alive, final README | Make your first export |

---

## 9. Decisions (answered 10.10.2026)

1. **Supabase:** a **new, dedicated project**.
2. **GitHub:** public repo `Halakai/workshop-tracker`. The app lives at `https://halakai.github.io/workshop-tracker/`.
3. **Profit after a sale:** it **stays in the wallet**, and partner balances track each partner's share (§4). "Pay out profit" is still available per settlement.
4. **Internet in the workshop:** reliable, so the app is online-only.
5. **Jobs:** the profit can be shared, or belong to just one person (the share presets in §4).
6. **Formats and permissions:**
   - money is shown as `1 234.56€`;
   - invoice numbers look like `2026-001`;
   - the app creates and manages its own `Workshop Tracker` folder in your Drive;
   - permissions as I proposed: members can do everything except manage users, change settings and export data.

---

## 10. Public website (planned and built 11.10.2026)

Your answers:
- **Address:** keep the GitHub address; a domain of your own can come later.
- **Showcase:** flips and customer jobs, only the ones you switch on. A customer job needs a "customer agreed" tick first.
- **For sale:** flips in status Listed, with price.
- **Language:** Croatian and English.
- **Photos:** you pick which photos go on the website (no blur tool), so check plates yourself.
- **Car page:** before/after slider, "what we did", specs.
- **Contact:** call and WhatsApp / Viber buttons (no form).
- **Sections:** services, about us, reviews, location & hours.
- **Who edits:** admins edit the texts in the app.
- **Look:** dark, like the app.
- **Log in:** a small link in the footer.

### Addresses

| What | Address (`https://halakai.github.io/workshop-tracker/…`) |
|---|---|
| Website, Croatian | `/` |
| Website, English | `/en/` |
| One car | `/auti/<name>/`, `/en/cars/<name>/` |
| **The app (direct link)** | **`/app/`**: login, or straight in when already signed in |
| Privacy, terms | unchanged (`/privacy.html`, `/terms.html`) |

- Old links (`…/workshop-tracker/#/cars/…`) forward to `…/app/#/cars/…`.
- The installed phone app keeps working. The next time it checks for an update, the old version removes itself, and the home page sends the installed app straight to `/app/`. Re-adding `/app/` to the home screen is optional.
- The sign-in carries over.

### How the website is made

- **Plain static pages, built by GitHub Actions.**
  - `scripts/build-site.mjs` fetches the published content and resizes the chosen photos (location data is stripped).
  - It writes an HTML page per language and car.
  - That keeps the site fast on phones, and when someone shares a link, WhatsApp, Facebook and Google show the car's name and photo.
- **Without a login, nobody can read anything new in Supabase.**
  - The build calls the `files` function: `GET /files/site-data` and `GET /files/site-photo/:id`.
  - Both need a build token, `SITE_BUILD_TOKEN`, stored in Supabase secrets and in GitHub secrets.
  - Both return only published content, picked in SQL by `website_snapshot()`, which only the service role can call.
  - They never return plates, VINs, customers, purchase prices, costs, notes, or photos you didn't pick. The asking price of a car for sale is the only money shown.
- **Publish:**
  - The app's **Publish website** button calls `POST /files/site-publish`.
  - That starts the `pages.yml` workflow on GitHub, using the secret `GITHUB_PUBLISH_TOKEN`: a token that can only start this repo's workflows.
  - The site is live about 2–3 minutes later, and the app shows Publishing…, Live or Failed.
  - Every merge to main rebuilds the site too.
- **Photos:** resized copies are kept in the GitHub Actions cache, so a publish only fetches new photos from Drive.

### Database (one new migration)

- **`website_cars`:** one row per car or job on the website. Members edit it. It holds:
  - the web address name;
  - title, short line and "what we did" in Croatian and English (English falls back to Croatian);
  - which specs to show: year, engine, fuel, mileage;
  - customer agreed (jobs only), on the website yes/no, and pinned;
  - the before/after photo pair.
- **`attachments.on_website`** (photos only), set with `set_photo_on_website()`.
- **Website texts.** Admins edit them and members can read them:
  - `website_settings`: headline, intro, about us, hours note, Instagram / Facebook;
  - `website_contacts`: name, number, and which buttons (call / WhatsApp / Viber);
  - `website_services`, `website_reviews`;
  - `website_hours`: Monday to Sunday.
- **Workshop name, address and logo** come from Workshop settings. About-us photos go in a "Website" folder in Drive.
- **Activity log:** entries like "Put CAR-003 on the website" and "Took … off the website".
- **Tests:**
  - signed-out visitors read nothing;
  - members can't edit the texts;
  - a job can't go public without the tick;
  - the snapshot leaves out everything private.

### In the app

- **Car and job pages:** a **Website** card. It opens a listing page with the on/off switch, texts, specs, photo picker, before/after pair and web address.
- **More → Website:**
  - Publish button and status;
  - texts, contact buttons, opening hours, services, reviews, links;
  - about-us photos.

### The website

- **Look:** dark like the app (graphite and orange), with an HR | EN switch at the top.
- **Home, in this order:**
  1. Headline with call / WhatsApp / Viber buttons.
  2. For sale.
  3. Our work.
  4. Services.
  5. About us.
  6. Reviews.
  7. Location & hours.
  8. Footer: address, links, privacy, and a small "Prijava / Log in" link.
- **On phones:** a bar at the bottom with Call and WhatsApp.
- **Car page:**
  - swipeable photos with a full-screen view;
  - before/after slider;
  - what we did, specs, and the price if the car is for sale;
  - "Ask about this car" buttons (the WhatsApp message names the car);
  - other cars.
- **Privacy:** no cookies, no tracking and no embedded map (a button opens Google Maps), so no cookie banner is needed.

### Steps

| | Scope | What you'll do |
|---|---|---|
| **W1** | App moves to `/app/` (redirects, old phone app cleans itself up); simple placeholder home with the Log in link | Open the app on the phone once; check it works |
| **W2** | Database and app screens (listing on cars/jobs, More → Website) | Fill in texts, choose cars and photos |
| **W3** | Website generator and design, function routes, Publish button | Create a GitHub token and paste it into Supabase (exact clicks given), then press Publish |

## 11. Login first, customer keys (planned 20.11.2026)

Replaces the public website of §10: nothing is public any more.

Your answers:
- **Website:** only the team sees it, inside the app. The public pages, the Publish button and its tokens go.
- **Job key:** the customer sees the work and the prices they're charged (never costs), paid / still to pay, the photos you tick, and the invoice.
- **Photos:** one tick per photo, "Customers can see". It replaces "On website", and photos already ticked stay ticked.
- **Car key:** you choose per key, for a buyer (like the old website car page, with the asking price) or for the owner (the car's history: what we did and the parts fitted, no prices). A buyer key keeps working after the sale, with a "Sold" badge.
- **Defaults you accepted:**
  - members (partners) get the app like admins;
  - a key is a code like `K7M4-QX9P` plus a link with it, and it works until it's switched off;
  - several keys per job or car, each with a note, an "opened" count and a switch-off;
  - customers stay signed in on their phone;
  - customer pages are in Croatian with an EN switch, in the website's dark look.

### How it's built

- **The main address** (`/`) only forwards:
  - to `/app/` (login, or straight into the app when signed in);
  - with `?k=CODE`, to the customer page.
  - Old website addresses forward to `/app/` too (404.html), and `robots.txt` tells search engines to forget the site.
- **The website and customer pages are a second page of the app, `/app/view.html`.**
  - It uses the website's own styles and the same page components (site/src), drawn in the browser from live data.
  - There's no build step and nothing to publish.
  - Team: `view.html#/…` reads `website_preview()` with the member's login. Photos come as signed links (`/files/sign`).
  - Customers: `view.html#/k/CODE` reads everything through the files function, which checks the key every time.
- **Keys (K2, K3):**
  - table `access_keys` (job or car, kind job / buyer / owner, code, note, created by, switched off, opened count, last opened);
  - SQL `key_view(code)` (service role only) picks exactly what that key may see;
  - wrong codes are counted per IP, and after 20 within 15 minutes that IP is blocked for a while.

### Steps

| | Scope | Database |
|---|---|---|
| **K1** | Login page first; website only in the app (`view.html`); public pages, Publish and its tokens removed | `website_preview()` |
| **K2** | Job keys: Customer access card on jobs, customer job page, "Customers can see" tick, code box on the login page | `access_keys`, `key_view` |
| **K3** | Car keys: buyer and owner pages | extends `key_view` |

### K3 as built (your answers, 21.11.2026)

- **Car keys** on the car page (buyer or owner, changeable later).
- **Website keys:** made under More → Website → Visitor keys. Public (no name) or personal; the only difference is
  the name. Each one chooses its sections, all cars or picked ones, and prices on or off.
- **Every key:** a name and how long it works (until switched off / 1 week / 1 month / 3 months / a date), both
  changeable while in use. **More → Keys** lists them all.
- **Database:** `access_keys.expires_at`, `access_keys.shows` (cleaned by a trigger), `create_access_key()` for
  every kind, `app.key_car_view()`, `app.key_website_view()`; `open_access_key()` checks the end date.

---

## 12. Simpler home, repair manuals (R5, 24.11.2026)

**Asked for:** the app is too complicated, visually and to use; and on cars and jobs, help with the work itself: the
manual for that car (small service, big service…), easy to search. The first idea for a source was lemon-manuals.la.

**Your answers:** Home as big tiles; leave the car and job pages as they are, only add a section; show it before
publishing; look for another site that has European cars and lets its data be read.

**Sources looked at:**

| Site | Why (not) |
|---|---|
| lemon-manuals.la | Only cars sold in the USA (no Passat 1.9 TDI 96 kW); blocks automatic reading |
| **workshop-manuals.com** | **Chosen.** European factory manuals; robots.txt allows every crawler and publishes sitemaps. No licence stated, so the app keeps titles and addresses only |
| AUTODOC Club | Refuses automatic reading; nothing for big jobs on this engine |
| iFixit | Open API, but almost nothing for these cars, and paid for business use |
| erWin (VW), HaynesPro, Autodata, ALLDATA | Official and complete, but paid; no simple API for a small workshop |

**Built:**
- Home: tiles with counts and what needs attention; *Add new*. What was on Home moved: figures and chart to Money →
  Overview, activity to More → Activity, recently opened to Search. Money, Overview and Partners are tabs of one page.
  More is grouped.
- Repair manuals: `car_manuals` (the team's choice per kind of car), `manual_lists` and `manual_indexes` (kept
  indexes, service role only, not in backups), Edge Function `manuals` (`find`, `open`), pages `/manuals`,
  `/manuals/car`, `/cars/:id/manual`, `/jobs/:id/manual`, the section on car and job pages.
- `demo.html` (development only): the app with made-up data.

**To publish:** push the branch and run CI (database tests), `npm run db:push`, `npm run functions:deploy`, merge to
`main`.

**Not known yet:** whether the site answers Supabase's servers as it answers this computer (it is behind Cloudflare).
Try one manual right after deploying the function. If it refuses, the indexes can be fetched from a computer instead.

---

## 13. Vehicles we own and service, quotes, service plans (R6, planned 27.11.2026)

**Asked for:**
- every car gets an owner: me (private), the workshop, or someone else. The owner field suggests everyone with an
  account (like brands on tools), and a newly typed name is an outside owner;
- a car I own is private (only I see it, with a choice to let the others see it); a car owned by anyone else is
  visible to everyone and can't be made private;
- Cars should feel like "the vehicles we've serviced and the ones we own";
- service history with prices for every vehicle; on private cars the money comes from the owner's pocket, the app
  only records what a service cost; private cars also track parts bought for them (tyres and the like);
- quotes in Jobs: list the parts needed with prices without any money leaving the workshop;
- service planning on cars: a maintenance plan **and** a calendar of appointments.

**Your answers:** workshop vehicles are flips **plus** the workshop's own vehicles (not for sale); a workshop
vehicle's money works like a flip's; three tabs (For sale · Ours · Customers); parts from workshop stock may go on a
private car and are charged to its owner; on workshop cars a service is a folder for its costs; a quote is a status
of the job.

### Owners

| Owner | What it is | Money | Who sees it |
|---|---|---|---|
| **Workshop, for sale** | flips, as today | purchase, costs, sale, settle up (unchanged) | everyone |
| **Workshop, own vehicle** | van, tow truck… ("Not for sale") | like a flip: workshop money adds up on the vehicle; settle up if it is ever sold or scrapped | everyone |
| **Member** (you or a partner) | our own cars | from the owner's pocket: services and parts only record their price; parts from workshop stock are charged to the owner at cost | private when the owner added it: only the owner, unless they switch on "Others can see it". A car added for another member is always visible |
| **Customer** (anyone else, from contacts) | cars we service | through jobs, as today | everyone |

- The car form starts with **Owner**: *Workshop* first, then members (you marked), then known contacts; a new name
  is added to contacts ("will be added").
- Workshop cars keep purchase, status (bought → sold) and shares. Member and customer cars have none of these; they
  get *mileage* (not "mileage at purchase") and the owner's phone for customers.
- The owner can change only while the car has no money entries.
- **Privacy lives in the database** (RLS): a private car, its photos, papers, services, parts, plans, keys and
  activity are invisible to the others. Jobs stay visible to everyone (they move workshop money); a job on a private
  car shows the car's name but doesn't open it.
- **Backups** (admins) contain everything, private cars included, read through a database function; otherwise a
  restore would erase the cars the admin can't see.

### Cars tab: For sale · Ours · Customers

- **For sale:** the flips, with today's status chips and "invested".
- **Ours:** workshop vehicles and members' cars (chips: All · Workshop · Mine · each partner's).
- **Customers:** customers' cars, searchable by plate, name and owner, newest job first.
- The last tab used is remembered. Cards show the owner, the last service and (from V4) the next one.

### Jobs ↔ vehicles

- A job picks its vehicle from the list (type-ahead by plate, make, owner; the customer's cars first) or a new one,
  which becomes a customer's car when the job is saved. The job's car fields are copied from the vehicle, so the
  invoice, keys and website stay as they are. A job also gets **mileage**.
- Existing jobs: each distinct car of a customer (same plate, or same make and model when there is no plate) becomes
  a customer's car, and the jobs are linked to it.
- The car page lists the jobs done on it.

### Service history (V2)

- `car_services`: car, date, mileage, what (a list of service types: small service, big service, timing belt, tyres,
  brakes, inspection…; members add), where (us / another garage), note, photos and receipts.
- **Price:** on a workshop car, the sum of the costs filed under it (parts bought, other costs and parts from stock
  get a `service_id`; costs outside a service work as today). On a member's car the price is typed in (paid by the
  owner) plus parts from workshop stock. On a customer's car the jobs are its services (date, mileage, what the
  customer was charged); a service can also be typed in for work done elsewhere.
- The car page shows one **History** list (services and jobs, newest first, with prices and the total).
- **Parts on members' cars** (`car_parts`): name, brand, bought on, from (suppliers), price, mileage fitted, state
  (fitted / stored / gone), note, photos and receipt; optionally part of a service. Tyres: summer and winter sets as
  two parts, one fitted, one stored.
- **Workshop stock on a member's car:** "From stock" posts a `use_car` movement and at once books the cost to the
  owner (an allocation of −value, so their share of the workshop goes down by what they took). Returning reverses it.
  Others see "used for a private car" in the item's history.

### Quotes (V3)

- A job can start as a **Quote**: Quote → Open → Done → Paid.
- **Planned lines** (description, qty, price for the customer, optional expected cost) never touch stock or money.
- **Quote PDF** with its own number and title (Settings, like the invoice title); the customer's job key shows it.
- **Start job** turns the quote into an open job. Each planned line becomes "bought" or "from stock" with one tap,
  keeping the customer's price; only then does money move.

### Service plan (V4)

- `service_plans`: car, service type, due date and/or due mileage, repeat every N months and/or N km, note.
- State: overdue · soon (30 days or 1 000 km) · later. A car's current mileage is the highest one known (the car,
  its services, its jobs).
- **Done** files a service (or opens a job / quote for a customer's car) and plans the next one from the repeat.
- Home gets a **Services** tile with what's due; customers' cars due soon have a call button.

### Calendar (V5)

- `appointments`: date and time, length, vehicle (or just a name and phone), what, optional job / quote / plan, note.
- A **Calendar** page (day by day, a week at a time) and today's appointments on Home.
- A private car's appointment shows to the others only as "busy".

### Steps

| | Scope |
|---|---|
| **V1** | Owners, privacy, workshop vehicles, three tabs, jobs linked to vehicles (old jobs too), job mileage |
| **V2** | Service history, parts on members' cars, workshop stock on a member's car |
| **V3** | Quotes |
| **V4** | Service plan, Home tile |
| **V5** | Calendar |

Each step is shown in `demo.html` before it goes live.

### V1 + V2 as built (27.11.2026, branch `vehicles-v1`)

- **Your answers for V2:** a member's service is its parts plus the work (they add up); every kind of part gets its
  own fields (tyres: season, size, load/speed, DOT, count, tread, on rims; wheels, battery, oil, filter, brakes,
  wipers, bulbs, suspension, timing, clutch, plugs, fluids: see `src/domain/carParts.ts`); on workshop cars costs
  go into a service from the service's page or by picking the service on the cost.
- **Database:** `20261127090000_vehicle_owners.sql` (owners, privacy, `backup_table()`, old jobs → customers'
  cars), `20261127100000_car_services.sql` (`service_types`, `car_services`, `car_parts`, `service_id` on
  transactions and stock movements, `set_movement_service()`, stock on a member's car → allocation to the owner,
  private car named "a private car" in stock activity, receipts as attachments `car_service` / `car_part`).
- **App:** car page History (services, jobs, parts bought and stock outside a service, totals), Parts on our own
  cars, `/cars/:id/services/:serviceId`, `/cars/:id/parts/new|:partId`, service picker on car costs,
  Lists → Service types.
- **To publish:** `npm run db:push`, `npx supabase functions deploy files --use-api` (new attachment types),
  merge to `main`.

## 14. Vehicle value, work items in jobs, car entries by kind (R7, planned 01.12.2026)

**Asked for:**
- a price on the vehicles in Ours (we may have bought them), choosing whether it came out of the wallet or is only
  the vehicle's value;
- jobs: work items like From stock / Part bought / Other, each with its price and a done tick, and changing things
  on the job page without going into Edit;
- cars: services worked out properly by kind. A technical inspection isn't a service and can't be filled in like a
  tyre change.

**Your answers:** workshop vehicles get a price with who paid (wallet, a partner, or nobody through the app);
members' cars only record a price, never from the wallet; "value" means both what we paid outside the app and what
it's worth now. Work: remembered by name, starts with last time's price and shows the lowest and highest asked,
fixed or hourly on every line (last time's choice first, never locked). Parts can belong to a work item: ticking
the work ticks its parts, ticking all its parts ticks the work; when everything is ticked the job becomes Done by
itself. Customers see the ticks. Tap a part of the job page to change just that. Car entries: Service, Inspection
(with registration), Insurance, Tyres, Repair; prices and who paid go in the entry itself; a service is a checklist
with details per item; tyre sets swap by themselves; every entry sets what's due next, with reminders on Home;
customers' cars use the same kinds and a job's work items carry a kind; the workshop vehicles we keep get parts
and tyre sets like members' cars.

### Vehicle price and value (R7-1)

- **Workshop vehicles we keep** (Ours → Workshop): purchase price with **Who paid**: Wallet · each partner ·
  *Not through the app*. The last one is only a record: no money moves, and if the vehicle is ever sold, all the
  sale money counts (nobody is paid back). Flips stay as they are.
- **Members' cars:** *Bought for* (a record; the owner's money, never the wallet's).
- **Worth now** on every Ours vehicle (an estimate with the day it was set); tap the figure on the car page to
  update it. The Ours tab shows what the vehicles in view are worth together.
- DB: `cars.bought_for_cents` (no purchase money entry at the same time), `cars.worth_cents`, `cars.worth_on`.

### Work items in jobs (R7-2)

- Job lines: **Work** · From stock · Part bought · Other. The single labor price goes: each job's labor price
  becomes a work line named after the job (done when the job is Done or Paid), so totals and invoices stay the same.
- **A work line:** name with type-ahead from the work list (`work_types`, remembered on save; Lists → Work, admins
  rename, merge and delete), a kind (Service, Inspection, Insurance, Tyres, Repair or none; remembered per work),
  and its price, **fixed** or **hours × rate**, chosen per line. A known work starts with last time's choice and
  numbers and shows "last time 2 h × 25€ · asked 30–55€ (6×)". The first time, the hourly rate comes from Settings
  (new: hourly rate).
- **Ticks:** work lines (done) and parts (fitted). A part can belong to a work line (chosen when it's added, or
  later). Ticking a work ticks its parts, unticking it unticks them; when all parts of a work are ticked, the work
  is done; unticking one makes it not done. Other lines have no tick.
- **Status:** when every work line and part is ticked, an Open job becomes Done (done today); unticking something
  moves a Done job back to Open. Paid jobs aren't touched.
- **Job page without Edit:** tap the customer and car, the mileage, the title, the notes or a line, and a small
  window opens for just that. The Edit page keeps the Job ID and Delete. The job's "Work" text becomes its
  **Title** (made from the work lines when left empty).
- **Customer's key page:** every work line shows ✓ done or "in progress", and "3 of 5 done".
- **Invoice:** every work line is a row (hourly: "2 h" and the rate as unit price).
- **Car history:** a job shows the kinds of its work (Service · Tyres).
- DB: `job_lines` kind `work`, `work_type_id`, `work_kind`, `hourly_rate_cents` (qty = hours, unit `h`),
  `work_line_id` (a part's work), `done_at`, `done_by`; `work_types`; price figures per work;
  `set_job_line_done()` applies the tick rules and the status in one go; the job key view gets the ticks.
- V3 (quotes) builds on this: a quote is a job whose work and parts are only planned.

### Car entries by kind (R7-3)

The car's **Add** sheet starts with the work done on it: **Service · Inspection · Insurance · Tyres · Repair**,
then the money (Part bought, Other cost, From stock, Purchase, Sell) as today. Customers' cars: Job, and the
same five as "done elsewhere".

Every entry has a date, mileage (where it fits), who did it (us, or a garage/station/company from a saved list),
its **lines** with prices, receipts and photos. On the workshop's cars it has **Paid by** (Wallet or a partner)
and saving it makes the money entry (one per entry; parts from stock as stock movements): no more "make a service,
then add its costs". On members' cars the prices are the owner's (records); parts from workshop stock are charged
to the owner as today. On customers' cars everything is a record.

| Kind | What it asks |
|---|---|
| **Service** | kind (Small service, Big service… list); checklist (Lists → Service items: engine oil, oil filter, air filter, cabin filter, fuel filter, spark plugs, glow plugs, brake fluid, coolant, gearbox oil, timing belt kit, water pump, aux belt, brake pads and discs front/rear, wipers…); a ticked item can take a brand, a spec (5W-30, Mann W712), an amount and where it came from: bought (price) · from stock (item, amount) · we had it; the work price |
| **Inspection** (with registration) | station (list), passed / failed + defects, fees as lines (Inspection, Registration, Road fee, Eco test…: a list, each starting with last time's price), valid until (+1 year) |
| **Insurance** | company (list), AO / Kasko, policy number, price, valid from / until |
| **Tyres** | seasonal swap · new tyres · puncture · balancing · alignment; a swap picks the set that goes on (→ On the car) and the one taken off becomes Stored (where, tread left); new tyres become a new set (details as today), the old ones stored or gone; a price per line |
| **Repair** | what was wrong, the system (Engine, Gearbox & clutch, Brakes, Suspension & steering, Electrics, Exhaust, Cooling & A/C, Body, Other), what was done, parts (bought or from stock), work |

- The workshop vehicles we keep (van…) get the Parts tab and tyre sets like members' cars. Flips don't.
- Old services: Technical inspection → Inspection, Tyres → Tyres, Repair and Brakes → Repair, the rest → Service
  (keeping its kind); a work price becomes a work line; costs filed under a service stay there.
- DB: `car_services.kind` and the per-kind fields (result, defects, valid until, policy…), `car_service_lines`,
  `service_items`, lists for fees, stations and insurers, `save_car_service()` (the entry, its lines, money and
  stock in one go).

### Due next and reminders (R7-4, the first part of V4)

- Every entry can say what's due next: Service (in N km and/or N months; 15 000 km / 12 months first, then the
  car's own last interval), Inspection and Insurance (valid until), Tyres (next swap: 15.11 for winter, 15.4 for
  summer). A newer entry of the same kind replaces the reminder.
- State: overdue · soon (30 days or 1 000 km, from the highest mileage known) · later.
- Home gets a **Due** tile (overdue + soon) → a Due page; car cards and car pages show the next thing due.
- A private car's reminders are only its owner's. Customers' cars: from "done elsewhere" entries; reminders from
  jobs come with V4.

### Steps

| | Scope |
|---|---|
| **R7-1** | Vehicle price and value |
| **R7-2** | Work items in jobs |
| **R7-3** | Car entries by kind |
| **R7-4** | Due next, Due page and Home tile |

Each step is shown in `demo.html` before it goes live.

### R7-1 + R7-2 as built (01.12.2026, branch `r7-work-and-entries`)

- **Database:** `20261201090000_vehicle_value.sql` (`bought_for_cents`, `worth_cents`, `worth_on`; a purchase paid
  through the app clears the outside price), `20261201100000_job_work.sql` (`work_types`, work lines, ticks,
  `set_job_line_done()`, `rename_work_type()`, status triggers, `settings.hourly_rate_cents`, the key view's ticks;
  every labor price became a work line named after the job, done and paid jobs fully ticked). Tests `m19`, `m20`.
- **App:** "Not through the app" in Who paid (own vehicles), Worth on car pages, cards and the Ours tab; the job
  page shows Work and parts with ticks, parts under their work ("Part for this"), progress, Title / Mileage / Notes
  as tap-to-edit rows, the manual card below the work; new jobs take their work right away; Lists → Work;
  Settings → Hourly rate. `labor_price_cents` stays (0 on every job) so old app copies keep working.
- **Demo:** `demo.html` now keeps changes in memory until reload (`src/demo/rpc.ts`: inserts, updates, the
  triggers' rules, job totals and the job functions).

### R7-3 + R7-4 as built (01.12.2026, same branch)

- **Database:** `20261201110000_car_entries.sql`: `car_services.kind` and per-kind fields (result, defects,
  valid from/until, policy, cover, problem, system, `paid_by`, `next_due_on`, `next_due_km`), `car_service_lines`,
  `service_items` (Lists → Service checklist), `transactions.made_by_service_id` (an entry's own money, replaced on
  save, deleted with it), cost type "Service & repairs", `save_car_service()`, `add_service_stock_line()`, parts and
  tyre sets on the workshop's own vehicles, settled cars' entries locked. Old services: types Technical inspection /
  Tyres / Repair / Brakes became kinds, work prices became work lines. Tests `m21`.
- **App:** the Add sheet starts with five tiles (Service · Inspection · Insurance · Tyres · Repair); customers'
  cars get Job and "Done elsewhere". One entry page per kind (`/cars/:id/entries/new?kind=…`,
  `/cars/:id/services/:id/edit`) with checklist, parts (bought, from stock, we had it), fees with last time's
  prices, insurance cover, tyre jobs and set swaps, repair problem and system, the garage's work, Who paid, and
  what's due next. History icons per kind; money made by an entry opens the entry.
- **Due (R7-4):** `src/domain/due.ts`, `/due` page (overdue · soon · later, call button for customers), a Due tile
  across the top of Home, the most urgent reminder on car cards, all of a car's reminders on its page.

---

## 15. v2 (planned 04.12.2026)

**Asked for:** "if this was v1, how would you make it v2?"

**Your answers:** v2 is still our own app, only much better: not a product for other workshops, and not "going
official" with fiscal invoices. You picked **works without signal**; asked to go deeper into entries, **every kind
of service precise**; and asked me to think of features useful in a small workshop. You didn't pick these for now:
QR labels and a receipt reader, push notifications and WhatsApp reminders, a timer and profit reports.

**What v1 lacked:**
- Every kind of service showed the same checklist, so picking Timing belt ticked nothing.
- An item's details were one free-text box.
- There was one reminder per kind, so a timing belt service replaced the oil-change reminder.
- §0 #9's IDs made on the phone were never built, and offline saving needs them.

| Step | What |
|---|---|
| **P1** | Precise services: a template per kind, fields per checklist item, what the car takes, a reminder per item |
| **P2** | Inspection defects by category → repair or job, fault codes, warranty and comebacks, tyre tread per wheel and age |
| **P3** | Check-up sheet (green / amber / red with photos) → recommended work → quote (V3) → the customer approves on the key page |
| **P4** | Works without signal: saved query cache, an Outbox for what's done at the car, request IDs; money admin stays online-only |
| **P5** | Parts to order and Waiting for parts, flip prospects with the highest price to offer, model notes, tyre hotel |

Each step is shown in `demo.html` before it goes live. From P1 on, a save function that P4 will queue takes a
request ID made on the phone, so sending it twice does no harm.

### Precise services (P1)

- **A template per kind of service** (Lists → Service kinds: which checklist items it ticks). Picking a kind ticks
  them, and you untick what wasn't done. Picking another kind swaps the items you haven't touched.

  | Kind | Ticks |
  |---|---|
  | Small service | Engine oil, Oil filter |
  | Big service | Engine oil, Oil filter, Air filter, Cabin filter, Fuel filter, Spark plugs |
  | Timing belt | Timing belt kit, Water pump, Auxiliary belt, Coolant |
  | Brakes | Brake pads front, Brake discs front, Brake fluid |
  | A/C service | Refrigerant, Cabin filter |
  | Gearbox oil | Gearbox oil, Gearbox filter |
  | Battery | Battery |

  An item can be for petrol or diesel engines only (Spark plugs, Glow plugs). It is left out on a car whose fuel
  says otherwise.
- **Fields per checklist item** replace the one "brand, spec or part no." box. They're kept in the list, so an
  admin can add fields to any item, and a member adding a new item gives it fields. A field is text (with
  suggestions), a number (with its unit) or a choice:

  | Item | Fields |
  |---|---|
  | Engine oil | viscosity (5W-30 …), norm (VW 507.00), brand; the amount in L |
  | Filters, plugs, belts, water pump, wipers | brand, part number |
  | Brake pads / discs | brand, part number, measured before (mm) |
  | Brake fluid | DOT 4 / DOT 4 LV / DOT 5.1, water before (%) |
  | Coolant | type (G12 / G12+ / G13 …), protects to (°C) |
  | Gearbox oil | spec (75W-90, ATF, DSG …), brand |
  | Refrigerant | R134a / R1234yf, leak test passed / failed; the amount in g |
  | Battery | brand, Ah, cold-cranking A |

  The line's details are saved as data. Its old text (`detail`) becomes their summary
  ("5W-30 · VW 507.00 · Castrol"), so the history, key pages and invoices keep showing it. Old free text stays.
- **What this car takes:** a card on the car (Photos & docs tab), built from the newest line of each item, e.g.
  "Engine oil 4.3 L · 5W-30 · VW 507.00", "Oil filter Mann HU 7008 z", plus the fitted tyres. Ticking an item
  starts with what the car took last time.
- **A reminder per item.** An item can have an interval (km and/or months):

  | Item | Interval |
  |---|---|
  | Engine oil | 15 000 km / 12 months |
  | Air filter, fuel filter | 30 000 km / 24 months |
  | Cabin filter | 12 months |
  | Spark plugs | 60 000 km / 48 months |
  | Gearbox oil | 60 000 km |
  | Timing belt kit | 120 000 km / 60 months |
  | Brake fluid, refrigerant | 24 months |
  | Coolant | 60 months |

  An entry's form lists what's due next for each ticked item that has an interval. It starts with this car's own
  last interval for the item, else the list's, and can be changed or switched off. The newest line of an item on a
  car is its reminder, whatever kind of entry it came in. So a timing belt no longer replaces the oil, and a timing
  belt done as a Repair counts too. The Due page shows each item on its own ("Engine oil · at 256 800 km"). The
  old reminder of a whole service moves to its Engine oil line; one without an oil line stays as "Service".
- **DB:** `service_items.fields` (jsonb: key, label, type text/number/choice, unit, options), `interval_km`,
  `interval_months`, `only_fuel`; `service_type_items` (members add, admins remove); `car_service_lines.details`
  (jsonb), `next_due_on` and `next_due_km`; `save_car_service()` takes them, plus `p_request_id`
  (`app.applied_requests`: the same request returns the entry saved the first time).

### What this car takes, in full (P1b, asked 04.12.2026)

The user liked the card and asked for "all other stuff this car takes: which oils for the engine, which brakes, the
types of fluid …". The card becomes the car's sheet:

- **Every checklist item, in sections:** Engine, Brakes, Gearbox, Cooling & A/C, Electrical, Wheels & other. Items
  that fit the car's fuel only. Known ones show what it takes and where that came from (an entry's date and km, or
  "written"); the others are listed as "Not known yet", one tap to fill in.
- **Write it on the car, without an entry:** tap a row → its fields (not the readings) + how much it takes + a note.
  It goes to `car_specs` (one row per car and item); whichever is newer, the sheet or an entry's line, is shown and
  starts the next service.
- **Readings aren't specs:** a field can be "measured each time" (pads/discs before, brake fluid water, coolant
  protection, leak test). Those stay on the entry and don't carry to the next one or the sheet.
- **New items:** Engine code, Gearbox (type, code), Power steering fluid, Bulbs, Wheels (tyre size, pressures, bolt
  torque); brake discs ask for their size and minimum thickness. Engine code, Gearbox, Bulbs and Wheels are on the
  sheet only, not the service checklist (`service_items.on_services`).
- **From our other cars:** an item not known yet shows what one of our other cars took: the same engine (and maker
  group, e.g. VW/Škoda/Seat/Audi) for the engine section, the same model and generation for the rest. Tapping it
  opens the form filled in with it, and it names the car it came from. The app has no factory data: there is no
  source we may copy (spec sites forbid it), and guessed oil specs could damage an engine.
- **Share:** the whole sheet as text, e.g. to send to a parts shop.
- **DB:** `service_items.section`, `on_services`; `car_specs` (members on cars they can see; written by
  `save_car_spec()`, which replaces the row or clears it when nothing is left).

### Find online (P1c, asked 04.12.2026)

The user asked that "What this car takes" search the internet and fill itself in ("if it needs something added by hand,
like the engine code, to be certain, that is okay"). Choices (04.12.2026): a paid Claude API web search (the user makes
the key) over a free "look it up" link; Opus 5.5 over Sonnet 5.5.

- **Find online** on the card: the engine code first (optional, it makes the answers surer), then the Edge Function
  `spec-lookup` runs Claude (`claude-opus-5-5`, web search + web fetch, server-side fallback on a refusal) for a
  minute or two in the background; the card follows `spec_lookups` every 3 s.
- **Sent:** make, model, generation, year, engine, fuel, engine code, and the checklist items with their fields (not
  the readings). Never the plate, VIN or owner.
- **Checked before it counts** (`supabase/functions/spec-lookup/lookup.ts`): only our items and their fields, numbers
  as numbers, choices from the list, and a source on a site the search actually read; anything else is dropped.
- **Written:** values it is sure of go on the sheet (`car_specs.found_online`, `source_url`) only where the car knows
  nothing yet: no person's value, no entry line that says what it took (`save_found_specs()`). Unsure ones show as
  "check it"; where the web disagrees with what the car knows, "Online says" shows next to it. Saving a found value
  in its form makes it the person's.
- **Limits:** one running search per car, 40 a month in all (`SPEC_LOOKUP_MONTHLY_LIMIT`), 135 s per search (the
  function's 150 s limit). Each search records its tokens, searches and cost (list prices), shown on the card.
- **Demo:** Find online answers after 5 s with made-up values that say so.
