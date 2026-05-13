"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Users, Trash2, Check, X, Loader2, UserPlus, ChevronRight } from "lucide-react";
import type { SplitGroup, SplitPerson, OwedEntry, DebtEntry } from "@/lib/types";
import { formatAmount } from "@/lib/currency";
import type { CurrencyCode } from "@/lib/types";
import { Icon } from "@/components/icon";
import { formatDateLabel } from "@/lib/utils";

type PersonSummary = {
  personId: number;
  personName: string;
  byCurrency: Record<string, number>;
  entries: (OwedEntry | DebtEntry)[];
};

export default function SplitPage() {
  const [groups, setGroups] = useState<SplitGroup[]>([]);
  const [people, setPeople] = useState<SplitPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [owedEntries, setOwedEntries] = useState<OwedEntry[]>([]);
  const [debtEntries, setDebtEntries] = useState<DebtEntry[]>([]);
  const [editingMembersFor, setEditingMembersFor] = useState<SplitGroup | null>(null);
  const [owedModalOpen, setOwedModalOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null);

  async function load() {
    setLoadError(null);
    try {
      const [gRes, pRes, owedRes, debtRes] = await Promise.all([
        fetch("/api/split/groups").then((r) => r.json()),
        fetch("/api/split/people").then((r) => r.json()),
        fetch("/api/split/owed").then((r) => r.json()).catch(() => ({ entries: [] })),
        fetch("/api/split/debts").then((r) => r.json()).catch(() => ({ entries: [] })),
      ]);
      if (gRes.error || pRes.error) throw new Error(gRes.error ?? pRes.error);
      setGroups(gRes.groups ?? []);
      setPeople(pRes.people ?? []);
      setOwedEntries(owedRes.entries ?? []);
      setDebtEntries(debtRes.entries ?? []);
    } catch {
      setLoadError("Failed to load split data. Make sure the split tables are set up in Supabase (run schema.sql).");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleDelete(id: number) {
    if (!confirm("Delete this group and all its expenses?")) return;
    await fetch(`/api/split/groups/${id}`, { method: "DELETE" });
    setGroups((g) => g.filter((x) => x.id !== id));
  }

  // Per-group balance
  function groupBalance(groupId: number): Record<CurrencyCode, number> {
    const bal: Record<string, number> = {};
    for (const o of owedEntries) {
      if (o.groupId === groupId && !o.settled) {
        bal[o.currency] = (bal[o.currency] ?? 0) + o.owedAmount;
      }
    }
    for (const d of debtEntries) {
      if (d.groupId === groupId) {
        bal[d.currency] = (bal[d.currency] ?? 0) - d.debtAmount;
      }
    }
    return bal as Record<CurrencyCode, number>;
  }

  // Per-person owed summaries (pending only)
  const owedByPerson = useMemo((): PersonSummary[] => {
    const map = new Map<number, PersonSummary>();
    for (const o of owedEntries) {
      if (o.settled) continue;
      if (!map.has(o.debtorPersonId)) {
        map.set(o.debtorPersonId, { personId: o.debtorPersonId, personName: o.debtorPersonName, byCurrency: {}, entries: [] });
      }
      const s = map.get(o.debtorPersonId)!;
      s.byCurrency[o.currency] = (s.byCurrency[o.currency] ?? 0) + o.owedAmount;
      s.entries.push(o);
    }
    return [...map.values()].sort((a, b) => a.personName.localeCompare(b.personName));
  }, [owedEntries]);

  // Per-person debt summaries
  const debtByPerson = useMemo((): PersonSummary[] => {
    const map = new Map<number, PersonSummary>();
    for (const d of debtEntries) {
      if (!map.has(d.payerPersonId)) {
        map.set(d.payerPersonId, { personId: d.payerPersonId, personName: d.payerName, byCurrency: {}, entries: [] });
      }
      const s = map.get(d.payerPersonId)!;
      s.byCurrency[d.currency] = (s.byCurrency[d.currency] ?? 0) + d.debtAmount;
      s.entries.push(d);
    }
    return [...map.values()].sort((a, b) => a.personName.localeCompare(b.personName));
  }, [debtEntries]);

  // Grand totals across all people
  const totalOwed = useMemo(() => {
    const t: Record<string, number> = {};
    for (const s of owedByPerson) {
      for (const [ccy, amt] of Object.entries(s.byCurrency)) {
        t[ccy] = (t[ccy] ?? 0) + amt;
      }
    }
    return t;
  }, [owedByPerson]);

  const totalDebt = useMemo(() => {
    const t: Record<string, number> = {};
    for (const s of debtByPerson) {
      for (const [ccy, amt] of Object.entries(s.byCurrency)) {
        t[ccy] = (t[ccy] ?? 0) + amt;
      }
    }
    return t;
  }, [debtByPerson]);

  const selectedOwedPerson = selectedPersonId != null ? owedByPerson.find((p) => p.personId === selectedPersonId) : null;
  const selectedDebtPerson = selectedPersonId != null ? debtByPerson.find((p) => p.personId === selectedPersonId) : null;

  async function handleSettleEntry(splitExpenseId: number, personId: number) {
    await fetch("/api/split/owed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ splitExpenseId, personId }),
    });
    const owedRes = await fetch("/api/split/owed").then((r) => r.json());
    setOwedEntries(owedRes.entries ?? []);
    setSelectedPersonId(null);
  }

  return (
    <div className="space-y-14">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-8 pb-12 border-b border-white/[0.06]">
        <div>
          <div className="sec-label mb-5">
            SEC_05 <span className="muted">// SPLIT_LEDGER</span>
          </div>
          <h1 className="font-display text-[3.5rem] md:text-[5rem] leading-[0.95] tracking-tighter font-light uppercase">
            Split
            <br />
            <span className="text-on-surfaceVariant">Groups</span>
          </h1>
        </div>
        <div className="flex items-end gap-4">
          <button onClick={() => setCreating(true)} className="btn-pill">
            <Icon as={Plus} className="h-3.5 w-3.5" />
            New Group
          </button>
        </div>
      </header>

      {/* Overview cards */}
      {!loading && !loadError && (owedByPerson.length > 0 || debtByPerson.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Total Owed To Me */}
          <button
            onClick={() => setOwedModalOpen(true)}
            className="lens scanlines-overlay p-7 flex flex-col gap-5 text-left hover:bg-surface-containerHigh/20 transition-colors"
          >
            <div className="flex justify-between items-start">
              <div className="sec-label"><span className="muted">// OWED_TO_ME</span></div>
              <Icon as={ChevronRight} className="h-4 w-4 text-on-surfaceDim" />
            </div>
            {Object.keys(totalOwed).length > 0 ? (
              <div>
                {Object.entries(totalOwed).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-3xl tracking-tighter font-light amount-mono" style={{ color: "#10b981" }}>
                    +{formatAmount(amt, ccy as CurrencyCode)}
                  </div>
                ))}
                <div className="text-[9px] tracking-[0.18em] uppercase font-display mt-2 text-on-surfaceDim">
                  {owedByPerson.length} {owedByPerson.length === 1 ? "person owes" : "people owe"} you · click to see breakdown
                </div>
              </div>
            ) : (
              <div>
                <div className="font-display text-3xl tracking-tighter font-light text-on-surfaceDim">—</div>
                <div className="text-[9px] tracking-[0.18em] uppercase font-display mt-2 text-on-surfaceDim">ALL SETTLED</div>
              </div>
            )}
          </button>

          {/* Total I Owe */}
          <button
            onClick={() => setDebtModalOpen(true)}
            className="lens scanlines-overlay p-7 flex flex-col gap-5 text-left hover:bg-surface-containerHigh/20 transition-colors"
          >
            <div className="flex justify-between items-start">
              <div className="sec-label"><span className="muted">// I_OWE</span></div>
              <Icon as={ChevronRight} className="h-4 w-4 text-on-surfaceDim" />
            </div>
            {Object.keys(totalDebt).length > 0 ? (
              <div>
                {Object.entries(totalDebt).map(([ccy, amt]) => (
                  <div key={ccy} className="font-display text-3xl tracking-tighter font-light amount-mono" style={{ color: "#ef4444" }}>
                    -{formatAmount(amt, ccy as CurrencyCode)}
                  </div>
                ))}
                <div className="text-[9px] tracking-[0.18em] uppercase font-display mt-2 text-on-surfaceDim">
                  you owe {debtByPerson.length} {debtByPerson.length === 1 ? "person" : "people"} · click to see breakdown
                </div>
              </div>
            ) : (
              <div>
                <div className="font-display text-3xl tracking-tighter font-light text-on-surfaceDim">—</div>
                <div className="text-[9px] tracking-[0.18em] uppercase font-display mt-2 text-on-surfaceDim">ALL SETTLED</div>
              </div>
            )}
          </button>
        </section>
      )}

      {creating && (
        <CreateGroupForm
          people={people}
          onCreated={(g) => {
            setGroups((prev) => [g, ...prev]);
            setCreating(false);
          }}
          onNewPerson={(p) => setPeople((prev) => [...prev, p])}
          onCancel={() => setCreating(false)}
        />
      )}

      {loading ? (
        <div className="lens p-16 text-center text-on-surfaceVariant">Loading…</div>
      ) : loadError ? (
        <div className="lens p-16 text-center space-y-3">
          <div className="sec-label mb-1"><span className="muted">//</span> ERROR</div>
          <p className="text-danger text-sm">{loadError}</p>
          <button onClick={load} className="btn-secondary mt-2">Retry</button>
        </div>
      ) : groups.length === 0 && !creating ? (
        <div className="lens p-16 text-center">
          <div className="sec-label mb-3"><span className="muted">//</span> NO_GROUPS</div>
          <p className="text-on-surfaceVariant mb-6">
            Create a group to start tracking shared expenses.
          </p>
          <button onClick={() => setCreating(true)} className="btn-primary">
            <Icon as={Plus} className="h-4 w-4" />
            New Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map((g) => (
            <GroupCard
              key={g.id}
              group={g}
              balance={groupBalance(g.id)}
              onDelete={handleDelete}
              onEditMembers={() => setEditingMembersFor(g)}
            />
          ))}
        </div>
      )}

      {editingMembersFor && (
        <AddMembersModal
          group={editingMembersFor}
          allPeople={people}
          onSaved={(updated) => {
            setGroups((prev) => prev.map((g) => g.id === updated.id ? updated : g));
            setEditingMembersFor(null);
          }}
          onNewPerson={(p) => setPeople((prev) => [...prev, p])}
          onClose={() => setEditingMembersFor(null)}
        />
      )}

      {/* Owed To Me modal */}
      {owedModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md grid place-items-center p-6" onClick={() => { setOwedModalOpen(false); setSelectedPersonId(null); }}>
          <div className="lens-modal p-8 w-full max-w-[560px] space-y-6 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div>
              <div className="sec-label mb-2"><span className="muted">// OWED_TO_ME</span></div>
              <h2 className="font-display text-xl tracking-widest uppercase font-light">People Who Owe You</h2>
            </div>
            {owedByPerson.length === 0 ? (
              <p className="text-on-surfaceVariant text-sm">Nobody owes you anything right now.</p>
            ) : (
              <div className="space-y-3">
                {owedByPerson.map((ps) => (
                  <button
                    key={ps.personId}
                    onClick={() => setSelectedPersonId(ps.personId === selectedPersonId ? null : ps.personId)}
                    className="w-full lens p-5 flex items-center justify-between hover:bg-surface-containerHigh/30 transition-colors text-left"
                  >
                    <div>
                      <div className="font-display text-sm tracking-[0.1em] uppercase text-on-surface">{ps.personName}</div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-0.5">
                        {ps.entries.length} pending {ps.entries.length === 1 ? "entry" : "entries"}
                      </div>
                    </div>
                    <div className="text-right">
                      {Object.entries(ps.byCurrency).map(([ccy, amt]) => (
                        <div key={ccy} className="font-display text-lg amount-mono" style={{ color: "#10b981" }}>
                          +{formatAmount(amt, ccy as CurrencyCode)}
                        </div>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Per-person entries */}
            {selectedPersonId != null && selectedOwedPerson && (
              <div className="pt-4 border-t border-white/[0.06] space-y-3">
                <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                  Entries from {selectedOwedPerson.personName}
                </div>
                {(selectedOwedPerson.entries as OwedEntry[]).map((o) => (
                  <div key={`${o.splitExpenseId}-${o.debtorPersonId}`} className="lens p-4 flex items-center gap-4"
                    style={{ outline: o.settled ? "1px solid rgba(16,185,129,0.18)" : "1px solid rgba(245,158,11,0.18)" }}>
                    <div className="flex-1 min-w-0">
                      <div className="font-display text-sm tracking-[0.08em] uppercase text-on-surface truncate">{o.description}</div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-0.5">
                        {formatDateLabel(o.expenseDate)} · {o.groupName.toUpperCase()}
                      </div>
                    </div>
                    <div className="font-display text-base amount-mono" style={{ color: o.settled ? "#10b981" : "#f59e0b" }}>
                      +{formatAmount(o.owedAmount, o.currency)}
                    </div>
                    {!o.settled && (
                      <button
                        onClick={() => handleSettleEntry(o.splitExpenseId, o.debtorPersonId)}
                        className="shrink-0 px-2.5 py-1 rounded-lg text-[9px] font-display tracking-[0.12em] uppercase"
                        style={{ background: "rgba(16,185,129,0.12)", color: "#10b981", outline: "1px solid rgba(16,185,129,0.25)" }}
                      >
                        Mark Received
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button onClick={() => { setOwedModalOpen(false); setSelectedPersonId(null); }} className="btn-secondary w-full">
              <Icon as={X} className="h-4 w-4" />
              Close
            </button>
          </div>
        </div>
      )}

      {/* I Owe modal */}
      {debtModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md grid place-items-center p-6" onClick={() => { setDebtModalOpen(false); setSelectedPersonId(null); }}>
          <div className="lens-modal p-8 w-full max-w-[560px] space-y-6 max-h-[80vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div>
              <div className="sec-label mb-2"><span className="muted">// I_OWE</span></div>
              <h2 className="font-display text-xl tracking-widest uppercase font-light">People You Owe</h2>
            </div>
            {debtByPerson.length === 0 ? (
              <p className="text-on-surfaceVariant text-sm">You don&apos;t owe anyone right now.</p>
            ) : (
              <div className="space-y-3">
                {debtByPerson.map((ps) => (
                  <button
                    key={ps.personId}
                    onClick={() => setSelectedPersonId(ps.personId === selectedPersonId ? null : ps.personId)}
                    className="w-full lens p-5 flex items-center justify-between hover:bg-surface-containerHigh/30 transition-colors text-left"
                  >
                    <div>
                      <div className="font-display text-sm tracking-[0.1em] uppercase text-on-surface">{ps.personName}</div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-0.5">
                        {ps.entries.length} pending {ps.entries.length === 1 ? "entry" : "entries"}
                      </div>
                    </div>
                    <div className="text-right">
                      {Object.entries(ps.byCurrency).map(([ccy, amt]) => (
                        <div key={ccy} className="font-display text-lg amount-mono" style={{ color: "#ef4444" }}>
                          -{formatAmount(amt, ccy as CurrencyCode)}
                        </div>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Per-person entries */}
            {selectedPersonId != null && selectedDebtPerson && (
              <div className="pt-4 border-t border-white/[0.06] space-y-3">
                <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display">
                  Your debts to {selectedDebtPerson.personName}
                </div>
                {(selectedDebtPerson.entries as DebtEntry[]).map((d) => (
                  <div key={`${d.splitExpenseId}-${d.payerPersonId}`} className="lens p-4 flex items-center gap-4"
                    style={{ outline: "1px solid rgba(245,158,11,0.18)" }}>
                    <div className="flex-1 min-w-0">
                      <div className="font-display text-sm tracking-[0.08em] uppercase text-on-surface truncate">{d.description}</div>
                      <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-0.5">
                        {formatDateLabel(d.expenseDate)} · {d.groupName.toUpperCase()}
                      </div>
                    </div>
                    <div className="font-display text-base amount-mono" style={{ color: "#f59e0b" }}>
                      -{formatAmount(d.debtAmount, d.currency)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button onClick={() => { setDebtModalOpen(false); setSelectedPersonId(null); }} className="btn-secondary w-full">
              <Icon as={X} className="h-4 w-4" />
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function GroupCard({
  group,
  balance,
  onDelete,
  onEditMembers,
}: {
  group: SplitGroup;
  balance: Record<CurrencyCode, number>;
  onDelete: (id: number) => void;
  onEditMembers: () => void;
}) {
  const balanceEntries = Object.entries(balance).filter(([, v]) => Math.abs(v) > 0.005);

  return (
    <Link
      href={`/split/${group.id}`}
      className="lens scanlines-overlay p-7 flex flex-col justify-between min-h-[220px] relative overflow-hidden group/card hover:bg-surface-containerHigh/30 transition-colors block"
    >
      <div className="flex items-start justify-between mb-5">
        <div className="flex-1 min-w-0">
          <h3 className="font-display text-xl tracking-[0.08em] uppercase text-on-surface">
            {group.name}
          </h3>
          <div className="text-[10px] tracking-[0.18em] uppercase text-on-surfaceDim font-display mt-1">
            Created {formatDateLabel(group.createdAt.split("T")[0])}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 ml-3">
          <button
            onClick={(e) => { e.preventDefault(); onEditMembers(); }}
            className="opacity-0 group-hover/card:opacity-100 h-7 w-7 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-primary transition-all"
            title="Add / edit members"
          >
            <Icon as={UserPlus} className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={(e) => { e.preventDefault(); onDelete(group.id); }}
            className="opacity-0 group-hover/card:opacity-100 h-7 w-7 grid place-items-center rounded-lg text-on-surfaceVariant hover:text-danger transition-all"
          >
            <Icon as={Trash2} className="h-3.5 w-3.5" />
          </button>
          <Icon as={Users} className="h-5 w-5 opacity-40" style={{ color: "#ff007d" }} />
        </div>
      </div>

      {/* Balance */}
      {balanceEntries.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-3">
          {balanceEntries.map(([ccy, net]) => (
            <div key={ccy}>
              <div
                className="font-display text-lg tracking-tight amount-mono"
                style={{ color: net > 0 ? "#10b981" : "#ef4444" }}
              >
                {net > 0 ? "+" : ""}{formatAmount(Math.abs(net), ccy as CurrencyCode)}
              </div>
              <div className="text-[9px] tracking-[0.18em] uppercase font-display mt-0.5" style={{ color: net > 0 ? "#10b981" : "#ef4444" }}>
                {net > 0 ? "OWED TO YOU" : "YOU OWE"}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Members */}
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {group.members.map((m) => (
            <span key={m.id} className="chip text-xs" data-active={m.isSelf}>
              {m.name}
            </span>
          ))}
        </div>
        <div className="text-[10px] tracking-[0.15em] uppercase font-display text-on-surfaceDim">
          Tap to view expenses →
        </div>
      </div>
    </Link>
  );
}

function AddMembersModal({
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
  const currentMemberIds = new Set(group.members.filter((m) => !m.isSelf).map((m) => m.id));
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set(currentMemberIds));
  const [newPersonName, setNewPersonName] = useState("");
  const [addingPerson, setAddingPerson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPerson, setSavingPerson] = useState(false);
  const [personError, setPersonError] = useState("");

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
    setPersonError("");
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
    } else {
      const d = await res.json();
      setPersonError(typeof d.error === "string" ? d.error : "Could not add person.");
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
      body: JSON.stringify({ memberIds }),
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
        className="lens-modal p-8 w-full max-w-[480px] space-y-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <div className="sec-label mb-2"><span className="muted">MEMBERS //</span> {group.name.toUpperCase()}</div>
          <h2 className="font-display text-xl tracking-widest uppercase font-light">Edit Members</h2>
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
              <button onClick={() => { setAddingPerson(true); setPersonError(""); }} className="chip text-xs">
                <Icon as={Plus} className="h-3 w-3" />
                Add person
              </button>
            )}
          </div>
          {addingPerson && (
            <div className="flex items-end gap-2 mt-2">
              <div className="flex-1">
                <input
                  type="text"
                  autoFocus
                  placeholder="Person name"
                  className="field-sm"
                  value={newPersonName}
                  onChange={(e) => { setNewPersonName(e.target.value); setPersonError(""); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddPerson();
                    if (e.key === "Escape") { setAddingPerson(false); setNewPersonName(""); setPersonError(""); }
                  }}
                />
                {personError && <div className="text-xs text-danger mt-1">{personError}</div>}
              </div>
              <button
                onClick={handleAddPerson}
                disabled={!newPersonName.trim() || savingPerson}
                className="btn-primary h-9 px-3 disabled:opacity-50"
              >
                {savingPerson ? <Icon as={Loader2} className="h-3.5 w-3.5 animate-spin" /> : <Icon as={Check} className="h-3.5 w-3.5" />}
              </button>
              <button onClick={() => { setAddingPerson(false); setNewPersonName(""); setPersonError(""); }} className="btn-secondary h-9 px-3">
                <Icon as={X} className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button onClick={handleSave} disabled={saving} className="btn-primary disabled:opacity-50">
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

function CreateGroupForm({
  people,
  onCreated,
  onNewPerson,
  onCancel,
}: {
  people: SplitPerson[];
  onCreated: (g: SplitGroup) => void;
  onNewPerson: (p: SplitPerson) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [newPersonName, setNewPersonName] = useState("");
  const [addingPerson, setAddingPerson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingPerson, setSavingPerson] = useState(false);
  const [personError, setPersonError] = useState("");

  const selfPerson = people.find((p) => p.isSelf);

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
    setPersonError("");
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
    } else {
      const d = await res.json();
      setPersonError(typeof d.error === "string" ? d.error : "Could not add person.");
    }
    setSavingPerson(false);
  }

  async function handleSave() {
    if (!name.trim()) return;
    const memberIds = [...selectedIds];
    if (selfPerson) memberIds.push(selfPerson.id);
    if (memberIds.length === 0) return;
    setSaving(true);
    const res = await fetch("/api/split/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), memberIds }),
    });
    if (res.ok) {
      const { group } = await res.json();
      onCreated(group);
    }
    setSaving(false);
  }

  return (
    <div className="lens-modal p-8 space-y-8">
      <div>
        <div className="sec-label mb-3"><span className="muted">NEW //</span> GROUP</div>
        <h2 className="font-display text-2xl tracking-widest uppercase font-light">Create Group</h2>
      </div>

      <div>
        <div className="label">Group Name</div>
        <input
          type="text"
          autoFocus
          placeholder="e.g. Weekend Trip"
          className="field"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSave()}
        />
      </div>

      <div>
        <div className="label mb-3">Members</div>
        <div className="flex flex-wrap gap-2 mb-4">
          {people.map((p) => (
            <button
              key={p.id}
              onClick={() => !p.isSelf && togglePerson(p.id)}
              data-active={p.isSelf || selectedIds.has(p.id)}
              className="chip"
              disabled={p.isSelf}
              title={p.isSelf ? "You are always included" : undefined}
            >
              {p.name}{p.isSelf ? " (you)" : ""}
            </button>
          ))}
          {!addingPerson && (
            <button onClick={() => { setAddingPerson(true); setPersonError(""); }} className="chip">
              <Icon as={Plus} className="h-3 w-3" />
              Add person
            </button>
          )}
        </div>

        {addingPerson && (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <div className="label">Person name</div>
              <input
                type="text"
                autoFocus
                placeholder="e.g. Alice"
                className="field-sm"
                value={newPersonName}
                onChange={(e) => { setNewPersonName(e.target.value); setPersonError(""); }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddPerson();
                  if (e.key === "Escape") { setAddingPerson(false); setNewPersonName(""); setPersonError(""); }
                }}
              />
              {personError && <div className="text-xs text-danger mt-1">{personError}</div>}
            </div>
            <button
              onClick={handleAddPerson}
              disabled={!newPersonName.trim() || savingPerson}
              className="btn-primary h-9 px-4 disabled:opacity-50"
            >
              {savingPerson ? <Icon as={Loader2} className="h-4 w-4 animate-spin" /> : <Icon as={Check} className="h-4 w-4" />}
            </button>
            <button
              onClick={() => { setAddingPerson(false); setNewPersonName(""); setPersonError(""); }}
              className="btn-secondary h-9 px-3"
            >
              <Icon as={X} className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          onClick={handleSave}
          disabled={!name.trim() || saving}
          className="btn-primary disabled:opacity-50"
        >
          {saving ? <Icon as={Loader2} className="h-4 w-4 animate-spin" /> : <Icon as={Check} className="h-4 w-4" />}
          Create Group
        </button>
        <button onClick={onCancel} className="btn-secondary">
          <Icon as={X} className="h-4 w-4" />
          Cancel
        </button>
      </div>
    </div>
  );
}
