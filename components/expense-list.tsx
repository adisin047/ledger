"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Trash2, ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Category, Expense, OwedEntry, DebtEntry } from "@/lib/types";
import { formatAmount } from "@/lib/currency";
import { formatDateLabel } from "@/lib/utils";
import { Icon } from "@/components/icon";
import { ExpenseForm } from "./expense-form";

type Props = {
  expenses: Expense[];
  categories: Category[];
  groupBy: "date" | "category";
  onChanged: () => void;
  owedEntries?: OwedEntry[];
  debtEntries?: DebtEntry[];
  hasFilters?: boolean;
  onOwedSettled?: (splitExpenseId: number, personId: number) => void;
};

type ExpenseRow = { kind: "expense"; data: Expense };
type OwedRow = { kind: "owed"; data: OwedEntry };
type DebtRow = { kind: "debt"; data: DebtEntry };
type Row = ExpenseRow | OwedRow | DebtRow;

export function ExpenseList({ expenses, categories, groupBy, onChanged, owedEntries = [], debtEntries = [], hasFilters = false, onOwedSettled }: Props) {
  const [editing, setEditing] = useState<Expense | null>(null);
  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();

    for (const e of expenses) {
      const key =
        groupBy === "date"
          ? e.expenseDate
          : (e.categoryId != null ? catMap.get(e.categoryId)?.name : "Uncategorized") ??
            "Uncategorized";
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push({ kind: "expense", data: e });
    }

    for (const o of owedEntries) {
      const key = groupBy === "date" ? o.expenseDate : `Owed by ${o.debtorPersonName}`;
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push({ kind: "owed", data: o });
    }

    for (const d of debtEntries) {
      const key = groupBy === "date" ? d.expenseDate : "I Owe";
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push({ kind: "debt", data: d });
    }

    return [...m.entries()].sort(([a], [b]) =>
      groupBy === "date" ? (a < b ? 1 : -1) : a.localeCompare(b)
    );
  }, [expenses, owedEntries, debtEntries, groupBy, catMap]);

  async function handleDelete(id: number) {
    if (!confirm("Delete this expense?")) return;
    await fetch(`/api/expenses/${id}`, { method: "DELETE" });
    onChanged();
  }

  if (expenses.length === 0 && owedEntries.length === 0 && debtEntries.length === 0) {
    return hasFilters ? (
      <div className="lens p-16 text-center space-y-3">
        <div className="sec-label mb-1"><span className="muted">//</span> NO_MATCHES</div>
        <p className="font-display text-lg tracking-widest uppercase font-light text-on-surface">No results</p>
        <p className="text-on-surfaceVariant text-sm max-w-sm mx-auto">
          No entries match your current filters. Try widening the date range, removing a category filter, or clearing the amount range.
        </p>
      </div>
    ) : (
      <div className="lens p-16 text-center space-y-4">
        <div className="sec-label mb-1"><span className="muted">//</span> EMPTY_LEDGER</div>
        <p className="font-display text-lg tracking-widest uppercase font-light text-on-surface">Nothing here yet</p>
        <p className="text-on-surfaceVariant text-sm max-w-sm mx-auto">
          You haven&apos;t logged any expenses yet. Start tracking by adding your first entry.
        </p>
        <div className="pt-2">
          <Link href="/expenses/new" className="btn-primary">
            <Icon as={ArrowDownRight} className="h-4 w-4" />
            Add First Entry
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-10">
        {groups.map(([key, rows]) => {
          const expenseRows = rows.filter((r): r is ExpenseRow => r.kind === "expense");
          const owedRows = rows.filter((r): r is OwedRow => r.kind === "owed");
          const debtRows = rows.filter((r): r is DebtRow => r.kind === "debt");

          const groupTotalByCurrency = expenseRows.reduce<Record<string, number>>((acc, r) => {
            acc[r.data.currency] = (acc[r.data.currency] ?? 0) + r.data.amount;
            return acc;
          }, {});

          return (
            <section key={key}>
              <header className="flex items-end justify-between mb-4 pb-3 border-b border-white/[0.06]">
                <div className="font-display text-sm uppercase tracking-[0.18em] text-on-surface">
                  {groupBy === "date" ? formatDateLabel(key) : key}
                </div>
                {groupBy === "date" && expenseRows.length > 0 && (
                  <div className="flex items-center gap-3">
                    <span className="text-[9px] tracking-[0.2em] uppercase text-on-surfaceDim font-display">
                      Day Total //
                    </span>
                    <div className="flex items-center gap-3">
                      {Object.entries(groupTotalByCurrency).map(([ccy, amt]) => (
                        <span key={ccy} className="amount-mono text-sm text-on-surface font-display tracking-tight">
                          {formatAmount(amt, ccy as Expense["currency"])}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {groupBy === "category" && Object.keys(groupTotalByCurrency).length > 0 && (
                  <div className="flex items-center gap-3 text-xs text-on-surfaceVariant amount-mono">
                    {Object.entries(groupTotalByCurrency).map(([ccy, amt]) => (
                      <span key={ccy}>{formatAmount(amt, ccy as Expense["currency"])}</span>
                    ))}
                  </div>
                )}
              </header>

              <ul className="space-y-3">
                {expenseRows.map(({ data: e }) => {
                  const cat = e.categoryId != null ? catMap.get(e.categoryId) : undefined;
                  const isSplit = e.splitExpenseId != null;
                  const isCredit = e.transactionType === "credit";
                  return (
                    <li
                      key={`e-${e.id}`}
                      className="group lens p-5 flex items-center gap-5 transition-colors hover:bg-surface-containerHigh/40"
                    >
                      <div
                        className="h-11 w-11 rounded-full grid place-items-center bg-surface-container shrink-0"
                        style={{ outline: `1px solid ${isCredit ? "rgba(16,185,129,0.30)" : "rgba(72,72,72,0.25)"}` }}
                      >
                        <Icon as={isCredit ? ArrowUpRight : ArrowDownRight} className="h-4 w-4" style={{ color: isCredit ? "#10b981" : undefined }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-display tracking-[0.08em] uppercase text-sm text-on-surface truncate">
                          {e.description}
                        </div>
                        <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                          ID: TX_{String(e.id).padStart(6, "0")}
                          {isCredit && (
                            <>
                              <span className="mx-2">//</span>
                              <span style={{ color: "#10b981" }}>CREDIT</span>
                            </>
                          )}
                          {isSplit && (
                            <>
                              <span className="mx-2">//</span>
                              <span className="text-primary/70">SPLIT</span>
                            </>
                          )}
                          {cat ? (
                            <>
                              <span className="mx-2">//</span>
                              <span style={{ color: cat.color }}>{cat.name.toUpperCase()}</span>
                            </>
                          ) : (
                            <>
                              <span className="mx-2">//</span>
                              <span>UNCATEGORIZED</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="hidden md:block text-right">
                        <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                          Timestamp
                        </div>
                        <div className="text-sm text-on-surface mt-1">
                          {formatDateLabel(e.expenseDate)}
                        </div>
                      </div>
                      <div className="text-right min-w-[110px]">
                        <div className="font-display text-lg tracking-tight amount-mono" style={{ color: isCredit ? "#10b981" : undefined }} >
                          {isCredit ? "+" : ""}{formatAmount(e.amount, e.currency)}
                        </div>
                        <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                          {e.currency}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          aria-label="Edit"
                          onClick={() => setEditing(e)}
                          className="h-8 w-8 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-on-surface hover:bg-white/[0.04] transition-colors"
                        >
                          <Icon as={Pencil} className="h-3.5 w-3.5" />
                        </button>
                        <button
                          aria-label="Delete"
                          onClick={() => handleDelete(e.id)}
                          className="h-8 w-8 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-danger transition-colors"
                        >
                          <Icon as={Trash2} className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}

                {owedRows.map(({ data: o }) => (
                  <li
                    key={`owed-${o.splitExpenseId}-${o.debtorPersonId}`}
                    className="lens p-5 flex items-center gap-5"
                    style={{ outline: `1px solid ${o.settled ? "rgba(16,185,129,0.18)" : "rgba(245,158,11,0.18)"}` }}
                  >
                    <div
                      className="h-11 w-11 rounded-full grid place-items-center bg-surface-container shrink-0"
                      style={{ outline: `1px solid ${o.settled ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.3)"}` }}
                    >
                      {o.settled ? (
                        <Icon as={ArrowUpRight} className="h-4 w-4" style={{ color: "#10b981" }} />
                      ) : (
                        <Icon as={Minus} className="h-4 w-4" style={{ color: "#f59e0b" }} />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-display tracking-[0.08em] uppercase text-sm text-on-surface truncate">
                        {o.description}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        <span style={{ color: o.settled ? "#10b981" : "#f59e0b" }}>
                          {o.settled ? "RECEIVED" : `PENDING · ${o.debtorPersonName.toUpperCase()} OWES ME`}
                        </span>
                        <span className="mx-2">//</span>
                        <span>{o.groupName.toUpperCase()}</span>
                      </div>
                    </div>
                    <div className="hidden md:block text-right">
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                        Timestamp
                      </div>
                      <div className="text-sm text-on-surface mt-1">
                        {formatDateLabel(o.expenseDate)}
                      </div>
                    </div>
                    <div className="text-right min-w-[110px]">
                      <div className="font-display text-lg tracking-tight amount-mono" style={{ color: o.settled ? "#10b981" : "#f59e0b" }}>
                        +{formatAmount(o.owedAmount, o.currency)}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        {o.currency}
                      </div>
                    </div>
                    {!o.settled && onOwedSettled ? (
                      <button
                        onClick={() => onOwedSettled(o.splitExpenseId, o.debtorPersonId)}
                        className="shrink-0 px-3 py-1.5 rounded-lg text-[9px] font-display tracking-[0.15em] uppercase transition-colors"
                        style={{ background: "rgba(245,158,11,0.12)", color: "#f59e0b", outline: "1px solid rgba(245,158,11,0.25)" }}
                        title="Mark as received"
                      >
                        Mark<br />Received
                      </button>
                    ) : (
                      <div className="w-9" />
                    )}
                  </li>
                ))}

                {debtRows.map(({ data: d }) => (
                  <li
                    key={`debt-${d.splitExpenseId}-${d.payerPersonId}`}
                    className="lens p-5 flex items-center gap-5"
                    style={{ outline: "1px solid rgba(245,158,11,0.18)" }}
                  >
                    <div
                      className="h-11 w-11 rounded-full grid place-items-center bg-surface-container shrink-0"
                      style={{ outline: "1px solid rgba(245,158,11,0.3)" }}
                    >
                      <Icon as={Minus} className="h-4 w-4" style={{ color: "#f59e0b" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-display tracking-[0.08em] uppercase text-sm text-on-surface truncate">
                        {d.description}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        <span style={{ color: "#f59e0b" }}>PENDING · I OWE {d.payerName.toUpperCase()}</span>
                        <span className="mx-2">//</span>
                        <span>{d.groupName.toUpperCase()}</span>
                      </div>
                    </div>
                    <div className="hidden md:block text-right">
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                        Timestamp
                      </div>
                      <div className="text-sm text-on-surface mt-1">
                        {formatDateLabel(d.expenseDate)}
                      </div>
                    </div>
                    <div className="text-right min-w-[110px]">
                      <div className="font-display text-lg tracking-tight amount-mono" style={{ color: "#f59e0b" }}>
                        -{formatAmount(d.debtAmount, d.currency)}
                      </div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
                        {d.currency}
                      </div>
                    </div>
                    <div className="w-9" />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md grid place-items-center p-6"
          onClick={() => setEditing(null)}
        >
          <div
            className="lens-modal p-10 w-full max-w-[620px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-8">
              <div className="sec-label mb-2">
                <span className="muted">TXN_EDIT //</span> UPDATE_ENTRY
              </div>
              <h2 className="font-display text-2xl tracking-widest uppercase font-light">
                Modify Record
              </h2>
            </div>
            <ExpenseForm
              initial={editing}
              onSaved={() => {
                setEditing(null);
                onChanged();
              }}
              onCancel={() => setEditing(null)}
            />
          </div>
        </div>
      )}
    </>
  );
}
