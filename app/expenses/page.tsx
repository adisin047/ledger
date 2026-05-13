"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, TrendingUp } from "lucide-react";
import type { Category, Expense, ExpenseFilters, OwedEntry, DebtEntry } from "@/lib/types";
import { ExpenseFiltersBar } from "@/components/expense-filters";
import { ExpenseList } from "@/components/expense-list";
import { Icon } from "@/components/icon";
import { formatAmount } from "@/lib/currency";

export default function ExpensesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [filters, setFilters] = useState<ExpenseFilters>({});
  const [groupBy, setGroupBy] = useState<"date" | "category">("date");
  const [loading, setLoading] = useState(true);
  const [showOwed, setShowOwed] = useState(false);
  const [owedEntries, setOwedEntries] = useState<OwedEntry[]>([]);
  const [owedLoading, setOwedLoading] = useState(true);
  const [allTimeTotals, setAllTimeTotals] = useState<Record<string, number>>({});
  const [allTimeLoading, setAllTimeLoading] = useState(true);
  const [debtEntries, setDebtEntries] = useState<DebtEntry[]>([]);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories ?? []));
  }, []);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams();
    if (filters.categoryIds?.length) qs.set("categoryIds", filters.categoryIds.join(","));
    if (filters.from) qs.set("from", filters.from);
    if (filters.to) qs.set("to", filters.to);
    if (filters.minAmount != null) qs.set("min", String(filters.minAmount));
    if (filters.maxAmount != null) qs.set("max", String(filters.maxAmount));
    if (filters.currency) qs.set("currency", filters.currency);
    const r = await fetch(`/api/expenses?${qs.toString()}`);
    const d = await r.json();
    setExpenses(d.expenses ?? []);
    setLoading(false);
  }, [filters]);

  useEffect(() => { loadExpenses(); }, [loadExpenses]);

  useEffect(() => {
    Promise.all([
      fetch("/api/split/owed").then((r) => r.json()),
      fetch("/api/split/debts").then((r) => r.json()),
    ]).then(([owedData, debtData]) => {
      setOwedEntries(owedData.entries ?? []);
      setDebtEntries(debtData.entries ?? []);
    }).finally(() => setOwedLoading(false));
  }, []);

  useEffect(() => {
    fetch("/api/expenses")
      .then((r) => r.json())
      .then((d) => {
        const tots: Record<string, number> = {};
        for (const e of (d.expenses ?? []) as Expense[]) {
          tots[e.currency] = (tots[e.currency] ?? 0) + e.amount;
        }
        setAllTimeTotals(tots);
      })
      .finally(() => setAllTimeLoading(false));
  }, []);

  const totals = useMemo(() => {
    return expenses.reduce<Record<string, number>>((acc, e) => {
      acc[e.currency] = (acc[e.currency] ?? 0) + e.amount;
      return acc;
    }, {});
  }, [expenses]);

  // Pending = not yet received (amber, shown on Owed to Me card)
  const pendingOwedTotals = useMemo(() => {
    return owedEntries.filter((o) => !o.settled).reduce<Record<string, number>>((acc, o) => {
      acc[o.currency] = (acc[o.currency] ?? 0) + o.owedAmount;
      return acc;
    }, {});
  }, [owedEntries]);

  // Settled = received (green, counted as inflow)
  const settledOwedTotals = useMemo(() => {
    return owedEntries.filter((o) => o.settled).reduce<Record<string, number>>((acc, o) => {
      acc[o.currency] = (acc[o.currency] ?? 0) + o.owedAmount;
      return acc;
    }, {});
  }, [owedEntries]);

  async function handleOwedSettled(splitExpenseId: number, personId: number) {
    await fetch("/api/split/owed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ splitExpenseId, personId }),
    });
    Promise.all([
      fetch("/api/split/owed").then((r) => r.json()),
      fetch("/api/split/debts").then((r) => r.json()),
    ]).then(([owedData, debtData]) => {
      setOwedEntries(owedData.entries ?? []);
      setDebtEntries(debtData.entries ?? []);
    });
  }

  const topCurrency = Object.entries(totals).sort((a, b) => b[1] - a[1])[0];

  const hasFilters = !!(
    filters.from || filters.to ||
    filters.categoryIds?.length ||
    filters.minAmount != null ||
    filters.maxAmount != null ||
    filters.currency
  );

  return (
    <div className="space-y-14">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-8 pb-12 border-b border-white/[0.06]">
        <div>
          <div className="sec-label mb-5">
            SEC_02 <span className="muted">// LEDGER_ARCHIVE</span>
          </div>
          <h1 className="font-display text-[3.5rem] md:text-[5rem] leading-[0.95] tracking-tighter font-light uppercase">
            Global Vault
            <br />
            <span className="text-on-surfaceVariant">Transactions</span>
          </h1>
        </div>
        <div className="flex items-end gap-6">
          <div className="text-right">
            <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-2">
              Entry Count
            </div>
            <div className="font-display text-2xl tracking-tight text-on-surface amount-mono">
              {String(expenses.length).padStart(4, "0")}
            </div>
            {topCurrency && (
              <div className="text-xs text-primary mt-1 amount-mono">
                {formatAmount(topCurrency[1], topCurrency[0] as Expense["currency"])}
              </div>
            )}
          </div>
          <Link href="/expenses/new" className="btn-pill">
            <Icon as={Plus} className="h-3.5 w-3.5" />
            New Entry
          </Link>
        </div>
      </header>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* All Time Overview — click to reset owed filter */}
        <div
          className="lens scanlines-overlay p-7 flex flex-col gap-7 transition-colors"
          style={showOwed ? { cursor: "pointer" } : undefined}
          onClick={() => { if (showOwed) setShowOwed(false); }}
          title={showOwed ? "Click to show full ledger" : undefined}
        >
          <div className="text-[10px] tracking-[0.2em] uppercase font-display" style={{ color: showOwed ? "#f59e0b" : undefined }}>
            {showOwed ? "← CLICK TO SHOW ALL" : <span className="text-on-surfaceVariant">ALL_TIME <span className="muted">// OVERVIEW</span></span>}
          </div>
          <div className="flex gap-6">
            <div className="flex-1">
              <div className="text-[9px] tracking-[0.2em] uppercase font-display mb-3" style={{ color: "#ef4444" }}>
                ↓ Outflow
              </div>
              {allTimeLoading ? (
                <div className="font-display text-3xl tracking-tighter font-light text-on-surfaceDim">…</div>
              ) : Object.keys(allTimeTotals).length === 0 ? (
                <div className="text-on-surfaceDim text-sm">—</div>
              ) : (
                Object.entries(allTimeTotals).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-3xl tracking-tighter font-light amount-mono text-on-surface leading-tight">
                    {formatAmount(amt, ccy as Expense["currency"])}
                  </div>
                ))
              )}
            </div>
            <div className="w-px" style={{ background: "rgba(255,255,255,0.06)" }} />
            <div className="flex-1">
              <div className="text-[9px] tracking-[0.2em] uppercase font-display mb-3" style={{ color: "#10b981" }}>
                ↑ Inflow
              </div>
              {owedLoading ? (
                <div className="font-display text-3xl tracking-tighter font-light text-on-surfaceDim">…</div>
              ) : Object.keys(settledOwedTotals).length === 0 ? (
                <div className="text-on-surfaceDim text-sm">—</div>
              ) : (
                Object.entries(settledOwedTotals).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-3xl tracking-tighter font-light amount-mono leading-tight" style={{ color: "#10b981" }}>
                    +{formatAmount(amt, ccy as Expense["currency"])}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Owed to Me — click to mix entries into the ledger */}
        <div
          className="lens scanlines-overlay p-7 flex flex-col justify-between cursor-pointer transition-colors"
          style={showOwed ? { outline: "1px solid rgba(245,158,11,0.35)" } : undefined}
          onClick={() => setShowOwed((v) => !v)}
        >
          <div className="flex justify-between items-start">
            <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display">
              Owed_To_Me
            </div>
            <Icon as={TrendingUp} className="h-4 w-4" style={{ color: showOwed ? "#f59e0b" : "#8f657d" }} />
          </div>
          <div className="mt-6">
            {owedLoading ? (
              <div className="font-display text-4xl tracking-tighter font-light text-on-surfaceDim">…</div>
            ) : Object.keys(pendingOwedTotals).length > 0 ? (
              <>
                {Object.entries(pendingOwedTotals).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-4xl tracking-tighter font-light leading-none" style={{ color: "#f59e0b" }}>
                    +{formatAmount(amt, ccy as Expense["currency"])}
                  </div>
                ))}
                <div className="text-[9px] tracking-[0.2em] uppercase font-display mt-4" style={{ color: showOwed ? "#f59e0b" : "#5a5a5a" }}>
                  {showOwed ? "FILTER ACTIVE · CLICK TO SHOW ALL" : "PENDING · CLICK TO FILTER"}
                </div>
              </>
            ) : owedEntries.length > 0 ? (
              <>
                <div className="font-display text-4xl tracking-tighter font-light" style={{ color: "#10b981" }}>—</div>
                <div className="text-[9px] tracking-[0.2em] uppercase font-display mt-4" style={{ color: "#10b981" }}>ALL RECEIVED</div>
              </>
            ) : (
              <>
                <div className="font-display text-4xl tracking-tighter font-light text-on-surfaceDim">—</div>
                <div className="text-[9px] tracking-[0.2em] uppercase font-display text-on-surfaceDim mt-4">NOTHING OWED</div>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-8">
        <ExpenseFiltersBar
          categories={categories}
          value={filters}
          onChange={setFilters}
        />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="text-[10px] font-display tracking-[0.2em] uppercase text-on-surfaceDim">
              Group By //
            </span>
            {(["date", "category"] as const).map((key) => (
              <button
                key={key}
                onClick={() => setGroupBy(key)}
                data-active={groupBy === key}
                className="btn-tertiary capitalize"
              >
                {key}_
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-[10px] font-display tracking-[0.18em] uppercase text-on-surfaceVariant">
            {Object.entries(totals).map(([ccy, amt]) => (
              <span key={ccy} className="amount-mono text-on-surface">
                {formatAmount(amt, ccy as Expense["currency"])}
              </span>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="lens p-16 text-center text-on-surfaceVariant">Loading…</div>
        ) : (
          <ExpenseList
            expenses={showOwed ? [] : expenses}
            categories={categories}
            groupBy={groupBy}
            onChanged={loadExpenses}
            owedEntries={owedEntries}
            debtEntries={showOwed ? [] : debtEntries}
            hasFilters={hasFilters}
            onOwedSettled={handleOwedSettled}
          />
        )}
      </div>
    </div>
  );
}
