"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, X, Layers, Plus, Loader2, ArrowDownRight, ChevronRight } from "lucide-react";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Category, CurrencyCode, Expense, MonthlyBudget } from "@/lib/types";
import { CURRENCIES, DEFAULT_CURRENCY, formatAmount, symbolOf } from "@/lib/currency";
import { currentMonth, formatDateLabel, formatMonthLabel, monthRange } from "@/lib/utils";
import { ProgressBar } from "./progress-bar";
import { Icon } from "@/components/icon";

export function BudgetPanel() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [budget, setBudget] = useState<MonthlyBudget | null>(null);
  const [month] = useState(currentMonth());
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState({ amount: "", currency: DEFAULT_CURRENCY as CurrencyCode });
  const [catEditing, setCatEditing] = useState<number | null>(null);
  const [catInput, setCatInput] = useState({ amount: "", currency: DEFAULT_CURRENCY as CurrencyCode });
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatSaving, setNewCatSaving] = useState(false);
  const [viewingCat, setViewingCat] = useState<Category | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  async function loadAll() {
    const { from, to } = monthRange(month);
    const [cRes, eRes, bRes] = await Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch(`/api/expenses?from=${from}&to=${to}`).then((r) => r.json()),
      fetch(`/api/budget?month=${month}`).then((r) => r.json()),
    ]);
    setCategories(cRes.categories ?? []);
    setExpenses(eRes.expenses ?? []);
    setBudget(bRes.budget ?? null);
  }

  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, []);

  const spentByCategoryByCurrency = useMemo(() => {
    const map = new Map<number | null, Map<CurrencyCode, number>>();
    for (const e of expenses) {
      const key = e.categoryId;
      if (!map.has(key)) map.set(key, new Map());
      const inner = map.get(key)!;
      inner.set(e.currency, (inner.get(e.currency) ?? 0) + e.amount);
    }
    return map;
  }, [expenses]);

  const totalsByCurrency = useMemo(() => {
    const m = new Map<CurrencyCode, number>();
    for (const e of expenses) m.set(e.currency, (m.get(e.currency) ?? 0) + e.amount);
    return m;
  }, [expenses]);

  const limitTotalsByCurrency = useMemo(() => {
    const m = new Map<CurrencyCode, number>();
    for (const cat of categories) {
      if (cat.limitAmount != null && cat.limitCurrency) {
        m.set(cat.limitCurrency, (m.get(cat.limitCurrency) ?? 0) + cat.limitAmount);
      }
    }
    return m;
  }, [categories]);

  const limitedCount = categories.filter(
    (c) => c.limitAmount != null && c.limitCurrency
  ).length;

  async function saveBudget() {
    const amt = parseFloat(budgetInput.amount);
    if (!(amt > 0)) return;
    const res = await fetch("/api/budget", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, amount: amt, currency: budgetInput.currency }),
    });
    if (res.ok) {
      const d = await res.json();
      setBudget(d.budget);
      setEditingBudget(false);
    }
  }

  async function saveCategoryLimit(id: number, amt: number | null, ccy: CurrencyCode | null) {
    const res = await fetch(`/api/categories/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ limitAmount: amt, limitCurrency: ccy }),
    });
    if (res.ok) {
      const d = await res.json();
      setCategories((prev) => prev.map((c) => (c.id === id ? d.category : c)));
      setCatEditing(null);
    }
  }

  async function saveNewCategory() {
    const name = newCatName.trim();
    if (!name) return;
    setNewCatSaving(true);
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const { category } = await res.json();
      setCategories((prev) => [...prev, category]);
      setNewCatName("");
      setAddingCat(false);
    }
    setNewCatSaving(false);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setCategories((prev) => {
      const oldIndex = prev.findIndex((c) => c.id === active.id);
      const newIndex = prev.findIndex((c) => c.id === over.id);
      const reordered = arrayMove(prev, oldIndex, newIndex);
      const positions = reordered.map((cat, i) => ({ id: cat.id, position: i }));
      fetch("/api/categories/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ positions }),
      });
      return reordered;
    });
  }

  const utilizationPct = budget
    ? Math.min(100, Math.round(((totalsByCurrency.get(budget.currency) ?? 0) / budget.amount) * 100))
    : null;
  const available = budget
    ? Math.max(0, budget.amount - (totalsByCurrency.get(budget.currency) ?? 0))
    : null;

  return (
    <div className="space-y-12">
      <section className="lens scanlines-overlay ambient-glow p-10 md:p-12 relative overflow-hidden">
        <div className="flex items-start justify-between gap-6 flex-wrap mb-10 relative z-10">
          <div>
            <div className="sec-label mb-3">
              SEC_03A <span className="muted">// MONTHLY_CAP · {formatMonthLabel(month).toUpperCase()}</span>
            </div>
            {budget ? (
              <div className="font-display text-[2.5rem] md:text-[4.5rem] font-light tracking-tighter leading-none amount-mono text-on-surface">
                {formatAmount(budget.amount, budget.currency)}
              </div>
            ) : (
              <div className="font-display text-[2.5rem] md:text-[4.5rem] font-light tracking-tighter leading-none text-on-surfaceDim">
                — NOT_SET
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-4">
            {budget && utilizationPct != null && (
              <div className="text-right">
                <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-2">
                  Total Utilization
                </div>
                <div className="font-display text-3xl tracking-tight text-on-surface amount-mono">
                  {utilizationPct}%
                </div>
                {available != null && (
                  <div className="text-xs text-primary mt-1 amount-mono">
                    AVAILABLE: {formatAmount(available, budget.currency)}
                  </div>
                )}
              </div>
            )}
            {!editingBudget ? (
              <button
                onClick={() => {
                  setBudgetInput({
                    amount: budget ? String(budget.amount) : "",
                    currency: budget?.currency ?? DEFAULT_CURRENCY,
                  });
                  setEditingBudget(true);
                }}
                className="btn-tertiary"
              >
                <Icon as={Pencil} className="h-3.5 w-3.5" />
                {budget ? "Edit_Cap" : "Set_Cap"}
              </button>
            ) : (
              <div className="flex items-end gap-3">
                <div className="w-32">
                  <div className="label">Amount</div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    autoFocus
                    placeholder="0.00"
                    className="field-sm amount-mono"
                    value={budgetInput.amount}
                    onChange={(e) => setBudgetInput((v) => ({ ...v, amount: e.target.value }))}
                  />
                </div>
                <div className="w-24">
                  <div className="label">Ccy</div>
                  <select
                    className="field-sm"
                    value={budgetInput.currency}
                    onChange={(e) =>
                      setBudgetInput((v) => ({ ...v, currency: e.target.value as CurrencyCode }))
                    }
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>{c.code}</option>
                    ))}
                  </select>
                </div>
                <button onClick={saveBudget} className="btn-primary h-10 px-4">
                  <Icon as={Check} className="h-4 w-4" />
                </button>
                <button onClick={() => setEditingBudget(false)} className="btn-secondary h-10 px-4">
                  <Icon as={X} className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {budget ? (
          (() => {
            const spent = totalsByCurrency.get(budget.currency) ?? 0;
            const other = [...totalsByCurrency.entries()].filter(([c]) => c !== budget.currency);
            return (
              <div className="space-y-4 relative z-10">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-on-surfaceVariant">
                    <span className="amount-mono text-on-surface">{formatAmount(spent, budget.currency)}</span>
                    <span className="mx-2 text-on-surfaceDim">spent of</span>
                    <span className="amount-mono">{formatAmount(budget.amount, budget.currency)}</span>
                  </span>
                </div>
                <ProgressBar value={spent} limit={budget.amount} />
                {other.length > 0 && (
                  <div className="text-xs text-on-surfaceDim pt-2">
                    Also this month:&nbsp;
                    {other.map(([c, a], i) => (
                      <span key={c} className="amount-mono">
                        {i > 0 ? " · " : ""}
                        {formatAmount(a, c)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          <p className="text-on-surfaceVariant text-sm relative z-10">
            Set a monthly cap in any currency. It&apos;s tracked independently of your
            category limits.
          </p>
        )}
      </section>

      <section>
        <header className="flex items-end justify-between mb-6 pb-4 border-b border-white/[0.06]">
          <div>
            <div className="sec-label mb-2">
              SEC_03B <span className="muted">// SECTOR_LIMITS</span>
            </div>
            <h2 className="font-display text-2xl tracking-widest uppercase font-light">
              Allocations
            </h2>
          </div>
          {!addingCat && (
            <button onClick={() => setAddingCat(true)} className="btn-primary">
              <Icon as={Plus} className="h-4 w-4" />
              New Category
            </button>
          )}
        </header>

        {addingCat && (
          <div className="lens p-5 mb-6 flex items-end gap-3 flex-wrap">
            <div className="flex-1 min-w-[160px]">
              <div className="label mb-1">Category name</div>
              <input
                type="text"
                autoFocus
                placeholder="e.g. Groceries"
                className="field"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") { e.preventDefault(); saveNewCategory(); }
                  if (e.key === "Escape") { setAddingCat(false); setNewCatName(""); }
                }}
              />
            </div>
            <button
              onClick={saveNewCategory}
              disabled={!newCatName.trim() || newCatSaving}
              className="btn-primary h-10 px-5 disabled:opacity-50"
            >
              {newCatSaving
                ? <Icon as={Loader2} className="h-4 w-4 animate-spin" />
                : <Icon as={Check} className="h-4 w-4" />}
              Save
            </button>
            <button
              onClick={() => { setAddingCat(false); setNewCatName(""); }}
              className="btn-secondary h-10 px-4"
            >
              <Icon as={X} className="h-4 w-4" />
            </button>
          </div>
        )}

        {limitTotalsByCurrency.size > 0 && (
          <div className="flex flex-wrap items-center gap-3 mb-8">
            <span className="sec-label text-[9px]">// TOTAL_ALLOCATED</span>
            {[...limitTotalsByCurrency.entries()].map(([ccy, total]) => (
              <div
                key={ccy}
                className="flex items-baseline gap-2 px-4 py-2 rounded-lg"
                style={{ background: "rgba(255,0,115,0.06)", outline: "1px solid rgba(255,0,115,0.15)" }}
              >
                <span className="font-display text-lg tracking-tight amount-mono text-on-surface">
                  {formatAmount(total, ccy)}
                </span>
                <span className="text-[9px] font-display tracking-[0.18em] uppercase text-on-surfaceDim">
                  {limitedCount} {limitedCount === 1 ? "limit" : "limits"}
                </span>
              </div>
            ))}
          </div>
        )}

        {categories.length === 0 && !addingCat && (
          <div className="lens p-16 text-center space-y-4">
            <div className="sec-label mb-1"><span className="muted">//</span> NO_CATEGORIES</div>
            <p className="font-display text-lg tracking-widest uppercase font-light text-on-surface">No categories yet</p>
            <p className="text-on-surfaceVariant text-sm max-w-sm mx-auto">
              Categories let you group expenses and set spending limits. Create your first one to get started.
            </p>
            <div className="pt-2">
              <button onClick={() => setAddingCat(true)} className="btn-primary">
                <Icon as={Plus} className="h-4 w-4" />
                New Category
              </button>
            </div>
          </div>
        )}

        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={categories.map((c) => c.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {categories.map((cat) => {
                const byCcy = spentByCategoryByCurrency.get(cat.id) ?? new Map();
                return (
                  <SortableCategoryCard
                    key={cat.id}
                    cat={cat}
                    byCcy={byCcy}
                    editing={catEditing === cat.id}
                    catInput={catInput}
                    setCatInput={setCatInput}
                    onStartEdit={() => {
                      setCatInput({
                        amount: cat.limitAmount != null ? String(cat.limitAmount) : "",
                        currency: cat.limitCurrency ?? DEFAULT_CURRENCY,
                      });
                      setCatEditing(cat.id);
                    }}
                    onSave={saveCategoryLimit}
                    onCancel={() => setCatEditing(null)}
                    onView={() => setViewingCat(cat)}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      </section>

      {viewingCat && (
        <CategoryExpenseModal
          cat={viewingCat}
          month={month}
          onClose={() => setViewingCat(null)}
        />
      )}
    </div>
  );
}

// ── Category Expense Modal ───────────────────────────────────────────────────

function CategoryExpenseModal({
  cat,
  month,
  onClose,
}: {
  cat: Category;
  month: string;
  onClose: () => void;
}) {
  const [allTime, setAllTime] = useState(false);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({ categoryIds: String(cat.id) });
    if (!allTime) {
      const { from, to } = monthRange(month);
      qs.set("from", from);
      qs.set("to", to);
    }
    fetch(`/api/expenses?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => { setExpenses(d.expenses ?? []); setLoading(false); });
  }, [cat.id, month, allTime]);

  const totalByCurrency = useMemo(() =>
    expenses.reduce<Record<string, number>>((acc, e) => {
      acc[e.currency] = (acc[e.currency] ?? 0) + e.amount;
      return acc;
    }, {}),
    [expenses]
  );

  const spentInLimitCcy = cat.limitAmount && cat.limitCurrency
    ? (totalByCurrency[cat.limitCurrency] ?? 0)
    : null;

  const txCount = expenses.length;

  const singleCcy = Object.keys(totalByCurrency).length === 1
    ? Object.keys(totalByCurrency)[0] as CurrencyCode
    : null;

  const avgAmount = singleCcy && txCount > 0
    ? (totalByCurrency[singleCcy] ?? 0) / txCount
    : null;

  const maxExpense = singleCcy && txCount > 0
    ? expenses.reduce((m, e) => e.amount > m.amount ? e : m, expenses[0])
    : null;

  const grouped = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const e of expenses) {
      if (!map.has(e.expenseDate)) map.set(e.expenseDate, []);
      map.get(e.expenseDate)!.push(e);
    }
    return [...map.entries()].sort(([a], [b]) => b.localeCompare(a));
  }, [expenses]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center overflow-hidden"
      onClick={onClose}
    >
      <div
        className="lens-modal w-full max-w-[1100px] mx-4 flex flex-col overflow-hidden"
        style={{ maxHeight: "calc(100vh - 3rem)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header bar */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-white/[0.06]">
          <div>
            <div className="sec-label mb-1">
              <span className="muted">CAT_DETAIL //</span>{" "}
              <span style={{ color: cat.color }}>{cat.name.toUpperCase()}</span>
            </div>
            <h2 className="font-display text-2xl tracking-widest uppercase font-light flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: cat.color }} />
              {cat.name}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => setAllTime(false)} data-active={!allTime} className="btn-tertiary text-xs">
              This Month
            </button>
            <button onClick={() => setAllTime(true)} data-active={allTime} className="btn-tertiary text-xs">
              All Time
            </button>
            <button onClick={onClose} className="btn-secondary h-9 w-9 p-0 shrink-0">
              <Icon as={X} className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Two-column body */}
        <div className="grid grid-cols-[260px_1fr] flex-1 min-h-0 overflow-hidden">
          {/* Left: Summary panel */}
          <div className="border-r border-white/[0.06] p-8 space-y-7 overflow-y-auto">
            {/* Spent hero */}
            <div>
              <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-3">
                {allTime ? "All Time Spent" : "This Month"}
              </div>
              {Object.keys(totalByCurrency).length === 0 ? (
                <div className="text-on-surfaceDim text-sm">No spending yet</div>
              ) : (
                Object.entries(totalByCurrency).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-3xl tracking-tighter amount-mono text-on-surface leading-none mb-1">
                    {formatAmount(amt, ccy as CurrencyCode)}
                  </div>
                ))
              )}
            </div>

            {/* Limit progress */}
            {cat.limitAmount && cat.limitCurrency && spentInLimitCcy !== null && !allTime && (
              <div className="space-y-3 pt-1">
                <ProgressBar value={spentInLimitCcy} limit={cat.limitAmount} />
                <div className="flex justify-between items-baseline gap-2">
                  <span className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceVariant font-display">
                    {Math.round((spentInLimitCcy / cat.limitAmount) * 100)}% used
                  </span>
                  <span
                    className="text-xs amount-mono font-display"
                    style={{ color: spentInLimitCcy <= cat.limitAmount ? "#10b981" : "#ef4444" }}
                  >
                    {formatAmount(Math.abs(cat.limitAmount - spentInLimitCcy), cat.limitCurrency)}{" "}
                    {spentInLimitCcy <= cat.limitAmount ? "left" : "over"}
                  </span>
                </div>
                <div className="text-[10px] text-on-surfaceDim font-display tracking-widest amount-mono">
                  CAP: {formatAmount(cat.limitAmount, cat.limitCurrency)}
                </div>
              </div>
            )}

            {/* Stats */}
            {txCount > 0 && (
              <div className="space-y-4 pt-4 border-t border-white/[0.06]">
                <CatStatRow label="Transactions" value={String(txCount)} />
                {avgAmount !== null && singleCcy && (
                  <CatStatRow label="Avg / tx" value={formatAmount(avgAmount, singleCcy)} mono />
                )}
                {maxExpense && singleCcy && (
                  <CatStatRow label="Largest" value={formatAmount(maxExpense.amount, singleCcy)} mono />
                )}
                {maxExpense && singleCcy && (
                  <div>
                    <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceVariant font-display mb-1">Biggest tx</div>
                    <div className="text-xs text-on-surface font-display tracking-wider truncate" title={maxExpense.description}>
                      {maxExpense.description}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Expense list */}
          <div className="p-8 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-20 text-on-surfaceVariant">
                <Icon as={Loader2} className="h-5 w-5 animate-spin mr-3" />
                Loading…
              </div>
            ) : expenses.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                <Icon as={Layers} className="h-8 w-8 opacity-20 text-on-surfaceVariant" />
                <div>
                  <p className="font-display text-base tracking-widest uppercase font-light text-on-surface mb-2">
                    No entries {allTime ? "ever" : "this month"}
                  </p>
                  <p className="text-on-surfaceVariant text-sm max-w-[260px]">
                    {allTime
                      ? `You haven't logged any expenses under "${cat.name}" yet. Add one from the Ledger.`
                      : `No "${cat.name}" expenses this month. Head to the Ledger to log one.`}
                  </p>
                </div>
                <a href="/expenses/new" className="btn-primary mt-2">
                  <Icon as={Plus} className="h-4 w-4" />
                  Add Expense
                </a>
              </div>
            ) : (
              <div className="space-y-8">
                {grouped.map(([date, items]) => {
                  const dayTotal: Record<string, number> = {};
                  for (const e of items) dayTotal[e.currency] = (dayTotal[e.currency] ?? 0) + e.amount;
                  return (
                    <div key={date}>
                      {/* Date group header */}
                      <div className="flex items-center gap-4 mb-3">
                        <div className="text-[10px] tracking-[0.2em] uppercase font-display text-on-surfaceVariant whitespace-nowrap">
                          {formatDateLabel(date)}
                        </div>
                        <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.06)" }} />
                        <div className="text-[10px] font-display tracking-[0.12em] amount-mono text-on-surfaceDim whitespace-nowrap">
                          {Object.entries(dayTotal).map(([c, a], i) => (
                            <span key={c}>{i > 0 ? " · " : ""}{formatAmount(a, c as CurrencyCode)}</span>
                          ))}
                        </div>
                      </div>
                      {/* Expense rows */}
                      <div className="space-y-1">
                        {items.map((e) => (
                          <div
                            key={e.id}
                            className="flex items-center gap-4 px-4 py-3 rounded-lg"
                            style={{ background: "rgba(255,255,255,0.025)" }}
                          >
                            <div className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: cat.color }} />
                            <div className="flex-1 min-w-0">
                              <div className="font-display tracking-[0.06em] uppercase text-sm text-on-surface truncate">
                                {e.description}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="font-display text-sm amount-mono" style={{ color: cat.color }}>
                                {formatAmount(e.amount, e.currency)}
                              </div>
                              {!singleCcy && (
                                <div className="text-[9px] text-on-surfaceDim font-display">{e.currency}</div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CatStatRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between items-baseline gap-2">
      <span className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceVariant font-display">{label}</span>
      <span className={`text-sm font-display text-on-surface ${mono ? "amount-mono" : ""}`}>{value}</span>
    </div>
  );
}

// ── SortableCategoryCard ─────────────────────────────────────────────────────

function SortableCategoryCard({
  cat,
  byCcy,
  editing,
  catInput,
  setCatInput,
  onStartEdit,
  onSave,
  onCancel,
  onView,
}: {
  cat: Category;
  byCcy: Map<CurrencyCode, number>;
  editing: boolean;
  catInput: { amount: string; currency: CurrencyCode };
  setCatInput: React.Dispatch<React.SetStateAction<{ amount: string; currency: CurrencyCode }>>;
  onStartEdit: () => void;
  onSave: (id: number, amt: number | null, ccy: CurrencyCode | null) => void;
  onCancel: () => void;
  onView: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: cat.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : undefined,
  };

  const hasLimit = cat.limitAmount != null && cat.limitCurrency;
  const spentInLimitCcy = hasLimit ? (byCcy.get(cat.limitCurrency!) ?? 0) : 0;
  const pct = hasLimit
    ? Math.min(100, Math.round((spentInLimitCcy / cat.limitAmount!) * 100))
    : null;
  const otherCcy = [...byCcy.entries()].filter(
    ([c]) => !hasLimit || c !== cat.limitCurrency
  );

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={!editing ? onView : undefined}
      className="lens scanlines-overlay p-7 flex flex-col justify-between min-h-[260px] relative overflow-hidden cursor-pointer active:cursor-grabbing touch-none group/card"
    >
      <div className="relative z-10 flex justify-between items-start mb-8">
        <div className="flex-1 min-w-0">
          <h3 className="font-display text-xl tracking-[0.08em] uppercase text-on-surface flex items-center gap-2">
            <span className="h-2 w-2 rounded-full shrink-0" style={{ background: cat.color }} />
            {cat.name}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          <Icon
            as={ChevronRight}
            className="h-4 w-4 opacity-0 group-hover/card:opacity-60 transition-opacity"
            style={{ color: cat.color }}
          />
          <Icon
            as={Layers}
            className="h-5 w-5 opacity-40 shrink-0"
            style={{ color: hasLimit ? "#ff007d" : "#8f657d" }}
          />
        </div>
      </div>

      <div className="relative z-10 space-y-3">
        {hasLimit ? (
          <>
            {!editing ? (
              <>
                <div className="flex items-end justify-between gap-3">
                  <div className="font-display text-2xl tracking-tighter amount-mono text-on-surface">
                    {formatAmount(spentInLimitCcy, cat.limitCurrency!)}
                    <span className="text-sm text-on-surfaceVariant ml-1">
                      / {formatAmount(cat.limitAmount!, cat.limitCurrency!)}
                    </span>
                  </div>
                  <div
                    className="font-display text-sm amount-mono"
                    style={{ color: pct! >= 100 ? "#ef4444" : pct! >= 85 ? "#f59e0b" : "#ff007d" }}
                  >
                    {pct}%
                  </div>
                </div>
                <ProgressBar value={spentInLimitCcy} limit={cat.limitAmount!} />
                <div className="flex items-center justify-between pt-1">
                  <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                    LIMIT // {cat.limitCurrency} · {symbolOf(cat.limitCurrency!)}
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); onStartEdit(); }}
                    className="btn-tertiary text-xs"
                  >
                    <Icon as={Pencil} className="h-3 w-3" />
                    Edit
                  </button>
                </div>
                {otherCcy.length > 0 && (
                  <div className="text-xs text-on-surfaceDim pt-1 amount-mono">
                    Other:&nbsp;
                    {otherCcy.map(([c, a], i) => (
                      <span key={c}>{i > 0 ? " · " : ""}{formatAmount(a, c)}</span>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div onClick={(e) => e.stopPropagation()}>
                <EditLimit
                  cat={cat}
                  catInput={catInput}
                  setCatInput={setCatInput}
                  onSave={onSave}
                  onCancel={onCancel}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {!editing ? (
              <>
                <div className="text-on-surfaceDim text-sm amount-mono">
                  {byCcy.size === 0
                    ? "No expenses this month"
                    : [...byCcy.entries()].map(([c, a]) => formatAmount(a, c)).join(" · ")}
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); onStartEdit(); }}
                  className="btn-tertiary text-xs"
                >
                  <Icon as={Pencil} className="h-3 w-3" />
                  Set_Limit
                </button>
              </>
            ) : (
              <div onClick={(e) => e.stopPropagation()}>
                <EditLimit
                  cat={cat}
                  catInput={catInput}
                  setCatInput={setCatInput}
                  onSave={onSave}
                  onCancel={onCancel}
                />
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}

function EditLimit({
  cat,
  catInput,
  setCatInput,
  onSave,
  onCancel,
}: {
  cat: Category;
  catInput: { amount: string; currency: CurrencyCode };
  setCatInput: React.Dispatch<React.SetStateAction<{ amount: string; currency: CurrencyCode }>>;
  onSave: (id: number, amt: number | null, ccy: CurrencyCode | null) => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <div className="label">Amount</div>
        <input
          type="number"
          min="0"
          step="0.01"
          autoFocus
          placeholder="No limit"
          className="field-sm amount-mono"
          value={catInput.amount}
          onChange={(e) => setCatInput((v) => ({ ...v, amount: e.target.value }))}
        />
      </div>
      <div className="w-20">
        <div className="label">Ccy</div>
        <select
          className="field-sm"
          value={catInput.currency}
          onChange={(e) => setCatInput((v) => ({ ...v, currency: e.target.value as CurrencyCode }))}
        >
          {CURRENCIES.map((c) => (
            <option key={c.code} value={c.code}>{c.code}</option>
          ))}
        </select>
      </div>
      <button
        onClick={() => {
          const amt = catInput.amount.trim() ? parseFloat(catInput.amount) : null;
          onSave(cat.id, amt, amt != null ? catInput.currency : null);
        }}
        className="btn-primary h-9 w-9 p-0"
      >
        <Icon as={Check} className="h-3.5 w-3.5" />
      </button>
      <button onClick={onCancel} className="btn-secondary h-9 w-9 p-0">
        <Icon as={X} className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
