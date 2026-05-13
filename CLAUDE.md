# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Dev commands

### Web (root of repo)

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js dev server at http://localhost:3000. |
| `npm run build` | Full production build + type check — run this before claiming a task is done. |
| `npm run start` | Run the built app. |
| `npm run lint` | Next.js ESLint. |

### Mobile (`cd mobile/` first)

| Command | Purpose |
|---|---|
| `npx expo start` | Start Expo dev server — scan QR with Expo Go on phone for hot reload. |
| `npx expo run:android` | Build debug APK and install on connected device/emulator. |
| `npx expo prebuild --platform android` | Generate native Android project (needed before Gradle release build). |

To build a release APK locally (no EAS queue):
```
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
# APK at android/app/build/outputs/apk/release/
```

EAS cloud build is also set up via GitHub Actions (`mobile/.github/workflows/build.yml`) — push to `main` triggers a build on EAS servers.

### Environment

`.env.local` (gitignored, web root):

```
NEXT_PUBLIC_SUPABASE_URL=https://tagulkfscgzmvwjoawxj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-jwt>
GEMINI_API_KEY=<your-key>        # server-side only — never NEXT_PUBLIC_*. Free tier at aistudio.google.com
```

`mobile/.env` (gitignored):

```
EXPO_PUBLIC_API_URL=http://localhost:3000   # physical device: use machine's local IP
```

The schema and RLS policies live in `supabase/schema.sql`. Paste that into the Supabase SQL editor if the DB is ever reset.

## App identity

The app is named **Ledger** (not "Expense Tracker"). Branding appears in `app/layout.tsx` metadata and throughout the UI (e.g. "LEDGER // 001" in the sidebar, "Ledger Access" on the login page).

## Roadmap

- **Phase 1** (Supabase migration) — **complete** as of 2026-04-22.
- **Phase 2+3** (monorepo + Expo mobile) — **complete** as of 2026-04-23. Monorepo skipped by design; mobile screens all built. Three inconsistencies fixed: `primary` color, JPY decimals, `ExpenseFilters` type.
- **Phase 4** (Android build) — **complete** as of 2026-04-23. Local release APK builds via `expo prebuild` + Gradle. Google OAuth works on device using implicit flow. EAS cloud build also set up via GitHub Actions (`mobile/.github/workflows/build.yml`).
- **Phase 5** (Mobile feature parity) — **complete** as of 2026-04-23. Budget screen: category limits editing, limits total card, drag-to-reorder categories, new category creation. Ledger screen: filters by date/category/amount. Category detail screen. CSV import: immediate (no preview step), tolerant multi-format date parser.
- **Phase 6** (Mobile UX polish) — **complete** as of 2026-04-23. Overview/Ledger/Budget redesigned to match web aesthetic (TX_ IDs, split hero amounts, SEC_XX eyebrows, micro-cards). Month navigation (`← Month →`) on Overview and Budget. Ledger: tap expense → bottom-sheet detail/edit overlay with in-app delete confirm (no native Alert). Overview: ALL TIME SPENDING button → `/all-time` screen. All Time screen: total outflow hero, micro-cards, category breakdown with relative progress bars. Category detail: collapsible date/amount filter panel.
- **Phase 7** (Mobile UX improvements + bill scanning) — **complete** as of 2026-04-23. New Entry: inline "Create new category" from the category pill row. Budget Matrix: whole card tappable (not just name), spent amount is hero number, budget cap shown separately smaller. Monthly cap card redesigned (spent hero, cap label, % utilization, available chip). Bill scanning: 📷 Scan button in New Entry → camera or library picker → image sent to `POST /api/scan-receipt` (Next.js proxy, `GEMINI_API_KEY` server-side only, 20 scans/user/day rate limit via `scan_usage` table) → `/scan-review` screen where user edits items, assigns categories individually or bulk, then confirms to create all expenses at once.
- **Phase 8** (Web app audit + critical fixes) — **complete** as of 2026-04-24. Fixed middleware bug (API routes were being redirected to `/login` for cookie-less requests, breaking mobile→server calls). Added `limit` filter to `ExpenseFilters` / `listExpenses` / `/api/expenses` GET. Dashboard now fetches only 6 recent entries (was loading all historical expenses).
- **Phase 9** (Split + UX improvements — web + mobile) — **complete** as of 2026-04-27.
  - **Web:** Split groups/expenses feature (SEC_05). Budget matrix: click any category card to open expense modal (defaults to current month, toggle to all time). Ledger: day totals now prominently shown in date group headers. Ledger: Owed-to-Me card shows credits from split expenses; click to toggle owed view. `tsconfig.json` now excludes `mobile/` to prevent type errors from Expo-only imports.
  - **Mobile:** 6th tab "Split" (⇌) added. `mobile/app/(tabs)/split.tsx` — groups list with create-group form (name + member picker + inline add-new-person). `mobile/app/split/[id].tsx` — group detail with balance summary, split expense list, add-split-expense bottom sheet (payers section + equal/custom share toggle), edit group modal. Ledger: day totals shown in date group headers; third stat card is now "Owed_To_Me" toggle (fetches `getOwedEntries()`, displays green credit rows). Category detail: defaults to current month (not all time); "This Month" / "All Time" toggle chips above filter panel; total card label updates accordingly. `Expense.splitExpenseId` added to mobile type; split expenses show "SPLIT" badge in ledger.
- **Phase 11** (Split groups UX + ledger debt visibility — web + mobile) — **complete** as of 2026-04-27.
  - **Split groups page:** Entire card is now a `<Link>` (click anywhere → group expenses). Hover reveals delete + `UserPlus` "edit members" button (stops propagation, opens `AddMembersModal`). Per-group balance shown on card: net pending owed vs debts, per currency, color-coded green (owed to you) / red (you owe). Fetches `getOwedEntries()` + `getMyDebts()` on mount.
  - **Ledger — debts:** Added `DebtEntry` type (`groupId`, `payerName`, `debtAmount`, etc). New `getMyDebts()` query (web + mobile) — expenses where self's share > amount paid. New `GET /api/split/debts` route. Debts shown in ledger by default alongside expenses + owed entries.
  - **Ledger — icons:** Pending entries (both owed-to-me and debts) use yellow `Minus` / "—" icon. Settled received entries keep green `ArrowUpRight` / "↑".
  - **Ledger — ALL TIME card:** When owed filter is active, clicking ALL TIME card resets to default view.
  - **`OwedEntry` type:** Added `groupId` field (web + mobile).
  - **Mobile:** `getMyDebts()` added to `mobile/lib/queries.ts`. Ledger loads debts on mount alongside owed entries. Debt rows rendered with same yellow "—" icon and PENDING label.
- **Phase 10** (Payment status system for owed entries — web + mobile) — **complete** as of 2026-04-27.
  - **Schema:** `split_payers.settled boolean NOT NULL DEFAULT false` added (with `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`). UPDATE RLS policy added for `split_payers`. Run updated `supabase/schema.sql` in Supabase SQL editor.
  - **Backend:** `lib/split-queries.ts` — `getOwedEntries()` now reads `settled` from the payer row (not share row). Added `settleOwedEntry(splitExpenseId)` which sets `split_payers.settled = true` for the self person. `PATCH /api/split/owed` endpoint added.
  - **Web Ledger (`app/expenses/page.tsx`):** Owed entries always visible in ledger. "Owed to Me" click = filter to ONLY owed entries (hide regular expenses). Pending entries = amber, settled = green. All-time inflow counts only settled entries; Owed-to-Me card shows only pending (unsettled) sum.
  - **Web ExpenseList (`components/expense-list.tsx`):** Added `onOwedSettled` prop. Pending rows: amber outline + "Mark Received" button. Settled rows: green + "RECEIVED" label.
  - **Mobile (`mobile/app/(tabs)/ledger.tsx`):** Owed entries loaded on mount (always, not just on toggle). Toggle = show ONLY owed entries. Pending rows: amber styling + "Mark Received" button. Settled rows: green. `settleOwedEntry()` added to `mobile/lib/queries.ts`.
- **Phase 12** (Mobile UX polish — web + mobile) — **complete** as of 2026-04-27.
  - **Split — People modal:** Tapping outside the People overlay now closes it (outer `TouchableOpacity` wraps the modal backdrop).
  - **Budget — 2-column square grid:** Categories now render as square cards in a 2-column grid. Card dimensions computed from `useWindowDimensions()` as explicit `width`/`height` (`cardSize = (screenWidth - 44) / 2`, where 44 = 2×16 side padding + 12 gap) so the grid works reliably with `react-native-draggable-flatlist`. Cards are centered with `columnWrapperStyle={{ justifyContent: "center", gap: 12, paddingHorizontal: 16 }}`. ListHeader has its own `paddingHorizontal: 20`. Long-press card to drag-reorder.
  - **Budget — category icons:** Each category card shows a centered emoji icon (52×52 tappable area). Tapping the icon opens a bottom-sheet picker with 48 preset emojis in an 8-column grid, plus a "Remove Icon" button. Icons stored in `categories.icon` (nullable text). Schema: `ALTER TABLE categories ADD COLUMN IF NOT EXISTS icon text`. Types: `Category.icon?: string`. Mobile queries: `updateCategoryIcon(id, icon)`. Web queries: `toCategory` maps `icon` field.
  - **Ledger — card consistency:** Regular expense cards updated to match web aesthetic: `↘` arrow icon (magenta) replacing the category color dot; `SpaceGrotesk_700Bold` for description; TX_ ID subtitle uses `·` separators instead of `//`.
  - **Ledger — pending entry cards:** Pending owed/debt cards restructured: status label on its own line, group name on a second line, no cramped single-line subtitle. "Mark as Received" moved to a dedicated full-width footer tap strip at the bottom of owed cards. Card dimensions widened (`gap: 14`, icon `44px`).
  - **Ledger — pending entry detail sheet:** Tapping any owed or debt card opens a bottom sheet (`selectedPending` state, `Modal animationType="slide"`). Sheet shows: icon + status label, description (large bold), amount (color-coded), detail rows (Date, Group, Paid By, Currency). Actions: "Mark as Received" button (pending owed only), "View in Split →" button navigates to `/split/[groupId]` for editing. Tap backdrop to dismiss. The "Mark as Received" footer on the card itself remains for quick access without opening the sheet.
  - **Tab bar — FAB navigation:** Bottom tab bar now shows 5 tabs only (Overview, Ledger, Budget, Split, Import). "New Entry" removed from the tab row. A floating `+` FAB (56×56, magenta, elevated shadow) is rendered in a 72px transparent strip immediately above the tab bar via `pointerEvents="box-none"` — touches outside the FAB pass through to screen content. Tapping the FAB navigates to `/new-entry`. The `new-entry` tab screen remains in the Expo Router tab group so navigation works; it is simply filtered out of the custom tab bar's rendered routes.
- **Phase 14** (New Entry UX improvements — mobile) — **complete** as of 2026-04-30.
  - **Field order:** Description moved above Amount so the user names the transaction before entering numbers.
  - **Expense / Income toggle:** Segmented control at the top of the form switches between `"debit"` (expense, magenta) and `"credit"` (income, green `#00c96e`). Accent color, heading ("Log Expense" / "Log Income"), placeholder text, and Save button text all respond to the active mode. Passes `transactionType` to `createExpense()`.
  - **Date picker:** Calendar icon (📅) button beside the date text input. On Android, taps open the native system date picker dialog. On iOS, shows an inline calendar (`display="inline"`). Text field still accepts manual `YYYY-MM-DD` entry. `maximumDate` is today (can't pick future dates). `parseLocalDate()` helper avoids UTC-offset issues when constructing the Date object.
  - **FAB floating fix:** Removed the 72px opaque strip that was producing a black bar above the tab bar. The FAB is now rendered with `position: "absolute"` and `top: -(FAB_SIZE/2 + 12)` so it truly floats above the tab bar boundary with no background behind it. Outer wrapper uses `backgroundColor: "transparent"`.
  - **Dependency:** `@react-native-community/datetimepicker` installed (Expo SDK 54 compatible).
- **Phase 13** (PDF bank statement import + bill scan fix + credit transactions — web + mobile) — **complete** as of 2026-04-28.
  - **Bill scan fix (mobile):** `mobile/lib/scan-receipt.ts` now wraps the fetch in an `AbortController` with a 45-second timeout. Catches `AbortError` → "Request timed out" and `TypeError` (network unreachable) → "Could not reach the server" — previously both silently failed. `EXPO_PUBLIC_API_URL` comment updated to document LAN IP requirement for physical device testing.
  - **Schema:** `expenses.transaction_type text NOT NULL DEFAULT 'debit'` added. `pdf_parse_usage (user_id, parse_date, count)` table added with RLS (mirrors `scan_usage`, rate-limits PDF parsing at 5/user/day). Run updated `supabase/schema.sql` in Supabase SQL editor.
  - **Types:** `Expense.transactionType: "debit" | "credit"` added to both `lib/types.ts` and `mobile/lib/types.ts`. `ImportRow.transactionType?: "debit" | "credit"` added (optional — existing CSV import defaults to `"debit"`).
  - **Queries:** `toExpense` maps `transaction_type` → `transactionType` (web + mobile). `bulkCreateExpenses` accepts and stores `transactionType`. Mobile `createExpense` accepts `transactionType`.
  - **New API route `POST /api/import/parse-pdf`:** Auth via cookie session. Rate-limits to 5 PDF parses/user/day via `pdf_parse_usage`. Accepts multipart FormData with `file` (PDF, max 20 MB). Converts to base64, sends to Gemini `gemini-2.0-flash` as `inline_data` with `mime_type: "application/pdf"`. Prompt extracts all cleared transactions as a JSON array `[{date,description,amount,type,currency}]`. Validates and normalizes rows; defaults currency to `"AUD"`, category to `"Other"`. Returns `{ valid: ImportRow[], errors: ImportError[] }` — same shape as the CSV parse route, so `ImportPreview` works unchanged. `maxDuration: 60` for Vercel.
  - **Web import page (`app/import/page.tsx`):** Two-tab switcher — "Spreadsheet (CSV / XLSX)" and "Bank Statement (PDF)". Both tabs feed into the same `ImportPreview` component. PDF tab uploads the file to `/api/import/parse-pdf`, shows a loading state with "Extracting transactions…" message, and surfaces errors. Sidebar updated with PDF import info.
  - **Credit/debit display (web ledger `components/expense-list.tsx`):** Credit expense rows show green `ArrowUpRight` icon, green border, green `+` amount, and `CREDIT` label in the subtitle.
  - **Credit/debit display (web import preview `components/import-preview.tsx`):** Credit rows show green `+` amount and a `CREDIT` chip next to the category chip.
  - **Mobile bank statement import (`mobile/app/(tabs)/import.tsx`):** Added "Import Bank Statement PDF" button below the CSV button. Picks a PDF via `DocumentPicker`, POSTs to `${API_BASE}/api/import/parse-pdf` with Bearer token auth, 60s timeout. On success, stores rows in `mobile/lib/bank-statement-store.ts` and navigates to `/bank-statement-review`.
  - **Mobile review screen (`mobile/app/bank-statement-review.tsx`):** Shows all extracted transactions (date, description, amount, green/magenta `↗`/`↘` icon). Each row has a "change ▾" chip to assign a category from a bottom-sheet picker (FlatList of categories + inline "Create new category" field). Confirm → calls `createExpense()` for each row with `transactionType`. Cancel → clears store and goes back.
  - **Mobile store (`mobile/lib/bank-statement-store.ts`):** Module-level store (same pattern as `mobile/lib/scan-store.ts`). Holds parsed `BankStatementRow[]` and filename.
  - **Mobile ledger credit styling:** Credit expense cards show green `↗` icon, green border, green `+` amount, and `· CREDIT` in the TX_ subtitle.

### Phase 2+3 status

The `mobile/` directory is a standalone Expo app with all 6 tab screens implemented (overview, ledger, new-entry, budget, split, import). The monorepo restructure has been **intentionally skipped** — the decision is to keep `mobile/` as a standalone project and go straight to Phase 4. Shared code duplication is acceptable at this scale.

Mobile talks directly to Supabase JS client — does NOT proxy through Next.js API routes.

### Known mobile ↔ web inconsistencies (fix before or during monorepo)

- `mobile/lib/currency.ts` always formats 2 decimal places — does not special-case JPY to 0 decimals. Must match web behavior.
- `mobile/lib/queries.ts` duplicates `currentMonth()` and `monthRange()` helpers from web's `lib/utils.ts` — these should move to `packages/core` when the monorepo lands.

## Architecture

Next.js 15 App Router + TypeScript + Tailwind + lucide + react-hook-form + zod + SheetJS (`xlsx`, installed from SheetJS CDN). Auth + persistence via **Supabase** (Postgres + Google OAuth). Category drag-reorder via **@dnd-kit**. Date utilities via **date-fns**. Class merging via **clsx + tailwind-merge** (`cn()` in `lib/utils.ts`).

### Data flow

```
[Client page/component]  ──fetch──▶  [app/api/* route]
                                         │
                                         ▼
                                  lib/queries.ts  (typed helpers)
                                         │
                                         ▼
                                  lib/supabase/server.ts  (cookie-aware Supabase client)
                                         │
                                         ▼
                                  Supabase Postgres (RLS enforces per-user scoping)
```

Server components and API routes use `createClient()` from `lib/supabase/server.ts`. Client components use `lib/supabase/client.ts`. **Middleware** (`middleware.ts`) refreshes sessions on every request and redirects unauthenticated users to `/login`. Authenticated users hitting `/login` are redirected to `/`.

### Tables (see `supabase/schema.sql` for the canonical DDL)

- `categories (id bigint, user_id uuid, name, limit_amount, limit_currency, color, position int, created_at)` — unique on `(user_id, name)`. `position` controls sidebar/panel ordering (default 0, updated via drag-reorder). `color` is a hex string auto-assigned from a 12-color palette via `pickColor()` in `lib/queries.ts`.
- `expenses (id bigint, user_id uuid, category_id, description, amount, currency, expense_date, created_at)` — ordered by `expense_date DESC, id DESC`.
- `budgets (user_id uuid, month text, amount, currency, updated_at)` — composite PK `(user_id, month)`. Budget is **per-currency** — there is no global budget across currencies.
- `scan_usage (user_id uuid, scan_date date, count int)` — composite PK `(user_id, scan_date)`. Tracks daily receipt scan count for rate limiting. The `/api/scan-receipt` route upserts this before calling Gemini; `user_id` must be passed explicitly (same caveat as `upsertBudget`).
- `split_people (id, user_id, name, is_self, created_at)` — reusable contacts per user. The `is_self=true` row identifies the logged-in user as a participant. Auto-created on first group creation.
- `split_groups (id, user_id, name, created_at)` — named groups.
- `split_group_members (group_id, person_id)` — junction. The `is_self` person is always added automatically.
- `split_expenses (id, group_id, user_id, description, total_amount, currency, expense_date, category_id)` — the "bill" for a group event.
- `split_payers (id, split_expense_id, person_id, amount_paid)` — who fronted money for an expense.
- `split_shares (id, split_expense_id, person_id, share_amount, settled)` — each person's owed share.
- `expenses.split_expense_id` — nullable FK added to `expenses`; set when an expense is auto-created for the user's share of a split bill.

All tables have **RLS enabled** with policies `auth.uid() = user_id` for select/insert/update/delete. The `user_id` column defaults to `auth.uid()` on insert — query helpers never need to set it explicitly (except `upsertBudget` and `scan_usage` upserts, because conflict resolution needs it in the payload). `split_group_members` and `split_payers`/`split_shares` are scoped via the parent table's `user_id` (joined through `split_groups` or `split_expenses`).

A `seed_default_categories` trigger fires on `auth.users` insert and pre-populates six starter categories (Food, Transport, Bills, Entertainment, Shopping, Other) for every new signup.

### camelCase ↔ snake_case

TS types (`lib/types.ts`) use camelCase (`expenseDate`, `limitAmount`). Postgres columns use snake_case. Mapping happens in `lib/queries.ts` via `toCategory` / `toExpense` / `toBudget`. Callers of `queries.ts` never see raw rows.

### Auth flow

- `/login` — client component, renders "Continue with Google" button. Calls `supabase.auth.signInWithOAuth({ provider: 'google', redirectTo: /auth/callback })`.
- `/auth/callback` — exchanges the OAuth code for a session and redirects home.
- `/auth/signout` — POST-only route handler; clears the session and redirects to `/login`.
- `middleware.ts` — gates every non-API path except `/login` and `/auth/*`. **API routes (`/api/*`) are explicitly excluded** so they can handle their own auth — redirecting API routes returns HTML which breaks JSON clients (especially the mobile Bearer-token pattern).
- Root layout (`app/layout.tsx`) fetches the user and conditionally wraps children in `<AppShell userEmail={…}>`. Login page renders outside the shell.

### Currency handling

Each expense carries its own ISO 4217 currency code. **There is no FX conversion anywhere.** Totals, budget bars, and category limits all group by currency — if the user enters expenses in AUD and INR, the UI shows two separate totals, not a single combined number.

Default currency is **AUD** (`DEFAULT_CURRENCY` in `lib/currency.ts`). INR is included as a primary option. The supported list is closed — if a user needs a code that isn't in `CURRENCIES`, add it there and update the `CurrencyCode` union in `lib/types.ts`. JPY is formatted with 0 decimal places; all others use 2.

### Schema-first editing pattern

When adding a new entity or field, always update these together:

1. `lib/types.ts` — the TS type (camelCase).
2. `lib/validators.ts` — the zod schema used by API routes.
3. `supabase/schema.sql` — the DDL (snake_case) + RLS policies.
4. `lib/queries.ts` — the read/write helpers and `toX` row mappers.

Run the updated SQL in Supabase's SQL editor (the file is idempotent — safe to re-run). Forgetting any one of these will compile but silently drop the field at some layer.

### Split feature (`app/split/`, `lib/split-queries.ts`, `app/api/split/`)

Pages: `/split` (group list) and `/split/[id]` (group detail with expenses, balance summary, new expense form). Nav item: SEC_05.

Queries in `lib/split-queries.ts`. API routes under `app/api/split/`: `people`, `people/[id]`, `groups`, `groups/[id]`, `expenses`, `expenses/[id]`, `owed`.

When a split expense is created, `createSplitExpense()` automatically inserts a row into `expenses` for the user's share (linked via `split_expense_id`). This makes the user's share appear in the regular ledger and count against budgets without any extra steps.

`GET /api/split/owed` returns `OwedEntry[]` — expenses where the user paid more than their share. The ledger page fetches these when the "Owed to Me" card is clicked; they render as green credit rows in `ExpenseList`.

### API routes

All under `app/api/*`. Each route validates input with the corresponding zod schema from `lib/validators.ts` and returns `{ ... }` on success or `{ error }` on failure. The route handlers are thin — real logic lives in `lib/queries.ts`.

`/api/import/parse` is multipart (accepts a File); everything else is JSON. `/api/import` expects the already-validated rows returned by `/api/import/parse` — the two-step flow is deliberate so the user can review/cancel before inserting.

`/api/categories/reorder` — POST, accepts `{ positions: { id, position }[] }`, updates drag-reorder order for all categories in one call.

`/api/scan-receipt` — POST, mobile-only. Accepts `{ image: string (base64), mimeType: string }` with `Authorization: Bearer <supabase-jwt>`. Authenticates via `lib/supabase/mobile.ts` (bearer token, not cookies), enforces 20 scans/user/day via `scan_usage`, then calls Gemini (`gemini-2.0-flash`) server-side. Returns `ScanResult` (merchant, date, currency, items[]). This is the pattern to follow for any future API route called by the mobile app.

### Undocumented but important behaviors

- **Expense form draft persistence** — `ExpenseForm` saves the in-progress form to `localStorage` under the key `expense-draft`. Drafts are restored on remount and cleared on successful submit.
- **Inline category creation** — `ExpenseForm` includes a toggle to create a new category without leaving the expense form. The new category is saved immediately on confirm.
- **Category auto-creation on import** — `bulkCreateExpenses()` in `lib/queries.ts` auto-creates any category named in an import row that doesn't already exist, assigning it a color via `pickColor()`. `newCategories` in the import response reflects this count.
- **Progress bar states** — `components/progress-bar.tsx` has three visual states: normal (magenta), warn at ≥70% utilization (amber), over at ≥100% (red).
- **Category color auto-assignment** — `pickColor()` cycles through a fixed 12-color palette based on how many categories exist. Color is set on create; not re-assigned on rename.
- **No pagination** — The expenses list loads all matching rows in one query. No cursor or offset pagination exists yet. `listExpenses` does accept a `limit` filter (used on the dashboard to fetch only 6 recent entries) — not exposed in the Ledger UI.
- **No state management library** — All state is local React hooks. This is intentional for the current app scope.

### Excel / CSV import contract

Format is documented **in the UI** on `/import` (right sidebar). If you change the accepted columns or formats, update:

- The spec block in `app/import/page.tsx`
- The parser in `lib/parse-sheet.ts`
- The zod schema in `app/api/import/route.ts`

The parser is tolerant by design: column order is free, header names are case-insensitive, dates accept `YYYY-MM-DD`, `D/M/YYYY`, Excel date cells, or anything `new Date(...)` can parse. Currency codes are uppercased and rejected if not in the supported list. Blank rows are silently skipped.

## Design system

**Source of truth: `design/stitch.md`** — "The Void & The Lens". Obsidian base (`#050505`), magenta primary (`#ff007d`), glass `.lens` cards with backdrop-blur, Space Grotesk display + Manrope body + JetBrains Mono amounts. Design mockups live in `design/stitch_cyberpunk_neon_finance_hub/` (not code — reference only).

Tokens live in two files that must stay in sync:
- `tailwind.config.ts` — `colors.surface.*`, `colors.on.*`, `colors.primary`, `colors.tertiary`, `colors.outlineVariant`, display/label type scale.
- `app/globals.css` — component classes: `.surface`, `.lens`, `.lens-modal`, `.floating-bar`, `.surface-section`, `.surface-elevated`, `.btn-primary`/`.btn-secondary`/`.btn-tertiary`/`.btn-pill`/`.btn-danger`, `.field`/`.field-sm`, `.label`, `.chip`/`.chip-info`/`.chip-danger`, `.nav-item`, `.progress-track`/`.progress-fill`, `.amount-mono`, `.sec-label`, `.scanlines-overlay`, `.ambient-glow`, `.glow-blob`.

Hard rules:
- **No 1px borders. Tonal layers only.** If an edge is required, use `outline-variant` at 15% opacity ("ghost border"), raised to 30% on hover.
- Body text is `on-surface` (`#E6E6E6`) — never `#FFFFFF`.
- Sections open with a `SEC_XX // NAME` eyebrow (`.sec-label`) above a `display-lg` headline.
- Inputs have no enclosing box — single bottom border, magenta underline on focus.
- Icons use `strokeWidth={1.25}` (prefer the `<Icon>` wrapper in `components/icon.tsx`).
- `amount-mono` on every monetary value.
- `primary` is `#ff007d` (not `#ff0073` — the config is authoritative, not stitch.md if they differ).

## Mobile app (`mobile/`)

Expo SDK ~54, React Native 0.81.5, React 19. Expo Router (file-based, `app/` dir). NativeWind v4 (Tailwind v4 — note: different config format from web's Tailwind v3).

### Stack
- Auth: `expo-auth-session` + `expo-web-browser` (Google OAuth). Redirect URI uses `ledger://` scheme (configured in `app.json`).
- Session storage: `expo-secure-store`.
- Supabase: direct `createClient` (not SSR). Same URL/anon-key as web.
- Import: `expo-document-picker` + `expo-file-system/legacy` (`readAsStringAsync`). CSV only — SheetJS is not used on mobile (manual parse instead).
- Receipt scanning: `expo-image-picker` (camera + library). Image sent as base64 to the Next.js `/api/scan-receipt` proxy — Anthropic key never in mobile bundle.
- Drag reorder: `react-native-draggable-flatlist` (used in Budget screen). Requires `GestureHandlerRootView` at root.
- Fonts: `@expo-google-fonts/space-grotesk`, `manrope`, `jetbrains-mono` (loaded in root `_layout.tsx`).

### Screens
| File | Route | Status |
|---|---|---|
| `app/login.tsx` | `/login` | Done |
| `app/(tabs)/overview.tsx` | `/` | Done |
| `app/(tabs)/ledger.tsx` | `/ledger` | Done — day totals, Owed-to-Me toggle, SPLIT badge, pending entry detail sheet |
| `app/(tabs)/new-entry.tsx` | `/new-entry` | Done — reached via FAB only (not a visible tab) |
| `app/(tabs)/budget.tsx` | `/budget` | Done — limits, 2-column square grid, centered emoji icons, drag reorder (long-press), new category |
| `app/(tabs)/split.tsx` | `/split` | Done — groups list, create group (name + member picker), people manager (tap outside to close) |
| `app/(tabs)/import.tsx` | `/import` | Done (CSV + PDF bank statement) |
| `app/bank-statement-review.tsx` | `/bank-statement-review` | Done — review/edit/confirm extracted bank transactions before saving |
| `app/category/[id].tsx` | `/category/:id` | Done — defaults to current month, This Month/All Time toggle, limit progress |
| `app/all-time.tsx` | `/all-time` | Done — total all-time outflow, category breakdown with relative bars |
| `app/scan-review.tsx` | `/scan-review` | Done — review/edit scanned receipt items before saving; per-item and bulk category assignment |
| `app/split/[id].tsx` | `/split/:id` | Done — group detail, balance summary, split expense form (equal/custom split, multi-payer) |

### Mobile data flow

Most features (expenses, categories, budgets):
```
[React Native screen]  ──direct call──▶  mobile/lib/queries.ts
                                               │
                                               ▼
                                         mobile/lib/supabase.ts  (SecureStore session)
                                               │
                                               ▼
                                         Supabase Postgres (RLS enforces per-user scoping)
```

Features involving third-party secrets or server-side logic (receipt scanning):
```
[React Native screen]  ──fetch + Bearer token──▶  Next.js /api/* route
                                                         │
                                                         ▼
                                                  lib/supabase/mobile.ts  (validates JWT, RLS works)
                                                         │
                                                         ▼
                                                  Third-party API (Anthropic, etc.)
```

The second pattern is the required approach for any feature that uses a secret API key. The mobile app authenticates to Next.js routes via its existing Supabase JWT (`Authorization: Bearer <token>`) — no separate auth system needed.

### Mobile queries (`mobile/lib/queries.ts`) additions
- `updateCategoryLimit(id, limitAmount, limitCurrency)` — PATCH category limit fields.
- `reorderCategories(positions: { id, position }[])` — parallel UPDATEs for drag reorder.
- `updateExpense(id, input)` — full PATCH for description/amount/currency/categoryId/expenseDate.
- `listExpenses` supports `minAmount` / `maxAmount` / `limit` filters.
- `toExpense()` now maps `splitExpenseId` from `split_expense_id`.
- **Split functions** (all direct Supabase calls, same pattern as other queries):
  - `ensureSelfPerson()` — upserts the `is_self=true` person row, returns it. Called internally by create-group and create-split-expense.
  - `listSplitPeople()` / `createSplitPerson(name)` / `deleteSplitPerson(id)` — people CRUD.
  - `listSplitGroups()` / `getSplitGroup(id)` / `createSplitGroup(name, memberIds)` / `updateSplitGroup(id, name, memberIds)` / `deleteSplitGroup(id)` — group CRUD; create always adds the self-person.
  - `listSplitExpenses(groupId)` / `getSplitExpenseById(id)` / `createSplitExpense(input)` / `deleteSplitExpense(id)` — split expense CRUD. `createSplitExpense` auto-inserts a regular `expenses` row for the user's share (linked via `split_expense_id`). `deleteSplitExpense` cleans up the linked expense too.
  - `getOwedEntries()` — computes expenses where the user paid more than their share; returns `OwedEntry[]` sorted by date desc.

### Mobile UX patterns
- **Month navigation** — `prevMonth(m)` / `nextMonth(m)` pure helpers, `selectedMonth` state, `→` disabled at `currentMonth()`. Used in Overview and Budget. `useFocusEffect(useCallback(fn, [selectedMonth]))` re-runs on both screen focus and month change.
- **Tap-to-edit overlay (Ledger — expenses)** — bottom sheet Modal with `animationType="slide"`. Detail view shows TX_ ID, description, amount, date/currency/category rows. In-app delete confirm via `confirmingDelete` boolean state (no `Alert.alert`). Edit mode has all fields editable including a separate category-picker Modal.
- **Tap-to-detail overlay (Ledger — pending entries)** — `selectedPending` state holds `{ type: "owed" | "debt"; entry }`. Tapping an owed or debt card opens a bottom sheet showing description (large), amount (color-coded), plus detail rows (date, group, paid-by for debts, currency). Actions: "Mark as Received" (pending owed only), "View in Split →" (navigates to `/split/[groupId]`). The "Mark as Received" footer on the card itself remains for quick access. Debt entries have no settle action — the user is the debtor, not the payer.
- **Ledger card style** — regular expense cards use a `↘` text icon (magenta, 15pt) in a 44px circle, `SpaceGrotesk_700Bold` for description, `·` separators in the TX_/category subtitle. Pending owed/debt cards: 44px circle icon (`—` amber / `↑` green), status label on line 1, group name on line 2, amount right-aligned. "Mark as Received" is a full-width footer strip (amber, separated by a thin border) — not an inline button competing with the amount.
- **Ledger Owed-to-Me toggle** — third stat card (`Owed_To_Me`) is a `TouchableOpacity`. On press flips `showOwed`; when active, `displayExpenses` and `displayDebts` are emptied so only owed rows show. Owed rows rendered inline within matching date groups, or as standalone date groups if no regular expenses on that date. Debt rows always shown (unless owed filter active). `owedTotals` per-currency sum shown in stat card.
- **Ledger day totals** — for each date group, `dayTotals` is computed from the group's expense items; per-currency amounts are rendered after the divider line in the group header (JetBrains Mono, `text-on-surface`).
- **Budget 2-column grid** — categories render as square cards via `react-native-draggable-flatlist` with `numColumns={2}`. Card dimensions: `cardSize = Math.floor((screenWidth - 44) / 2)` (44 = 2×16 side padding + 12 gap). `columnWrapperStyle={{ justifyContent: "center", gap: 12, paddingHorizontal: 16 }}` centers the two cards per row. `ListHeaderComponent` has its own `paddingHorizontal: 20` — it does NOT inherit `columnWrapperStyle`. Cards use explicit `width: cardSize, height: cardSize, marginBottom: 12` (not `flex:1` + `aspectRatio`, which collapses in draggable list). Long-press to drag-reorder. Card layout: top row (color dot + "Limit"/"Edit" action), center (tappable emoji icon + name), bottom (spent amount + progress bar or "—").
- **Category detail month default** — screen initialises `applied` state to `{ from: monthRange(currentMonth()).from, to: monthRange(currentMonth()).to }` so data loads scoped to the current month. "This Month" / "All Time" chip toggles above the filter panel instantly swap the applied range. `hasActiveFilters` is only true when the user has set amount filters or a date range different from the default month — prevents permanent "Filters active" highlight.
- **Category detail filters** — collapsible panel with From/To date TextInputs and Min/Max amount TextInputs. "Apply" sets `applied` state; `useEffect([id, applied])` re-fetches. "Clear" resets to current-month defaults (not empty). Filter toggle button turns magenta only when custom filters are active.
- **Split groups list (`/split`)** — `useFocusEffect` loads groups + people on every tab focus. "New Group" opens a bottom-sheet: name field, member chips from `listSplitPeople()`, inline "Add new person" field that calls `createSplitPerson()` and immediately selects them. Long-press a group card to delete it. "People" button opens a separate modal for people CRUD; tapping outside the People modal (backdrop `TouchableOpacity`) closes it.
- **Split group detail (`/split/:id`)** — `useFocusEffect` loads group + expenses + categories. Balance summary computed client-side from `SplitExpense[]` (paid − share per person per currency). "Add Split Expense" opens a bottom-sheet: description, total, currency, date, optional category, "Who Paid" section (tap member chip to mark as payer, enter their amount), "Split" mode toggle (Equal shows computed preview; Custom shows per-member amount fields with running total). On save, `createSplitExpense()` writes payers/shares and auto-creates the user's ledger expense. Long-press an expense card to delete. "Edit" button opens a modal to rename the group and toggle members.
- **All Time screen (`/all-time`)** — hero card with per-currency totals using same split-render as Overview (prefix/whole/frac). Category breakdown sorted by total descending; each row has a relative progress bar (`barPct = total / maxTotal * 100`) colored by the category's own color.

### Mobile design tokens (`mobile/tailwind.config.js`)
Same surface hierarchy and font families as web. Primary is `#ff007d` (fixed 2026-04-23). Uses `tailwindcss@^3.4.0` — NativeWind v4 requires Tailwind v3, not v4. NativeWind v4 uses a `preset` import pattern instead of extending the default theme.

## Things deliberately not built yet

The user has flagged these for later — don't build them speculatively. If a change seems to need them, ask first:

- **Auto-categorization** (predicting category from description).
- **Default currency from user's IP / geolocation** — currently hardcoded to AUD.
- **Suggested budgets from city / profession / average earning.**
- **Income / net-worth tracking.** The app only tracks outflows right now. Do not add income, accounts, or balance concepts without explicit ask.
- **Pagination** on the expenses list.

## Gotchas

- `next-env.d.ts` is auto-managed by Next. Don't hand-edit it.
- **Middleware must not redirect `/api/*` routes.** The middleware excludes paths starting with `/api` from the login-redirect logic. If you ever remove that exclusion, mobile requests to `/api/scan-receipt` (and any future mobile API routes) will receive an HTML redirect instead of JSON, breaking silently. Web API routes are safe because browsers send cookies — but returning HTML to a fetch() client is never correct.
- **`/api/expenses` supports `?limit=N`** — added 2026-04-24. Used internally by the dashboard to load only 6 recent entries. The Ledger page does not use this (it needs full filtered results for grouping).
- The `xlsx` package comes from SheetJS's CDN tarball (not the npm registry version, which has known vulnerabilities with no fix). Keep this import pinned in `package.json`.
- `upsertBudget` must pass `user_id` explicitly in the upsert payload — `DEFAULT auth.uid()` only applies on bare inserts, not on conflict-resolving upserts.
- If you add a new Supabase table, remember to **enable RLS and write policies for it**. A table without RLS is readable by every authenticated user — dangerous.
- `primary` color in `tailwind.config.ts` (web) is `#ff007d`. `stitch.md` says `#ff0073` — the config is the source of truth. Mobile config was corrected to `#ff007d` on 2026-04-23.
- `mobile/` has its own `.git` repo (separate from the root). If the monorepo restructure moves it to `apps/mobile/`, the inner `.git` must be removed or handled as a submodule.
- NativeWind v4 (used in mobile) has a different config format from v3 — it uses `preset: nativewind/preset` rather than `content` + `theme.extend`. Don't mix up the two configs.
- NativeWind v4 requires **Tailwind CSS v3** (`^3.4.0`), NOT v4. Using `tailwindcss@4.x` breaks the metro config load with "NativeWind only supports Tailwind CSS v3".
- EAS CLI on Windows (Node 20) fails to load `metro.config.js` due to a Windows path ESM loader bug. Use GitHub Actions (Linux runner) for EAS cloud builds, or build locally with `expo prebuild` + Gradle.
- For development iteration, `npx expo start` + Expo Go on phone is the fastest loop. Google OAuth won't work in Expo Go (wrong redirect scheme) but all other features do.
- Mobile Google OAuth uses **implicit flow** (`flowType: "implicit"` in `mobile/lib/supabase.ts`). PKCE flow fails on Android because the code verifier stored via SecureStore is not found when `exchangeCodeForSession` runs (SecureStore async timing issue). With implicit flow, `access_token` and `refresh_token` come back in the hash fragment of the redirect URL and are set via `supabase.auth.setSession()`.
- Mobile `babel.config.js` has `nativewind/babel` in `presets` (not `plugins`) — NativeWind v4's babel export returns a preset-format object and Babel rejects it as a plugin.
- `react-native-reanimated` v4 requires `react-native-worklets` as a separate peer dependency — install it alongside reanimated. **Pin both to exactly what Expo SDK 54 bundles**: `react-native-reanimated@~4.1.1` and `react-native-worklets@~0.5.1`. Using a newer minor version (e.g. 4.3.0 / 0.8.1) causes a TurboModule interface mismatch crash in Expo Go ("TurboModule method 'installTurboModule' called with 1 arguments (expected argument count: 0)"). Always use `npx expo install` or check `node_modules/expo/bundledNativeModules.json` before upgrading these.
- The mobile `android/` directory is generated by `npx expo prebuild --platform android` and is not committed. Re-run prebuild if the directory is missing or after major dependency changes.
- Local release build requires `ANDROID_HOME` set to `$HOME/AppData/Local/Android/Sdk` on Windows if not already in the environment.
- `app/index.tsx` exists as a redirect to `/login` — Expo Router needs it as the initial route before the auth redirect fires in `_layout.tsx`.
- Mobile CSV import uses `expo-file-system/legacy` (import path `"expo-file-system/legacy"`) for `readAsStringAsync` — the top-level `expo-file-system` export deprecated this function in newer SDK versions.
- Mobile CSV date parser (`parseDate()` in `app/(tabs)/import.tsx`) accepts: `YYYY-MM-DD`, `YYYY/MM/DD`, `YYYY.MM.DD`, `MM/DD/YYYY` (when day > 12), `MM-DD-YY` / `MM/DD/YY` (2-digit year → 2000s), `DD-MM-YYYY` / `DD/MM/YYYY` / `DD.MM.YYYY`, `DD MMM YYYY`, `MMM DD YYYY`, and JS `new Date()` fallback. If adding formats, keep order specific-to-general to avoid ambiguous matches.
- Bill scan flow: mobile sends base64 image + Supabase bearer token → `POST /api/scan-receipt` (Next.js, server-side) → Gemini API (key is `GEMINI_API_KEY` in `.env.local`, never exposed to the client). The route authenticates the token via `lib/supabase/mobile.ts`, checks the `scan_usage` table (20 scans/user/day limit), increments usage, then calls Gemini. Model: `gemini-2.0-flash` (free tier: 1,500 req/day). Get key at aistudio.google.com.
- `lib/supabase/mobile.ts` creates a Supabase client from a bearer token (not cookies). Use this pattern for all future API routes called by the mobile app — it makes RLS and `auth.uid()` work correctly with the mobile session JWT.
- Scanned receipt data is handed off between New Entry and the scan-review screen via a module-level store in `mobile/lib/scan-store.ts` (not router params, which can't carry complex objects). `clearScanData()` is called on confirm or cancel.
- `expo-image-picker` is installed and the plugin is registered in `app.json`. Camera and photos permissions are requested at runtime. After `npx expo prebuild`, the Android manifest and iOS plist are auto-populated with the permission strings.
- Mobile points to the Next.js backend via `EXPO_PUBLIC_API_URL` in `mobile/.env` (safe to expose — it's just a URL, not a secret). Default is `http://localhost:3000`. For physical device testing, set it to the machine's local IP (e.g. `http://192.168.1.42:3000`). Android emulator uses `http://10.0.2.2:3000`.
- Mobile import is **immediate** — no preview/confirm step. File is picked → parsed → all valid rows inserted in one pass. Errors (bad format rows) are shown in the result card with a count.
- **`react-native-draggable-flatlist` + `numColumns`**: `flex: 1` + `aspectRatio: 1` on items does NOT reliably fill columns — items collapse to content width and sit left. Always use explicit `width`/`height` computed via `useWindowDimensions()`. Pattern: `cardSize = Math.floor((screenWidth - containerPad) / numCols) - itemMargins`, then set both `width: cardSize` and `height: cardSize` on the item style.
- **Floating FAB above tab bar**: The FAB lives inside the custom `tabBar` render prop (`app/(tabs)/_layout.tsx`). It is rendered in a `<View style={{ height: 72 }} pointerEvents="box-none">` that sits above the actual tab bar `<View>`. `pointerEvents="box-none"` makes the container touch-transparent so screen content beneath remains tappable; only the `<TouchableOpacity>` FAB inside it captures touches. The `new-entry` route stays in the `<Tabs>` group so `navigation.navigate("new-entry")` works, but is filtered out of the rendered tab items with `state.routes.filter(r => r.name !== "new-entry")`.
- **`columnWrapperStyle` vs `ListHeaderComponent`**: In `DraggableFlatList` (and `FlatList`) with `numColumns`, `columnWrapperStyle` is applied only to item rows — NOT to `ListHeaderComponent`. If you set `paddingHorizontal` in `columnWrapperStyle`, the header will have no horizontal padding. Always add padding directly to the header's root `<View>`.
- **PDF bank statement import flow (mobile)**: Mobile picks a PDF via `DocumentPicker`, reads it via `FileSystem.readAsStringAsync(..., { encoding: Base64 })`, and POSTs it as a `multipart/form-data` body (with a fake `{ uri, name, type }` object — React Native's FormData accepts this). Auth via `Authorization: Bearer <token>` — same pattern as `scan-receipt`. 60-second `AbortController` timeout. Parsed rows are stored in `mobile/lib/bank-statement-store.ts` (module-level, like `scan-store.ts`), then the user is navigated to `/bank-statement-review` to review, reassign categories, and confirm.
- **PDF bank statement import (web)**: `POST /api/import/parse-pdf` accepts multipart FormData from the browser. Uses `pdf_parse_usage` table (not `scan_usage`) for rate-limiting — 5 parses/user/day. Returns `{ valid: ImportRow[], errors: ImportError[] }` — identical shape to the CSV parse route, so `ImportPreview` works with no changes. The web import page at `/import` shows a two-tab switcher (Spreadsheet / Bank Statement).
- **`transaction_type` column**: Added to `expenses` table. Values: `"debit"` (default, money out) or `"credit"` (money in). Credit rows display with green styling and `+` prefix in both web and mobile ledgers. Import preview also highlights credits in green. CSV import always defaults to `"debit"` — the field is optional in `ImportRow`.
- **`pdf_parse_usage` table**: Mirrors `scan_usage` exactly. PK `(user_id, parse_date)`. Increment-before-call pattern (same as `scan_usage`) so a failed Gemini call still counts against the limit. Must be added via `supabase/schema.sql` in Supabase SQL editor (already in the file).
- **`lib/api-utils.ts` — shared API helpers**: All web API routes use `requireAuth()` (returns the user ID string or a 401 NextResponse), `parseId(raw)` (validates a route param is a positive integer), and `internalError(msg)` (500 shorthand). Every route handler must call `requireAuth()` and immediately return if the result is a `NextResponse`. Every database call must be wrapped in try/catch returning `internalError(...)` on failure.
- **API route security checklist**: Every new route must — (1) call `requireAuth()` first, (2) validate all input with Zod or explicit checks, (3) wrap DB calls in try/catch, (4) never return raw error objects (only human-readable strings). The middleware excludes `/api/*` from cookie-based redirect, so auth is the route's own responsibility.
- **File upload limits**: `/api/import/parse` enforces 10 MB max size + `.csv`/`.xlsx` extension only. `/api/import/parse-pdf` enforces 20 MB max + `application/pdf` MIME type. `/api/scan-receipt` enforces 20 MB decoded image size + allowlisted MIME types (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/heic`, `image/heif`).
- **Documentation**: A beginner-friendly learning guide lives at `docs/GUIDE.md`. It explains every layer of the stack (Supabase, RLS, Auth, Next.js, API routes, TypeScript, Zod, React Native, Expo, Tailwind, NativeWind, AI) using this app as a case study. Target audience: absolute beginners with minimal tech background.
