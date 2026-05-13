# Ledger

A personal finance tracker with a cyberpunk-noir aesthetic. Built with Next.js 15, Supabase, and a companion Android app.

[**Mobile app →**](https://github.com/adisin047/ledger-mobile)

---

## Features

- **Ledger** — full expense log with date grouping, day totals, and per-currency breakdowns
- **Budget matrix** — per-category monthly limits with live progress bars (warn at 70%, over at 100%)
- **Split expenses** — create groups, track who paid, see per-person balances and owed amounts
- **Bill scanning** — photo → Gemini AI extracts line items → review and confirm (20 scans/day)
- **Bank statement import** — upload a PDF → Gemini parses transactions → review before saving (5/day)
- **CSV / XLSX import** — tolerant multi-format date parser, auto-creates missing categories
- **Credit / debit** — income rows tracked separately with green styling throughout
- **Multi-currency** — AUD, INR, USD, EUR, JPY supported; no FX conversion, totals stay per-currency
- **Google OAuth** — one-click sign in, session managed by Supabase SSR

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 App Router |
| Language | TypeScript |
| Styling | Tailwind CSS v3 + custom design system |
| Auth & DB | Supabase (Postgres + Google OAuth + RLS) |
| AI | Google Gemini 2.0 Flash (server-side only) |
| Forms | react-hook-form + Zod |
| Drag reorder | @dnd-kit |
| Date utils | date-fns |
| Excel parsing | SheetJS (CDN tarball) |
| Deployment | Vercel |

## Project structure

```
app/
  api/          # Route handlers (thin — logic lives in lib/)
  expenses/     # Ledger page
  budget/       # Budget matrix
  split/        # Split groups + detail
  import/       # CSV / PDF import
components/     # Shared UI components
lib/
  queries.ts        # Typed Supabase helpers
  split-queries.ts  # Split feature queries
  types.ts          # TypeScript types (camelCase)
  validators.ts     # Zod schemas
  supabase/         # Server + client + mobile Supabase clients
supabase/
  schema.sql        # Full DDL + RLS policies (idempotent, safe to re-run)
design/
  stitch.md         # Design system spec ("The Void & The Lens")
```

## Design system

Obsidian base (`#050505`) · Magenta primary (`#ff007d`) · Glass cards with backdrop-blur · Space Grotesk display · Manrope body · JetBrains Mono amounts.

Defined in `design/stitch.md`. Tokens live in `tailwind.config.ts` and `app/globals.css`.

## Local development

### Prerequisites

- Node.js 20+
- A [Supabase](https://supabase.com) project
- A [Google Cloud](https://console.cloud.google.com) OAuth app (for sign-in)
- A [Google AI Studio](https://aistudio.google.com) API key (for bill scanning — free tier)

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Create environment file
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, GEMINI_API_KEY

# 3. Apply the database schema
# Paste supabase/schema.sql into your Supabase project's SQL editor and run it.

# 4. Start the dev server
npm run dev
```

App runs at `http://localhost:3000`.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/public key |
| `GEMINI_API_KEY` | For AI features | Google AI Studio key — **server-side only, never `NEXT_PUBLIC_*`** |

### Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server at `http://localhost:3000` |
| `npm run build` | Production build + type check |
| `npm run lint` | ESLint |

## Database

Schema and RLS policies: `supabase/schema.sql`. The file is idempotent — safe to re-run after updates.

Key tables: `categories`, `expenses`, `budgets`, `split_groups`, `split_expenses`, `split_payers`, `split_shares`, `scan_usage`, `pdf_parse_usage`.

All tables have RLS enabled. Every row is scoped to `auth.uid()`.

## Mobile app

The companion Android app (Expo / React Native) lives in a separate repo:

**[adisin047/ledger-mobile](https://github.com/adisin047/ledger-mobile)**

It talks directly to Supabase for most features. AI features (bill scanning, PDF import) proxy through this Next.js backend using `Authorization: Bearer <supabase-jwt>`.

---

## License

MIT
