# Ledger — A Complete Beginner's Guide to Building a Full-Stack Finance App

This guide uses the **Ledger** app as a real-world case study to teach you how modern web and mobile apps are built from scratch. You don't need prior experience — every concept is explained from the ground up.

By the end you will understand how to build an app that:
- Stores data securely in a cloud database
- Lets users sign in with Google
- Shows data in a web browser and on a mobile phone
- Uses AI to extract information from photos and PDFs
- Keeps each user's data private, even in a shared database

---

## Table of Contents

1. [What Is This App?](#1-what-is-this-app)
2. [The Big Picture — How All the Pieces Connect](#2-the-big-picture)
3. [The Database — Supabase and PostgreSQL](#3-the-database)
4. [Row Level Security — Privacy by Default](#4-row-level-security)
5. [Authentication — Signing In with Google](#5-authentication)
6. [The Web App — Next.js](#6-the-web-app)
7. [API Routes — The Backend in the Same Project](#7-api-routes)
8. [TypeScript — Catching Mistakes Before They Happen](#8-typescript)
9. [Zod — Validating Data at the Boundary](#9-zod)
10. [The Mobile App — React Native and Expo](#10-the-mobile-app)
11. [Styling — Tailwind CSS and NativeWind](#11-styling)
12. [AI Features — Gemini for Receipt and PDF Parsing](#12-ai-features)
13. [Security Principles Applied in This App](#13-security)
14. [File Structure Explained](#14-file-structure)
15. [How to Run This App Yourself](#15-how-to-run)
16. [Glossary](#16-glossary)

---

## 1. What Is This App?

**Ledger** is a personal expense tracker. Think of it as a digital notebook where you write down every time you spend money. It also lets you:

- Organise spending into **categories** (Food, Transport, Bills…)
- Set **budgets** and see progress bars
- Split bills with friends
- Import bank statements automatically using AI
- Scan paper receipts with your phone camera

The same data appears in both a **website** and a **phone app**, because both connect to the same cloud database.

---

## 2. The Big Picture

Here is how every piece connects. Read this diagram left to right:

```
[User's Browser]          [User's Phone]
       │                        │
       ▼                        ▼
  Next.js Web App          Expo Mobile App
  (runs on Vercel)         (runs on Android)
       │                        │
       │ (API calls)            │ (direct DB calls)
       ▼                        │
  Next.js API Routes ◄──────────┘  (for AI features only)
       │
       ▼
  Supabase (Cloud)
  ├── PostgreSQL Database
  ├── Auth (Google login)
  └── Row Level Security (data privacy)
       │
       ▼
  Gemini AI (Google)
  (receipt / PDF reading)
```

**Key insight:** The mobile app talks directly to the database for most things (list expenses, add expense, etc.), but uses the web server as a "middleman" for AI features — because the AI API key must stay secret and can never be put inside the phone app.

---

## 3. The Database

### What is a database?

A database is a filing cabinet on a computer that stores information permanently. When you close the app, your data is still there. When you open the app on a different device, it's still there.

This app uses **PostgreSQL** — a very popular and powerful database — hosted by a service called **Supabase**.

### What is Supabase?

Supabase is a service that gives you a PostgreSQL database, authentication (login), and real-time features, all managed for you. You don't need to run your own database server.

Think of Supabase as a managed filing cabinet in the cloud. You tell it what drawers (tables) to create, what goes in each drawer, and who is allowed to open it.

### Tables

A **table** is like a spreadsheet with rows and columns. Each row is one record (e.g. one expense). Each column is one piece of information about that record.

This app has these tables:

#### `categories` table
| Column | Type | What it stores |
|--------|------|----------------|
| id | number | Unique ID auto-assigned by the database |
| user_id | UUID | Which user owns this category |
| name | text | e.g. "Food", "Transport" |
| color | text | Hex colour e.g. "#f97316" |
| limit_amount | number | Optional spending limit |
| position | number | Order in the list (for drag-reorder) |
| icon | text | Optional emoji e.g. "🍕" |

#### `expenses` table
| Column | Type | What it stores |
|--------|------|----------------|
| id | number | Unique ID |
| user_id | UUID | Which user owns this |
| category_id | number | Which category (links to categories.id) |
| description | text | e.g. "Coffee at Gloria Jeans" |
| amount | number | e.g. 4.50 |
| currency | text | e.g. "AUD", "INR" |
| expense_date | date | e.g. "2026-04-15" |
| transaction_type | text | "debit" (money out) or "credit" (money in) |

#### `budgets` table
| Column | Type | What it stores |
|--------|------|----------------|
| user_id | UUID | Which user |
| month | text | e.g. "2026-04" |
| amount | number | Budget cap for that month |
| currency | text | Which currency this budget is in |

### The schema file

All these table definitions live in `supabase/schema.sql`. SQL (Structured Query Language) is the language used to talk to databases. Here's what creating a table looks like:

```sql
create table if not exists public.expenses (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid(),
  description text not null,
  amount      numeric not null,
  currency    text not null,
  expense_date date not null
);
```

Breaking it down:
- `create table if not exists` — create this table, but only if it doesn't already exist (safe to re-run)
- `bigint generated always as identity primary key` — auto-numbering ID column (1, 2, 3…)
- `uuid not null default auth.uid()` — user ID, automatically set to the logged-in user
- `text not null` — a text field that cannot be empty
- `numeric not null` — a number field that cannot be empty

### Foreign keys — linking tables together

The `category_id` column in `expenses` is a **foreign key** — it references a row in the `categories` table. This is how relational databases connect related data.

```sql
category_id bigint null references public.categories(id) on delete set null
```

If a category is deleted, any expense that referenced it gets its `category_id` set to null (rather than deleting the expense too).

### Indexes

```sql
create index if not exists expenses_user_date_idx on public.expenses (user_id, expense_date desc);
```

An **index** is like the index at the back of a book — it makes looking things up much faster. Without an index, the database reads every row to find what you need. With an index, it jumps straight there.

---

## 4. Row Level Security

### The problem: shared database, private data

All users share the same database tables. Without protection, any user could read anyone else's expenses. This would be a serious privacy problem.

**Row Level Security (RLS)** solves this. It's a feature of PostgreSQL that applies rules to every single database query — automatically.

### How it works

```sql
alter table public.expenses enable row level security;

create policy "expenses_select_own" on public.expenses
  for select using (auth.uid() = user_id);
```

This says: "When anyone tries to SELECT rows from expenses, only give them rows where `user_id` equals their own user ID."

`auth.uid()` is a special Supabase function that returns the ID of whoever is making the request. If you're not logged in, it returns null — meaning you get zero rows back, not an error.

### Why this matters

Even if a bug in the app code accidentally tries to fetch all expenses, the database still only returns the current user's expenses. The security is enforced at the database level, not just the app level. This is called **defence in depth** — multiple layers of protection.

---

## 5. Authentication

### What is authentication?

Authentication is the process of verifying who you are. When you sign in to the app with Google, you're authenticating. The app then knows which user you are for all future requests.

### How Google OAuth works (simplified)

```
1. User clicks "Continue with Google"
2. Browser redirects to Google's login page
3. User enters their Google credentials
4. Google says "yes, this is a real person" and redirects back to our app
5. Our app gets a token (a long string) that proves the user is authenticated
6. That token is stored (in a cookie for web, in SecureStore for mobile)
7. Every future request includes this token so the server knows who you are
```

### Supabase handles all of this

You don't have to build any of this yourself. You just call:

```typescript
supabase.auth.signInWithOAuth({ provider: 'google' })
```

And Supabase handles the entire flow.

### Sessions and cookies

A **session** is a period where you're logged in. The app stores your session in a **cookie** (web) or **SecureStore** (mobile).

- **Cookie**: A small piece of data stored in your browser. The browser sends it with every request automatically.
- **SecureStore**: Expo's encrypted storage on Android/iOS — like a cookie but more secure for mobile.

### The middleware

In the web app, `middleware.ts` runs on every page request. It checks whether you have a valid session. If not, it redirects you to the login page. This is why you can't access `/expenses` without being logged in.

```typescript
const { data: { user } } = await supabase.auth.getUser();
if (!user && !isAuthRoute) {
  // Redirect to login
}
```

---

## 6. The Web App

### What is Next.js?

Next.js is a **framework** built on top of React. A framework is a set of tools and conventions that make building apps easier — you follow the structure it provides and it handles a lot of complexity for you.

React is a JavaScript library for building user interfaces. Next.js adds:
- **File-based routing** — a file at `app/expenses/page.tsx` automatically becomes the `/expenses` URL
- **Server-side rendering** — pages can be generated on the server, not just in the browser
- **API routes** — you can write backend code in the same project
- **Optimisations** — automatic code splitting, image optimisation, etc.

### App Router

This app uses Next.js's **App Router** (introduced in Next.js 13). The folder structure maps directly to URLs:

```
app/
├── page.tsx              → /  (dashboard)
├── expenses/
│   └── page.tsx          → /expenses
├── import/
│   └── page.tsx          → /import
├── split/
│   ├── page.tsx          → /split
│   └── [id]/
│       └── page.tsx      → /split/123 (dynamic route)
└── api/
    └── expenses/
        └── route.ts      → POST/GET /api/expenses
```

### Server Components vs Client Components

This is an important concept in modern React:

- **Server Components** (default in App Router): Run on the server. Can directly fetch data from the database. Never sent to the browser as JavaScript — only the rendered HTML is sent. More secure, faster initial load.

- **Client Components** (`"use client"` at the top of the file): Run in the browser. Needed for anything interactive — buttons, forms, hover effects, state that changes.

```typescript
// Server Component — runs on server, can access DB directly
export default async function ExpensesPage() {
  const expenses = await listExpenses(); // direct DB call
  return <div>{expenses.map(e => <ExpenseCard key={e.id} expense={e} />)}</div>;
}

// Client Component — runs in browser, handles interactions
"use client";
export function ExpenseForm() {
  const [amount, setAmount] = useState(""); // useState only works in client components
  return <input value={amount} onChange={e => setAmount(e.target.value)} />;
}
```

### TypeScript and `.tsx` files

TypeScript is JavaScript with type annotations. Instead of just writing `amount`, you write `amount: number` — and the compiler tells you if you ever accidentally pass a string where a number is expected.

`.tsx` files are TypeScript files that can contain JSX (HTML-like syntax inside JavaScript).

---

## 7. API Routes

### What are API routes?

An **API** (Application Programming Interface) is a way for two pieces of software to talk to each other. API routes in Next.js are server-side functions that respond to HTTP requests.

HTTP is the protocol your browser uses to communicate with servers. The main request types are:
- **GET** — fetch data ("give me all my expenses")
- **POST** — create something ("create a new expense")
- **PATCH** — update something ("change this expense's amount")
- **DELETE** — remove something ("delete this expense")

### Example: `/api/expenses/route.ts`

```typescript
export async function GET(req: Request) {
  // 1. Check the caller is logged in
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth; // returns 401 if not logged in

  try {
    // 2. Read query parameters from the URL
    const url = new URL(req.url);
    const from = url.searchParams.get("from"); // e.g. "2026-04-01"

    // 3. Fetch from database
    const expenses = await listExpenses({ from });

    // 4. Return as JSON
    return NextResponse.json({ expenses });
  } catch {
    // 5. Handle errors gracefully
    return NextResponse.json({ error: "Could not fetch expenses" }, { status: 500 });
  }
}
```

### HTTP status codes

Every HTTP response includes a status code:
- `200` — OK, everything worked
- `201` — Created (something new was made)
- `400` — Bad Request (the caller sent invalid data)
- `401` — Unauthorized (not logged in)
- `403` — Forbidden (logged in but not allowed)
- `404` — Not Found
- `413` — Payload Too Large (file too big)
- `429` — Too Many Requests (rate limit hit)
- `500` — Internal Server Error (something broke on our side)
- `503` — Service Unavailable (a dependency is down)

### The query layer: `lib/queries.ts`

API routes are kept thin — they only handle HTTP concerns (parsing, validation, auth, response format). All actual database logic lives in `lib/queries.ts`:

```typescript
export async function listExpenses(filters: ExpenseFilters = {}): Promise<Expense[]> {
  const supabase = await createClient();
  let q = supabase.from("expenses").select("*");
  if (filters.from) q = q.gte("expense_date", filters.from);
  if (filters.to) q = q.lte("expense_date", filters.to);
  q = q.order("expense_date", { ascending: false });
  const { data, error } = await q;
  if (error) throw error;
  return (data as ExpenseRow[]).map(toExpense);
}
```

This separation keeps each part focused on one job. If you need to change how expenses are fetched, you change `queries.ts` — not every API route.

### camelCase vs snake_case

Databases use `snake_case` column names (`expense_date`, `category_id`). TypeScript uses `camelCase` (`expenseDate`, `categoryId`). The `toExpense()` function maps between them:

```typescript
function toExpense(r: ExpenseRow): Expense {
  return {
    id: r.id,
    expenseDate: r.expense_date,  // snake → camel
    categoryId: r.category_id,
    // ...
  };
}
```

---

## 8. TypeScript

### Why TypeScript?

JavaScript is a flexible language — but that flexibility causes bugs. For example, this JavaScript is perfectly valid but wrong:

```javascript
const total = "50" + 20; // = "5020" (string concatenation, not addition!)
```

TypeScript catches this before you ever run the code:

```typescript
const amount: number = "50"; // Error: Type 'string' is not assignable to type 'number'
```

### Types in this app

The main types live in `lib/types.ts`:

```typescript
export type Expense = {
  id: number;
  description: string;
  amount: number;
  currency: CurrencyCode;       // must be "AUD" | "INR" | "USD" etc.
  categoryId: number | null;    // can be null (uncategorised)
  expenseDate: string;          // "YYYY-MM-DD"
  transactionType: "debit" | "credit";
  createdAt: string;
};
```

`"debit" | "credit"` is a **union type** — it means the value can only be exactly one of those two strings. If you try to assign `"refund"`, TypeScript will error.

### Interfaces vs Types

Both `interface` and `type` define the shape of an object. This app uses `type` throughout for consistency. The practical difference is small — `type` is slightly more flexible.

---

## 9. Zod

### What is Zod?

TypeScript types only exist at compile time (when you write and build code). By the time the code runs, all type information is gone. So if a user sends bad data to your API, TypeScript alone won't catch it at runtime.

**Zod** is a validation library that checks data at runtime. You define a schema (what valid data looks like) and Zod tells you whether incoming data matches it.

### Example

```typescript
import { z } from "zod";

const expenseSchema = z.object({
  description: z.string().min(1).max(200),
  amount: z.number().positive(),
  currency: z.enum(["AUD", "INR", "USD"]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

// In an API route:
const body = await req.json().catch(() => null);
const parsed = expenseSchema.safeParse(body);

if (!parsed.success) {
  // parsed.error contains exactly what was wrong
  return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
}

// parsed.data is now guaranteed to be valid
const { description, amount, currency, date } = parsed.data;
```

`safeParse` never throws — it returns either `{ success: true, data: ... }` or `{ success: false, error: ... }`. This is much better than letting invalid data crash your app.

All schemas live in `lib/validators.ts`.

---

## 10. The Mobile App

### What is React Native?

React Native lets you write mobile apps using the same React patterns you use for the web — but instead of rendering HTML, it renders native Android/iOS components.

```typescript
// Web React (renders HTML)
<div className="container">
  <p>Hello</p>
</div>

// React Native (renders native components)
<View style={{ padding: 16 }}>
  <Text>Hello</Text>
</View>
```

The logic (state, data fetching, business logic) is the same. Only the UI components differ.

### What is Expo?

Expo is a toolkit built on top of React Native that makes development much easier:
- **Expo Go**: An app you install on your phone that lets you test your code instantly without building a full APK
- **Expo Router**: File-based routing (same concept as Next.js App Router, but for mobile)
- **Pre-built libraries**: Camera, document picker, secure storage — all managed for you

### File-based routing in Expo

```
mobile/app/
├── login.tsx              → Login screen
├── (tabs)/
│   ├── _layout.tsx        → Tab bar definition
│   ├── overview.tsx       → Home tab
│   ├── ledger.tsx         → Expenses list tab
│   ├── budget.tsx         → Budget tab
│   ├── split.tsx          → Bill splitting tab
│   └── import.tsx         → Import tab
├── split/
│   └── [id].tsx           → Group detail screen
└── bank-statement-review.tsx → Review imported transactions
```

The `(tabs)` folder name with parentheses is a special Expo Router convention — it groups screens that share a tab bar without adding `tabs` to the URL.

### Mobile data flow

The mobile app talks directly to Supabase (not through the Next.js API):

```typescript
// mobile/lib/queries.ts
import { supabase } from "./supabase";

export async function listExpenses(): Promise<Expense[]> {
  const { data, error } = await supabase
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false });
  if (error) throw error;
  return data.map(toExpense);
}
```

This works because Supabase's JavaScript client works in React Native just like in the browser. The RLS policies protect the data regardless of where the request comes from.

### Why the mobile app uses the web server for AI

The Gemini API key must never go into the mobile app. If it did, anyone who downloaded the APK could extract it and use it for free at your expense.

Instead:
1. Mobile takes a photo
2. Mobile sends photo to `POST /api/scan-receipt` (your Next.js server)
3. Next.js server (which has the Gemini API key) calls Gemini
4. Next.js server returns the extracted data to the mobile app
5. The API key is never in the mobile app

The mobile app proves it's a legitimate user by including a **Bearer token** in the request header:

```typescript
headers: { Authorization: `Bearer ${session.access_token}` }
```

The server extracts this token and verifies it with Supabase before doing anything.

### Building and distributing

- **Development**: `npx expo start` → scan QR code → opens in Expo Go on your phone (instant hot reload)
- **Testing**: `npx expo run:android` → builds a debug APK and installs it
- **Production**: `npx expo prebuild --platform android` then `cd android && ./gradlew assembleRelease` → creates a signed APK for distribution

---

## 11. Styling

### What is CSS?

CSS (Cascading Style Sheets) tells the browser how to display HTML — colours, fonts, spacing, layout. Without CSS, everything looks like a plain text document.

### Tailwind CSS (web)

Tailwind is a "utility-first" CSS framework. Instead of writing custom CSS classes, you apply small pre-made classes directly in your HTML:

```html
<!-- Traditional CSS approach -->
<div class="my-card">
  <p class="my-card__title">Hello</p>
</div>
<!-- Then in a separate .css file: .my-card { padding: 16px; border-radius: 8px; } -->

<!-- Tailwind approach -->
<div class="p-4 rounded-lg bg-gray-900">
  <p class="text-lg font-bold text-white">Hello</p>
</div>
```

Every class has one job: `p-4` = padding 16px, `rounded-lg` = border-radius, `text-lg` = font size. This approach is much faster to write once you know the class names.

### NativeWind (mobile)

NativeWind brings Tailwind-style class names to React Native:

```typescript
// Instead of:
<View style={{ padding: 16, borderRadius: 8, backgroundColor: '#111' }}>

// You can write:
<View className="p-4 rounded-lg bg-gray-900">
```

NativeWind translates these class names into React Native style objects at build time.

### The design system

This app has a consistent visual language defined in two files:
- `tailwind.config.ts` — custom colour tokens (`surface`, `primary: #ff007d`, etc.)
- `app/globals.css` — component-level CSS classes (`.lens`, `.btn-primary`, `.chip`, etc.)

The design is called "The Void & The Lens": an obsidian (near-black `#050505`) background with magenta (`#ff007d`) accents and glassy "lens" cards.

---

## 12. AI Features

### What is an LLM?

A Large Language Model (LLM) is an AI system trained on enormous amounts of text. It can read, understand, and generate human language — and in this case, understand images and PDFs too.

This app uses **Google Gemini** (`gemini-2.0-flash`) — a fast, free-tier-available model that understands images and documents.

### Receipt scanning

```
User takes photo → Image converted to base64 string →
Sent to Gemini with a prompt →
Gemini reads the receipt and returns structured JSON →
App displays the items for the user to review → User confirms → Expenses saved
```

The **prompt** is the instruction you give the AI:

```
Extract all purchased items from this receipt.
Return ONLY a JSON object with this exact shape:
{ "merchant": "...", "date": "...", "currency": "...", "items": [...] }
```

By being very specific about the output format, you ensure the response can be parsed reliably.

### Bank statement PDF parsing

The same approach works for PDFs. Gemini can read multi-page bank statements and extract all transactions, regardless of the bank's format — because it understands the meaning of what it reads, not just fixed column positions.

```
PDF uploaded → Converted to base64 → Sent to Gemini as inline_data →
Gemini extracts all cleared transactions →
Returned as ImportRow[] → User reviews and confirms
```

### Rate limiting

AI APIs cost money per call. To prevent abuse, the app tracks how many times each user has called the AI today using database tables (`scan_usage`, `pdf_parse_usage`). If the limit is reached, the server returns `429 Too Many Requests`.

```sql
-- Usage is tracked per user per day
create table public.scan_usage (
  user_id   uuid not null,
  scan_date date not null,
  count     int  not null default 0,
  primary key (user_id, scan_date)
);
```

---

## 13. Security

Security is not one thing — it's a set of practices applied at every layer.

### Never trust the client

The "client" is anything outside the server — the browser, the mobile app, even a developer's curl command. Always validate and sanitise data that comes from the client.

```typescript
// BAD — trusting the client's amount directly
const amount = body.amount;
await supabase.from("expenses").insert({ amount });

// GOOD — validating with Zod first
const parsed = expenseSchema.safeParse(body);
if (!parsed.success) return error response;
await supabase.from("expenses").insert({ amount: parsed.data.amount });
```

### Authentication on every route

Every API route that touches user data checks whether the caller is authenticated:

```typescript
const auth = await requireAuth();
if (auth instanceof NextResponse) return auth; // stops execution if not logged in
```

### Secrets stay on the server

API keys (Gemini, Supabase service role) are stored in `.env.local` — a file that is never committed to git and never sent to the browser. In Next.js, only variables prefixed with `NEXT_PUBLIC_` are sent to the browser.

```
# .env.local
GEMINI_API_KEY=...          ← server only, never exposed
NEXT_PUBLIC_SUPABASE_URL=... ← safe to expose (public URL)
```

### Defence in depth

Multiple layers protect data:
1. **Middleware** — redirects unauthenticated web users to login
2. **API route auth** — returns 401 if no valid session
3. **RLS policies** — database only returns the current user's rows

Even if one layer fails, the others still protect the data.

### Input validation

File uploads are validated for:
- **Type**: Only `.csv`/`.xlsx` for spreadsheets, only `application/pdf` for statements
- **Size**: 10 MB limit for spreadsheets, 20 MB for PDFs
- **Content**: Parsed and validated before saving anything to the database

### SQL injection

SQL injection is an attack where a malicious user puts SQL code in an input field. This app uses Supabase's query builder (which uses parameterised queries), so this attack is impossible:

```typescript
// Supabase automatically escapes the user input
supabase.from("expenses").select("*").eq("user_id", userProvidedId);
// The actual SQL is: SELECT * FROM expenses WHERE user_id = $1
// The user input never becomes part of the SQL command itself
```

### XSS (Cross-Site Scripting)

XSS is where a malicious user stores JavaScript code that gets executed in other users' browsers. React prevents this automatically by escaping all output in JSX. This app never uses `dangerouslySetInnerHTML`.

---

## 14. File Structure Explained

```
Expense Tracker Updated/
│
├── app/                       ← Next.js App Router pages and API routes
│   ├── api/                   ← Server-side API endpoints
│   │   ├── budget/route.ts
│   │   ├── categories/route.ts
│   │   ├── expenses/route.ts
│   │   ├── import/route.ts
│   │   ├── scan-receipt/route.ts
│   │   └── split/...
│   ├── expenses/page.tsx      ← Ledger page (web)
│   ├── import/page.tsx        ← Import page (web)
│   ├── split/page.tsx         ← Split groups page (web)
│   ├── layout.tsx             ← Shared HTML shell (fonts, metadata)
│   └── globals.css            ← Global CSS and component classes
│
├── components/                ← Reusable React components (web)
│   ├── expense-form.tsx       ← Add/edit expense form
│   ├── expense-list.tsx       ← List of expenses with edit/delete
│   ├── import-preview.tsx     ← Preview before confirming import
│   └── ...
│
├── lib/                       ← Shared utilities (web server-side)
│   ├── queries.ts             ← All database read/write functions
│   ├── split-queries.ts       ← Split feature database functions
│   ├── types.ts               ← TypeScript type definitions
│   ├── validators.ts          ← Zod schemas for input validation
│   ├── api-utils.ts           ← Shared helpers (auth check, ID parsing)
│   ├── currency.ts            ← Currency formatting utilities
│   ├── utils.ts               ← Date helpers, class merging
│   ├── parse-sheet.ts         ← CSV/XLSX parsing logic
│   └── supabase/
│       ├── client.ts          ← Browser-side Supabase client
│       ├── server.ts          ← Server-side Supabase client (cookies)
│       └── mobile.ts          ← Mobile Bearer-token Supabase client
│
├── mobile/                    ← Expo React Native app
│   ├── app/
│   │   ├── login.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx    ← Tab bar configuration
│   │   │   ├── overview.tsx
│   │   │   ├── ledger.tsx
│   │   │   ├── budget.tsx
│   │   │   ├── split.tsx
│   │   │   └── import.tsx
│   │   ├── bank-statement-review.tsx
│   │   ├── scan-review.tsx
│   │   └── split/[id].tsx
│   ├── lib/
│   │   ├── queries.ts         ← Mobile database functions (direct Supabase)
│   │   ├── types.ts           ← Mobile type definitions
│   │   ├── supabase.ts        ← Supabase client (SecureStore session)
│   │   ├── currency.ts        ← Currency formatting
│   │   ├── scan-store.ts      ← Module-level store for scan results
│   │   └── bank-statement-store.ts ← Module-level store for PDF results
│   ├── app.json               ← Expo app configuration
│   └── package.json           ← Mobile dependencies
│
├── supabase/
│   └── schema.sql             ← Complete database schema (run in Supabase)
│
├── docs/
│   └── GUIDE.md               ← This file
│
├── middleware.ts               ← Auth guard for web pages
├── tailwind.config.ts          ← Design tokens
├── next.config.ts              ← Next.js configuration
├── CLAUDE.md                   ← Developer reference (AI assistant guide)
└── package.json                ← Web dependencies
```

---

## 15. How to Run This App Yourself

### Prerequisites

You need these installed on your computer:
- **Node.js** (version 18 or later) — the JavaScript runtime
- **npm** — comes with Node.js, manages packages
- **Git** — version control

### Step 1: Get a Supabase account

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Create a new project (choose any name and region)
3. Once created, go to **Settings → API** and copy:
   - Project URL (looks like `https://xxxxx.supabase.co`)
   - Anon key (a long JWT string)

### Step 2: Set up the database

1. In your Supabase dashboard, go to **SQL Editor**
2. Open the file `supabase/schema.sql` from this project
3. Paste the entire contents and click **Run**
4. This creates all the tables, indexes, and security policies

### Step 3: Enable Google login

1. In Supabase dashboard: **Authentication → Providers → Google**
2. Enable Google OAuth
3. You'll need a Google Cloud project with OAuth credentials (free at console.cloud.google.com)
4. Copy the Client ID and Secret into Supabase

### Step 4: Get a Gemini API key (optional, for AI features)

1. Go to [aistudio.google.com](https://aistudio.google.com) and sign in with Google
2. Click **Get API Key** → **Create API key**
3. Copy the key

### Step 5: Configure environment variables

Create a file called `.env.local` in the root of the project:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
GEMINI_API_KEY=your-gemini-key
```

### Step 6: Install dependencies and run

```bash
# Install packages
npm install

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. You should see the login page.

### Step 7: Run the mobile app (optional)

```bash
# Go into the mobile folder
cd mobile

# Install mobile packages
npm install

# Create the mobile environment file
echo "EXPO_PUBLIC_API_URL=http://localhost:3000" > .env

# Start Expo
npx expo start
```

Scan the QR code with the **Expo Go** app on your phone.

---

## 16. Glossary

| Term | Simple definition |
|------|-------------------|
| **API** | A set of endpoints that let software talk to each other |
| **APK** | Android Package Kit — the installer file for Android apps |
| **Authentication** | Proving who you are (logging in) |
| **Authorization** | Checking if you're allowed to do something |
| **Base64** | A way to represent binary data (like images) as plain text |
| **Bearer token** | A secret string included in request headers to prove identity |
| **Cookie** | A small piece of data stored in your browser |
| **CORS** | Rules about which websites can call your API |
| **CSS** | Language for styling web pages |
| **Database** | Software that stores and retrieves data permanently |
| **Environment variable** | A secret value stored outside your code |
| **Expo** | Toolkit for building React Native mobile apps |
| **Foreign key** | A column that references a row in another table |
| **Framework** | A set of tools and conventions for building a type of app |
| **HTTP** | The protocol used to send data between browsers and servers |
| **Index (database)** | A data structure that speeds up database lookups |
| **JWT** | JSON Web Token — a signed string that proves a claim |
| **JSON** | A text format for structured data: `{"name": "Alice", "age": 30}` |
| **LLM** | Large Language Model — an AI trained on text |
| **Middleware** | Code that runs between every request and every response |
| **Migration** | A database schema change applied safely to production |
| **Next.js** | A React framework for building full-stack web apps |
| **npm** | Node Package Manager — installs JavaScript libraries |
| **OAuth** | A standard for third-party login (Google, GitHub, etc.) |
| **ORM** | Object-Relational Mapper — maps database rows to code objects |
| **PostgreSQL** | A powerful open-source relational database |
| **Primary key** | A unique identifier for every row in a table |
| **Prompt** | The instruction you give to an AI model |
| **Rate limiting** | Restricting how many times something can be called |
| **React** | A JavaScript library for building user interfaces |
| **React Native** | React for building native mobile apps |
| **RLS** | Row Level Security — database-level per-row access control |
| **Route** | A URL path and the code that handles requests to it |
| **Schema** | The structure definition of a database (what tables/columns exist) |
| **SecureStore** | Expo's encrypted local storage for mobile apps |
| **Session** | A period where you're logged in, identified by a token |
| **SQL** | Structured Query Language — the language for talking to databases |
| **Supabase** | A hosted PostgreSQL service with auth, realtime, and storage |
| **TypeScript** | JavaScript with type annotations |
| **UUID** | A universally unique identifier — e.g. `3f2504e0-4f89-11d3-9a0c-0305e82c3301` |
| **XSS** | Cross-Site Scripting — an attack where malicious JS runs in users' browsers |
| **Zod** | A TypeScript validation library for runtime data checking |
