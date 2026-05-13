"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Plus, ArrowLeft, Trash2, Pencil, Users, Check, X, Loader2, ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { SplitGroup, SplitExpense, SplitPerson, CurrencyCode } from "@/lib/types";
import { CURRENCIES, DEFAULT_CURRENCY, formatAmount } from "@/lib/currency";
import { todayIso, formatDateLabel } from "@/lib/utils";
import { Icon } from "@/components/icon";

export default function SplitGroupPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [group, setGroup] = useState<SplitGroup | null>(null);
  const [expenses, setExpenses] = useState<SplitExpense[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [addingExpense, setAddingExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<SplitExpense | null>(null);
  const [editingGroup, setEditingGroup] = useState(false);
  const [people, setPeople] = useState<SplitPerson[]>([]);

  async function load() {
    setLoadError(null);
    try {
      const [gRes, eRes, pRes] = await Promise.all([
        fetch(`/api/split/groups/${id}`).then((r) => r.json()),
        fetch(`/api/split/expenses?groupId=${id}`).then((r) => r.json()),
        fetch("/api/split/people").then((r) => r.json()),
      ]);
      if (gRes.error && !gRes.group) throw new Error(gRes.error);
      setGroup(gRes.group ?? null);
      setExpenses(eRes.expenses ?? []);
      setPeople(pRes.people ?? []);
    } catch {
      setLoadError("Failed to load group data. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [id]);

  async function handleDeleteExpense(expId: number) {
    if (!confirm("Delete this split expense?")) return;
    await fetch(`/api/split/expenses/${expId}`, { method: "DELETE" });
    setExpenses((prev) => prev.filter((e) => e.id !== expId));
  }

  // Balance summary: for each member, total paid minus total share
  const balances = useMemo(() => {
    if (!group) return [];
    const map = new Map<number, { name: string; isSelf: boolean; byCcy: Map<CurrencyCode, number> }>();
    for (const m of group.members) {
      map.set(m.id, { name: m.name, isSelf: m.isSelf, byCcy: new Map() });
    }
    for (const exp of expenses) {
      const ccy = exp.currency;
      for (const p of exp.payers) {
        const entry = map.get(p.personId);
        if (entry) entry.byCcy.set(ccy, (entry.byCcy.get(ccy) ?? 0) + p.amountPaid);
      }
      for (const s of exp.shares) {
        const entry = map.get(s.personId);
        if (entry) entry.byCcy.set(ccy, (entry.byCcy.get(ccy) ?? 0) - s.shareAmount);
      }
    }
    return [...map.entries()]
      .map(([id, { name, isSelf, byCcy }]) => ({ id, name, isSelf, byCcy }))
      .sort((a, b) => (b.isSelf ? 1 : 0) - (a.isSelf ? 1 : 0));
  }, [group, expenses]);

  if (loading) {
    return (
      <div className="lens p-16 text-center text-on-surfaceVariant">Loading…</div>
    );
  }

  if (loadError) {
    return (
      <div className="lens p-16 text-center space-y-3">
        <div className="sec-label mb-1"><span className="muted">//</span> ERROR</div>
        <p className="text-danger text-sm">{loadError}</p>
        <button onClick={load} className="btn-secondary mt-2">Retry</button>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="lens p-16 text-center space-y-3">
        <div className="sec-label mb-1"><span className="muted">//</span> NOT_FOUND</div>
        <p className="text-on-surfaceVariant text-sm">This group doesn't exist or was deleted.</p>
        <a href="/split" className="btn-secondary mt-2">Back to Groups</a>
      </div>
    );
  }

  return (
    <div className="space-y-14">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-8 pb-12 border-b border-white/[0.06]">
        <div>
          <button
            onClick={() => router.push("/split")}
            className="flex items-center gap-2 text-on-surfaceDim hover:text-on-surface text-xs font-display tracking-[0.18em] uppercase mb-5 transition-colors"
          >
            <Icon as={ArrowLeft} className="h-3.5 w-3.5" />
            All Groups
          </button>
          <div className="sec-label mb-3">
            SEC_05 <span className="muted">// SPLIT_GROUP</span>
          </div>
          <h1 className="font-display text-[3rem] md:text-[4rem] leading-[0.95] tracking-tighter font-light uppercase">
            {group.name}
          </h1>
          <div className="flex flex-wrap gap-2 mt-4">
            {group.members.map((m) => (
              <span key={m.id} className="chip text-xs" data-active={m.isSelf}>
                {m.name}{m.isSelf ? " (you)" : ""}
              </span>
            ))}
            <button
              onClick={() => setEditingGroup(true)}
              className="chip text-xs"
            >
              <Icon as={Pencil} className="h-3 w-3" />
              Edit
            </button>
          </div>
        </div>
        <button onClick={() => setAddingExpense(true)} className="btn-pill self-start md:self-auto">
          <Icon as={Plus} className="h-3.5 w-3.5" />
          New Expense
        </button>
      </header>

      {/* Balance Summary */}
      {expenses.length > 0 && (
        <section>
          <div className="sec-label mb-5"><span className="muted">// BALANCE_SUMMARY</span></div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {balances.map(({ id: pid, name, isSelf, byCcy }) => {
              const nets = [...byCcy.entries()].filter(([, v]) => Math.abs(v) > 0.005);
              return (
                <div
                  key={pid}
                  className="lens p-5"
                  style={isSelf ? { outline: "1px solid rgba(255,0,125,0.25)" } : undefined}
                >
                  <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mb-2">
                    {isSelf ? "You" : name}
                  </div>
                  {nets.length === 0 ? (
                    <div className="text-on-surfaceDim text-sm">Settled</div>
                  ) : (
                    nets.map(([ccy, net]) => (
                      <div
                        key={ccy}
                        className="font-display text-lg tracking-tight amount-mono"
                        style={{ color: net > 0 ? "#10b981" : "#ef4444" }}
                      >
                        {net > 0 ? "+" : ""}{formatAmount(Math.abs(net), ccy)}
                      </div>
                    ))
                  )}
                  {nets.length > 0 && (
                    <div className="text-[9px] tracking-[0.18em] text-on-surfaceDim font-display mt-1">
                      {nets.every(([, v]) => v > 0) ? "OWED BY OTHERS" : "OWES"}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Expense list */}
      <section>
        <div className="sec-label mb-5"><span className="muted">// GROUP_EXPENSES</span></div>
        {addingExpense && (
          <div className="lens-modal p-8 mb-8">
            <div className="sec-label mb-4"><span className="muted">NEW //</span> SPLIT_EXPENSE</div>
            <SplitExpenseForm
              groupId={group.id}
              members={group.members}
              onSaved={(exp) => {
                setExpenses((prev) => [exp, ...prev]);
                setAddingExpense(false);
              }}
              onCancel={() => setAddingExpense(false)}
            />
          </div>
        )}

        {expenses.length === 0 && !addingExpense ? (
          <div className="lens p-16 text-center">
            <div className="sec-label mb-3"><span className="muted">//</span> NO_EXPENSES</div>
            <p className="text-on-surfaceVariant mb-6">No expenses yet in this group.</p>
            <button onClick={() => setAddingExpense(true)} className="btn-primary">
              <Icon as={Plus} className="h-4 w-4" />
              Add First Expense
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {expenses.map((exp) => (
              <SplitExpenseRow
                key={exp.id}
                exp={exp}
                members={group.members}
                onEdit={() => setEditingExpense(exp)}
                onDelete={() => handleDeleteExpense(exp.id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Edit expense modal */}
      {editingExpense && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md grid place-items-start justify-center p-6 overflow-y-auto"
          onClick={() => setEditingExpense(null)}
        >
          <div
            className="lens-modal p-8 w-full max-w-[700px] my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sec-label mb-4"><span className="muted">EDIT //</span> SPLIT_EXPENSE</div>
            <SplitExpenseForm
              groupId={group.id}
              members={group.members}
              initial={editingExpense}
              onSaved={(exp) => {
                setExpenses((prev) => prev.map((e) => e.id === exp.id ? exp : e));
                setEditingExpense(null);
              }}
              onCancel={() => setEditingExpense(null)}
            />
          </div>
        </div>
      )}

      {/* Edit group modal */}
      {editingGroup && (
        <EditGroupModal
          group={group}
          allPeople={people}
          onSaved={(updated) => { setGroup(updated); setEditingGroup(false); }}
          onNewPerson={(p) => setPeople((prev) => [...prev, p])}
          onClose={() => setEditingGroup(false)}
        />
      )}
    </div>
  );
}

// ── Split Expense Row ────────────────────────────────────────────────────────

function SplitExpenseRow({
  exp,
  members,
  onEdit,
  onDelete,
}: {
  exp: SplitExpense;
  members: SplitPerson[];
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const selfMember = members.find((m) => m.isSelf);
  const myShare = selfMember ? exp.shares.find((s) => s.personId === selfMember.id) : undefined;
  const myPaid = selfMember ? exp.payers.find((p) => p.personId === selfMember.id) : undefined;
  const myNet = (myPaid?.amountPaid ?? 0) - (myShare?.shareAmount ?? 0);

  return (
    <article className="lens group/row">
      <div
        className="p-5 flex items-center gap-5 cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
      >
        <div
          className="h-11 w-11 rounded-full grid place-items-center bg-surface-container shrink-0"
          style={{ outline: "1px solid rgba(72,72,72,0.25)" }}
        >
          {myNet > 0.005 ? (
            <Icon as={ArrowUpRight} className="h-4 w-4" style={{ color: "#10b981" }} />
          ) : (
            <Icon as={ArrowDownRight} className="h-4 w-4 text-primary" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display tracking-[0.08em] uppercase text-sm text-on-surface">
            {exp.description}
          </div>
          <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
            {formatDateLabel(exp.expenseDate)}
            {myShare && (
              <>
                <span className="mx-2">//</span>
                <span>Your share: {formatAmount(myShare.shareAmount, exp.currency)}</span>
              </>
            )}
            {myNet > 0.005 && (
              <>
                <span className="mx-2">//</span>
                <span style={{ color: "#10b981" }}>Owed +{formatAmount(myNet, exp.currency)}</span>
              </>
            )}
          </div>
        </div>
        <div className="text-right min-w-[120px]">
          <div className="font-display text-primary text-lg tracking-tight amount-mono">
            {formatAmount(exp.totalAmount, exp.currency)}
          </div>
          <div className="text-[10px] text-on-surfaceDim font-display">TOTAL</div>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover/row:opacity-100 transition-opacity">
          <button
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="h-8 w-8 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-on-surface hover:bg-white/[0.04] transition-colors"
          >
            <Icon as={Pencil} className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="h-8 w-8 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-danger transition-colors"
          >
            <Icon as={Trash2} className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div className="px-5 pb-5 border-t border-white/[0.06] pt-4 space-y-4">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mb-2">Paid By</div>
              <div className="space-y-1">
                {exp.payers.map((p) => (
                  <div key={p.personId} className="flex justify-between text-sm">
                    <span className="text-on-surfaceVariant">{p.personName}</span>
                    <span className="amount-mono text-on-surface">{formatAmount(p.amountPaid, exp.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mb-2">Shares</div>
              <div className="space-y-1">
                {exp.shares.map((s) => (
                  <div key={s.personId} className="flex justify-between text-sm">
                    <span className="text-on-surfaceVariant">{s.personName}</span>
                    <span className="amount-mono text-on-surface">{formatAmount(s.shareAmount, exp.currency)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </article>
  );
}

// ── Split Expense Form ───────────────────────────────────────────────────────

function SplitExpenseForm({
  groupId,
  members,
  initial,
  onSaved,
  onCancel,
}: {
  groupId: number;
  members: SplitPerson[];
  initial?: SplitExpense;
  onSaved: (exp: SplitExpense) => void;
  onCancel: () => void;
}) {
  const [description, setDescription] = useState(initial?.description ?? "");
  const [totalAmount, setTotalAmount] = useState(initial ? String(initial.totalAmount) : "");
  const [currency, setCurrency] = useState<CurrencyCode>(initial?.currency ?? DEFAULT_CURRENCY);
  const [date, setDate] = useState(initial?.expenseDate ?? todayIso());
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Payer amounts (who paid how much)
  const [payerAmounts, setPayerAmounts] = useState<Record<number, string>>(() => {
    if (!initial) return {};
    return Object.fromEntries(initial.payers.map((p) => [p.personId, String(p.amountPaid)]));
  });

  // Custom shares (per person)
  const [customShares, setCustomShares] = useState<Record<number, string>>(() => {
    if (!initial) return {};
    return Object.fromEntries(initial.shares.map((s) => [s.personId, String(s.shareAmount)]));
  });

  const total = parseFloat(totalAmount) || 0;
  const memberCount = members.length;
  const equalShare = memberCount > 0 ? Math.round((total / memberCount) * 100) / 100 : 0;

  const totalPaid = Object.values(payerAmounts).reduce((s, v) => s + (parseFloat(v) || 0), 0);
  const totalShared = splitMode === "equal"
    ? equalShare * memberCount
    : Object.values(customShares).reduce((s, v) => s + (parseFloat(v) || 0), 0);

  const payerError = total > 0 && Math.abs(totalPaid - total) > 0.01
    ? `Paid total ${formatAmount(totalPaid, currency)} must equal ${formatAmount(total, currency)}`
    : "";
  const shareError = total > 0 && splitMode === "custom" && Math.abs(totalShared - total) > 0.01
    ? `Shares total ${formatAmount(totalShared, currency)} must equal ${formatAmount(total, currency)}`
    : "";

  async function handleSave() {
    if (!description.trim() || total <= 0 || payerError || shareError) {
      setError("Please fix the errors above.");
      return;
    }
    const payers = members
      .map((m) => ({ personId: m.id, amountPaid: parseFloat(payerAmounts[m.id] || "0") || 0 }))
      .filter((p) => p.amountPaid > 0);
    if (payers.length === 0) {
      setError("At least one person must have paid.");
      return;
    }
    const shares = members.map((m) => ({
      personId: m.id,
      shareAmount: splitMode === "equal"
        ? equalShare
        : parseFloat(customShares[m.id] || "0") || 0,
    })).filter((s) => s.shareAmount > 0);

    setSaving(true);
    setError("");
    const url = initial ? `/api/split/expenses/${initial.id}` : "/api/split/expenses";
    const method = initial ? "PATCH" : "POST";
    const body = initial
      ? { description, totalAmount: total, currency, expenseDate: date, payers, shares }
      : { groupId, description, totalAmount: total, currency, expenseDate: date, payers, shares };
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const d = await res.json();
      onSaved(d.expense);
    } else {
      setError("Failed to save. Please try again.");
    }
    setSaving(false);
  }

  return (
    <div className="space-y-8">
      {/* Basic fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="md:col-span-2">
          <div className="label">Description</div>
          <input
            type="text"
            autoFocus
            placeholder="e.g. Dinner at restaurant"
            className="field"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <div className="label">Total Amount</div>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            className="field amount-mono"
            value={totalAmount}
            onChange={(e) => setTotalAmount(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="label">Currency</div>
            <select
              className="field-sm"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>{c.code}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="label">Date</div>
            <input
              type="date"
              className="field-sm"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Payers */}
      <div>
        <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-4">
          Who Paid // <span className="text-on-surfaceDim">(enter amount each person paid)</span>
        </div>
        {payerError && (
          <div className="text-xs text-danger mb-3">{payerError}</div>
        )}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {members.map((m) => (
            <div key={m.id}>
              <div className="label mb-1">
                {m.isSelf ? "You" : m.name}
              </div>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                className="field-sm amount-mono"
                value={payerAmounts[m.id] ?? ""}
                onChange={(e) => setPayerAmounts((prev) => ({ ...prev, [m.id]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        {total > 0 && (
          <div className="mt-2 text-xs text-on-surfaceDim amount-mono">
            Total paid: {formatAmount(totalPaid, currency)} / {formatAmount(total, currency)}
          </div>
        )}
      </div>

      {/* Split mode */}
      <div>
        <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-4">
          Split Method
        </div>
        <div className="flex items-center gap-3 mb-4">
          <button
            data-active={splitMode === "equal"}
            onClick={() => setSplitMode("equal")}
            className="btn-tertiary text-xs"
          >
            Equal Split
          </button>
          <button
            data-active={splitMode === "custom"}
            onClick={() => setSplitMode("custom")}
            className="btn-tertiary text-xs"
          >
            Custom
          </button>
        </div>

        {splitMode === "equal" && total > 0 && (
          <div className="lens p-4 text-sm text-on-surfaceVariant">
            Each of {memberCount} people owes{" "}
            <span className="amount-mono text-on-surface">{formatAmount(equalShare, currency)}</span>
          </div>
        )}

        {splitMode === "custom" && (
          <>
            {shareError && (
              <div className="text-xs text-danger mb-3">{shareError}</div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {members.map((m) => (
                <div key={m.id}>
                  <div className="label mb-1">{m.isSelf ? "You" : m.name}</div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    className="field-sm amount-mono"
                    value={customShares[m.id] ?? ""}
                    onChange={(e) => setCustomShares((prev) => ({ ...prev, [m.id]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            {total > 0 && (
              <div className="mt-2 text-xs text-on-surfaceDim amount-mono">
                Total shares: {formatAmount(totalShared, currency)} / {formatAmount(total, currency)}
              </div>
            )}
          </>
        )}
      </div>

      {/* Net preview */}
      {total > 0 && !payerError && (
        <div>
          <div className="text-[10px] tracking-[0.2em] uppercase text-on-surfaceVariant font-display mb-3">
            Net Balance Preview
          </div>
          <div className="flex flex-wrap gap-3">
            {members.map((m) => {
              const paid = parseFloat(payerAmounts[m.id] || "0") || 0;
              const share = splitMode === "equal"
                ? equalShare
                : parseFloat(customShares[m.id] || "0") || 0;
              const net = paid - share;
              return (
                <div key={m.id} className="lens p-3 text-center min-w-[100px]">
                  <div className="text-[10px] text-on-surfaceDim font-display uppercase mb-1">
                    {m.isSelf ? "You" : m.name}
                  </div>
                  <div
                    className="font-display text-sm amount-mono"
                    style={{ color: net > 0.005 ? "#10b981" : net < -0.005 ? "#ef4444" : "#5a5a5a" }}
                  >
                    {net > 0.005 ? "+" : ""}{formatAmount(Math.abs(net), currency)}
                  </div>
                  <div className="text-[9px] text-on-surfaceDim font-display mt-1">
                    {net > 0.005 ? "OWED" : net < -0.005 ? "OWES" : "EVEN"}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && <div className="text-sm text-danger">{error}</div>}

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={handleSave}
          disabled={saving || !description.trim() || total <= 0 || !!payerError || !!shareError}
          className="btn-primary disabled:opacity-50"
        >
          {saving ? <Icon as={Loader2} className="h-4 w-4 animate-spin" /> : <Icon as={Check} className="h-4 w-4" />}
          {initial ? "Update" : "Save Expense"}
        </button>
        <button onClick={onCancel} className="btn-secondary">
          <Icon as={X} className="h-4 w-4" />
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── Edit Group Modal ─────────────────────────────────────────────────────────

function EditGroupModal({
  group,
  allPeople,
  onSaved,
  onNewPerson,
  onClose,
}: {
  group: SplitGroup;
  allPeople: SplitPerson[];
  onSaved: (g: SplitGroup) => void;
  onNewPerson: (p: SplitPerson) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(group.name);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(
    new Set(group.members.filter((m) => !m.isSelf).map((m) => m.id))
  );
  const [newPersonName, setNewPersonName] = useState("");
  const [addingPerson, setAddingPerson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPerson, setSavingPerson] = useState(false);

  const selfPerson = allPeople.find((p) => p.isSelf);
  const nonSelfPeople = allPeople.filter((p) => !p.isSelf);

  function togglePerson(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleAddPerson() {
    const n = newPersonName.trim();
    if (!n) return;
    setSavingPerson(true);
    const res = await fetch("/api/split/people", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    if (res.ok) {
      const { person } = await res.json();
      onNewPerson(person);
      setSelectedIds((prev) => new Set([...prev, person.id]));
      setNewPersonName("");
      setAddingPerson(false);
    }
    setSavingPerson(false);
  }

  async function handleSave() {
    setSaving(true);
    const memberIds = [...selectedIds];
    if (selfPerson) memberIds.push(selfPerson.id);
    const res = await fetch(`/api/split/groups/${group.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), memberIds }),
    });
    if (res.ok) {
      const { group: updated } = await res.json();
      onSaved(updated);
    }
    setSaving(false);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md grid place-items-center p-6"
      onClick={onClose}
    >
      <div
        className="lens-modal p-8 w-full max-w-[520px] space-y-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="sec-label mb-2"><span className="muted">EDIT //</span> GROUP</div>
          <h2 className="font-display text-xl tracking-widest uppercase font-light">Edit Group</h2>
        </div>

        <div>
          <div className="label">Group Name</div>
          <input
            type="text"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <div className="label mb-3">Members</div>
          <div className="flex flex-wrap gap-2 mb-3">
            {selfPerson && (
              <span className="chip text-xs" data-active>
                {selfPerson.name} (you)
              </span>
            )}
            {nonSelfPeople.map((p) => (
              <button
                key={p.id}
                onClick={() => togglePerson(p.id)}
                data-active={selectedIds.has(p.id)}
                className="chip text-xs"
              >
                {p.name}
              </button>
            ))}
            {!addingPerson && (
              <button onClick={() => setAddingPerson(true)} className="chip text-xs">
                <Icon as={Plus} className="h-3 w-3" />
                Add
              </button>
            )}
          </div>
          {addingPerson && (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="Person name"
                  className="field-sm"
                  value={newPersonName}
                  onChange={(e) => setNewPersonName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddPerson();
                    if (e.key === "Escape") { setAddingPerson(false); setNewPersonName(""); }
                  }}
                />
              </div>
              <button
                onClick={handleAddPerson}
                disabled={!newPersonName.trim() || savingPerson}
                className="btn-primary h-9 px-3 disabled:opacity-50"
              >
                {savingPerson ? <Icon as={Loader2} className="h-3.5 w-3.5 animate-spin" /> : <Icon as={Check} className="h-3.5 w-3.5" />}
              </button>
              <button onClick={() => { setAddingPerson(false); setNewPersonName(""); }} className="btn-secondary h-9 px-3">
                <Icon as={X} className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={!name.trim() || saving}
            className="btn-primary disabled:opacity-50"
          >
            {saving ? <Icon as={Loader2} className="h-4 w-4 animate-spin" /> : <Icon as={Check} className="h-4 w-4" />}
            Save
          </button>
          <button onClick={onClose} className="btn-secondary">
            <Icon as={X} className="h-4 w-4" />
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
