import Link from "next/link";
import { ArrowRight, Plus, Wallet, ArrowDownRight } from "lucide-react";
import { listExpenses, listCategories, getBudget } from "@/lib/queries";
import { currentMonth, formatDateLabel, formatMonthLabel, monthRange } from "@/lib/utils";
import { formatAmount } from "@/lib/currency";
import { ProgressBar } from "@/components/progress-bar";
import { Icon } from "@/components/icon";
import type { CurrencyCode, Expense } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const month = currentMonth();
  const { from, to } = monthRange(month);
  const [monthExpenses, recent, categories, budget] = await Promise.all([
    listExpenses({ from, to }),
    listExpenses({ limit: 6 }),
    listCategories(),
    getBudget(month),
  ]);

  const totalsByCurrency = monthExpenses.reduce<Record<string, number>>((acc, e) => {
    acc[e.currency] = (acc[e.currency] ?? 0) + e.amount;
    return acc;
  }, {});

  const catMap = new Map(categories.map((c) => [c.id, c]));

  const catTotalsThisMonth = new Map<number, Record<string, number>>();
  for (const e of monthExpenses) {
    if (e.categoryId == null) continue;
    const m = catTotalsThisMonth.get(e.categoryId) ?? {};
    m[e.currency] = (m[e.currency] ?? 0) + e.amount;
    catTotalsThisMonth.set(e.categoryId, m);
  }

  const topCategories = [...catTotalsThisMonth.entries()]
    .map(([id, tots]) => ({
      cat: catMap.get(id)!,
      total: Object.values(tots).reduce((a, b) => a + b, 0),
      byCcy: tots,
    }))
    .filter((x) => x.cat)
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  // `recent` is already capped at 6 by the query
  const currencyEntries = Object.entries(totalsByCurrency);
  const entryCount = monthExpenses.length;

  return (
    <div className="space-y-16">
      <header className="relative">
        <div className="sec-label mb-6">
          SEC_01 <span className="muted">// OVERVIEW · {formatMonthLabel(month).toUpperCase()}</span>
        </div>
        <h1 className="font-display text-[3.5rem] md:text-[5rem] leading-[0.95] tracking-tighter font-light uppercase">
          Command
          <br />
          <span className="text-on-surfaceVariant">Center</span>
        </h1>
        <p className="text-on-surfaceVariant mt-6 text-sm max-w-lg">
          A calm view of where the month is going. Add entries as they happen.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[8fr_4fr] gap-x-8 gap-y-16">
        <section className="relative lens scanlines-overlay ambient-glow p-10 md:p-16 overflow-hidden">
        <div className="flex items-start justify-between mb-10 relative z-10 gap-6 flex-wrap">
          <div>
            <div className="sec-label mb-3">
              <span className="muted">//</span> SPENT_THIS_CYCLE
            </div>
            <div className="text-[10px] font-display uppercase tracking-[0.2em] text-on-surfaceDim">
              {entryCount} {entryCount === 1 ? "entry" : "entries"} · {formatMonthLabel(month)}
            </div>
          </div>
          <Link href="/expenses/new" className="btn-pill">
            <Icon as={Plus} className="h-3.5 w-3.5" />
            New Entry
          </Link>
        </div>

        <div className="relative z-10 space-y-4">
          {currencyEntries.length === 0 ? (
            <div className="font-display text-[4rem] md:text-[7rem] font-light tracking-tighter leading-none text-on-surfaceDim">
              0<span className="text-on-surfaceDim/60">.00</span>
            </div>
          ) : (
            currencyEntries.map(([c, a]) => {
              const amountStr = formatAmount(a, c as CurrencyCode);
              const match = amountStr.match(/^([^\d\-]*)(\-?[\d,]+)(?:(\.\d+))?(.*)$/);
              const prefix = match?.[1] ?? "";
              const whole = match?.[2] ?? amountStr;
              const frac = match?.[3] ?? "";
              const suffix = match?.[4] ?? "";
              return (
                <div key={c} className="relative pl-6 md:pl-12">
                  {prefix && (
                    <span className="absolute top-1 md:top-2 left-0 font-display text-2xl md:text-4xl text-primary/60 tracking-tight">
                      {prefix.trim()}
                    </span>
                  )}
                  <span className="font-display text-[3.5rem] md:text-[7rem] font-light tracking-tighter leading-none text-on-surface amount-mono">
                    {whole}
                  </span>
                  {frac && (
                    <span className="font-display text-2xl md:text-4xl text-on-surfaceVariant tracking-tight ml-1">
                      {frac}
                    </span>
                  )}
                  {suffix && (
                    <span className="font-display text-sm md:text-lg text-on-surfaceVariant ml-3 tracking-widest">
                      {suffix.trim()}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="mt-12 relative z-10">
          {budget ? (
            (() => {
              const spent = totalsByCurrency[budget.currency] ?? 0;
              return (
                <div className="space-y-3 max-w-2xl">
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="text-on-surfaceVariant flex items-center gap-2 font-display tracking-[0.16em] uppercase text-[10px]">
                      <Icon as={Wallet} className="h-3.5 w-3.5" />
                      Monthly Cap
                    </span>
                    <span className="amount-mono text-on-surfaceVariant text-xs">
                      <span className="text-on-surface">{formatAmount(spent, budget.currency)}</span>
                      <span className="mx-2 text-on-surfaceDim">/</span>
                      {formatAmount(budget.amount, budget.currency)}
                    </span>
                  </div>
                  <ProgressBar value={spent} limit={budget.amount} />
                </div>
              );
            })()
          ) : (
            <Link href="/budget" className="btn-tertiary">
              <Icon as={Wallet} className="h-3.5 w-3.5" />
              Set a monthly budget
              <Icon as={ArrowRight} className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </section>

        <section className="lens p-8 h-fit">
          <div className="sec-label mb-5">
            <span className="muted">//</span> TOP_CATEGORIES
          </div>
          <h3 className="font-display text-lg tracking-widest uppercase mb-6 text-on-surface">
            Allocation
          </h3>
          {topCategories.length === 0 ? (
            <div className="space-y-3 py-2">
              <p className="text-on-surfaceVariant text-sm">Nothing logged this month yet.</p>
              <Link href="/expenses/new" className="btn-tertiary text-xs">
                Add an expense
              </Link>
            </div>
          ) : (
            <ul className="space-y-5">
              {topCategories.map(({ cat, byCcy }) => (
                <li key={cat.id} className="flex items-center gap-4">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ background: cat.color }}
                  />
                  <span className="flex-1 text-sm truncate text-on-surface font-display tracking-wider uppercase text-[11px]">
                    {cat.name}
                  </span>
                  <span className="text-xs amount-mono text-on-surfaceVariant">
                    {Object.entries(byCcy)
                      .map(([c, a]) => formatAmount(a, c as CurrencyCode))
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <header className="flex items-end justify-between mb-8 pb-4 border-b border-white/[0.06]">
            <div>
              <div className="sec-label mb-2">
                <span className="muted">//</span> RECENT_ENTRIES
              </div>
              <h2 className="font-display text-2xl font-light tracking-widest uppercase text-on-surface">
                Latest Logs
              </h2>
            </div>
            <Link href="/expenses" className="btn-tertiary">
              View all <Icon as={ArrowRight} className="h-3 w-3" />
            </Link>
          </header>

          {recent.length === 0 ? (
            <div className="lens p-16 text-center space-y-4">
              <div className="sec-label mb-1"><span className="muted">//</span> EMPTY_LEDGER</div>
              <p className="font-display text-lg tracking-widest uppercase font-light text-on-surface">No entries yet</p>
              <p className="text-on-surfaceVariant text-sm max-w-sm mx-auto">
                Your expense log is empty. Add your first entry to start tracking where your money goes.
              </p>
              <div className="pt-2">
                <Link href="/expenses/new" className="btn-primary">
                  Add First Entry
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-3">
              {recent.map((e: Expense, idx: number) => {
                const cat = e.categoryId != null ? catMap.get(e.categoryId) : undefined;
                return (
                  <li
                    key={e.id}
                    className="lens p-5 flex items-center gap-5 hover:bg-surface-containerHigh/40 transition-colors"
                  >
                    <div
                      className="h-11 w-11 rounded-full grid place-items-center bg-surface-container shrink-0"
                      style={{ outline: "1px solid rgba(72,72,72,0.25)" }}
                    >
                      <Icon as={ArrowDownRight} className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-display tracking-[0.12em] uppercase text-sm text-on-surface truncate">
                        {e.description}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        ID: TX_{String(e.id).padStart(6, "0")}{cat ? ` // ${cat.name.toUpperCase()}` : ""}
                      </div>
                    </div>
                    <div className="text-right hidden md:block">
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                        Timestamp
                      </div>
                      <div className="text-sm text-on-surface mt-1">
                        {formatDateLabel(e.expenseDate)}
                      </div>
                    </div>
                    <div className="text-right min-w-[110px]">
                      <div className="font-display text-primary text-lg tracking-tight amount-mono">
                        {formatAmount(e.amount, e.currency)}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        {e.currency}
                      </div>
                    </div>
                    <span className="sr-only">entry #{idx + 1}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

      </div>
    </div>
  );
}
