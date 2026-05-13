import { createClient } from "./supabase/server";
import type {
  SplitPerson,
  SplitGroup,
  SplitExpense,
  SplitPayer,
  SplitShare,
  OwedEntry,
  DebtEntry,
  CurrencyCode,
} from "./types";
import type {
  SplitPersonInput,
  SplitGroupInput,
  SplitGroupPatch,
  SplitExpenseInput,
  SplitExpensePatch,
} from "./validators";

// ── Row types ────────────────────────────────────────────────────────────────

type PersonRow = {
  id: number;
  user_id: string;
  name: string;
  is_self: boolean;
  created_at: string;
};

type GroupRow = {
  id: number;
  user_id: string;
  name: string;
  created_at: string;
};

type SplitExpenseRow = {
  id: number;
  group_id: number;
  user_id: string;
  description: string;
  total_amount: number | string;
  currency: string;
  expense_date: string;
  category_id: number | null;
  created_at: string;
};

type PayerRow = {
  id: number;
  split_expense_id: number;
  person_id: number;
  amount_paid: number | string;
  settled: boolean;
};

type ShareRow = {
  id: number;
  split_expense_id: number;
  person_id: number;
  share_amount: number | string;
  settled: boolean;
};

// ── Mappers ──────────────────────────────────────────────────────────────────

function num(v: number | string | null | undefined): number {
  if (v == null) return 0;
  return typeof v === "number" ? v : parseFloat(v);
}

function toPerson(r: PersonRow): SplitPerson {
  return { id: r.id, name: r.name, isSelf: r.is_self, createdAt: r.created_at };
}

// ── People ───────────────────────────────────────────────────────────────────

export async function listSplitPeople(): Promise<SplitPerson[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("split_people")
    .select("*")
    .order("is_self", { ascending: false })
    .order("name");
  if (error) throw error;
  return (data as PersonRow[]).map(toPerson);
}

export async function ensureSelfPerson(): Promise<SplitPerson> {
  const sb = await createClient();
  const { data: existing } = await sb
    .from("split_people")
    .select("*")
    .eq("is_self", true)
    .maybeSingle();
  if (existing) return toPerson(existing as PersonRow);
  const { data, error } = await sb
    .from("split_people")
    .insert({ name: "Me", is_self: true })
    .select("*")
    .single();
  if (error) throw error;
  return toPerson(data as PersonRow);
}

export async function createSplitPerson(input: SplitPersonInput): Promise<SplitPerson> {
  const sb = await createClient();
  const { data: existing } = await sb
    .from("split_people")
    .select("id")
    .ilike("name", input.name.trim())
    .maybeSingle();
  if (existing) throw new Error(`A person named "${input.name.trim()}" already exists.`);
  const { data, error } = await sb
    .from("split_people")
    .insert({ name: input.name.trim(), is_self: false })
    .select("*")
    .single();
  if (error) throw error;
  return toPerson(data as PersonRow);
}

export async function deleteSplitPerson(id: number): Promise<boolean> {
  const sb = await createClient();
  const { error, count } = await sb
    .from("split_people")
    .delete({ count: "exact" })
    .eq("id", id)
    .eq("is_self", false);
  if (error) throw error;
  return (count ?? 0) > 0;
}

// ── Groups ───────────────────────────────────────────────────────────────────

export async function listSplitGroups(): Promise<SplitGroup[]> {
  const sb = await createClient();
  const { data: groups, error: gErr } = await sb
    .from("split_groups")
    .select("*")
    .order("created_at", { ascending: false });
  if (gErr) throw gErr;
  if (!groups || groups.length === 0) return [];

  const groupIds = (groups as GroupRow[]).map((g) => g.id);
  const { data: memberships, error: mErr } = await sb
    .from("split_group_members")
    .select("group_id, split_people(*)")
    .in("group_id", groupIds);
  if (mErr) throw mErr;

  const membersByGroup = new Map<number, SplitPerson[]>();
  for (const m of (memberships ?? []) as unknown as Array<{ group_id: number; split_people: PersonRow }>) {
    if (!membersByGroup.has(m.group_id)) membersByGroup.set(m.group_id, []);
    membersByGroup.get(m.group_id)!.push(toPerson(m.split_people));
  }

  return (groups as GroupRow[]).map((g) => ({
    id: g.id,
    name: g.name,
    members: membersByGroup.get(g.id) ?? [],
    createdAt: g.created_at,
  }));
}

export async function getSplitGroup(id: number): Promise<SplitGroup | null> {
  const sb = await createClient();
  const { data: group, error: gErr } = await sb
    .from("split_groups")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (gErr) throw gErr;
  if (!group) return null;

  const { data: memberships, error: mErr } = await sb
    .from("split_group_members")
    .select("split_people(*)")
    .eq("group_id", id);
  if (mErr) throw mErr;

  const members = ((memberships ?? []) as unknown as Array<{ split_people: PersonRow }>).map((m) =>
    toPerson(m.split_people)
  );

  const g = group as GroupRow;
  return { id: g.id, name: g.name, members, createdAt: g.created_at };
}

export async function createSplitGroup(input: SplitGroupInput): Promise<SplitGroup> {
  const sb = await createClient();
  const self = await ensureSelfPerson();

  const { data: group, error: gErr } = await sb
    .from("split_groups")
    .insert({ name: input.name.trim() })
    .select("*")
    .single();
  if (gErr) throw gErr;

  const g = group as GroupRow;
  const allMemberIds = [...new Set([self.id, ...input.memberIds])];
  const memberships = allMemberIds.map((pid) => ({ group_id: g.id, person_id: pid }));
  const { error: mErr } = await sb.from("split_group_members").insert(memberships);
  if (mErr) throw mErr;

  return (await getSplitGroup(g.id))!;
}

export async function updateSplitGroup(id: number, patch: SplitGroupPatch): Promise<SplitGroup | null> {
  const sb = await createClient();
  if (patch.name) {
    const { error } = await sb
      .from("split_groups")
      .update({ name: patch.name.trim() })
      .eq("id", id);
    if (error) throw error;
  }
  if (patch.memberIds !== undefined) {
    const self = await ensureSelfPerson();
    const allMemberIds = [...new Set([self.id, ...patch.memberIds])];
    await sb.from("split_group_members").delete().eq("group_id", id);
    const memberships = allMemberIds.map((pid) => ({ group_id: id, person_id: pid }));
    const { error } = await sb.from("split_group_members").insert(memberships);
    if (error) throw error;
  }
  return getSplitGroup(id);
}

export async function deleteSplitGroup(id: number): Promise<boolean> {
  const sb = await createClient();
  const { error, count } = await sb
    .from("split_groups")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw error;
  return (count ?? 0) > 0;
}

// ── Split Expenses ────────────────────────────────────────────────────────────

async function enrichExpenses(
  rows: SplitExpenseRow[],
  sb: Awaited<ReturnType<typeof createClient>>
): Promise<SplitExpense[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [payerRes, shareRes, peopleRes] = await Promise.all([
    sb.from("split_payers").select("*").in("split_expense_id", ids),
    sb.from("split_shares").select("*").in("split_expense_id", ids),
    sb.from("split_people").select("*"),
  ]);
  if (payerRes.error) throw payerRes.error;
  if (shareRes.error) throw shareRes.error;
  if (peopleRes.error) throw peopleRes.error;

  const peopleMap = new Map<number, PersonRow>(
    (peopleRes.data as PersonRow[]).map((p) => [p.id, p])
  );

  const payersByExp = new Map<number, SplitPayer[]>();
  for (const p of payerRes.data as PayerRow[]) {
    if (!payersByExp.has(p.split_expense_id)) payersByExp.set(p.split_expense_id, []);
    const person = peopleMap.get(p.person_id);
    payersByExp.get(p.split_expense_id)!.push({
      personId: p.person_id,
      personName: person?.name ?? "Unknown",
      amountPaid: num(p.amount_paid),
    });
  }

  const sharesByExp = new Map<number, SplitShare[]>();
  for (const s of shareRes.data as ShareRow[]) {
    if (!sharesByExp.has(s.split_expense_id)) sharesByExp.set(s.split_expense_id, []);
    const person = peopleMap.get(s.person_id);
    sharesByExp.get(s.split_expense_id)!.push({
      personId: s.person_id,
      personName: person?.name ?? "Unknown",
      shareAmount: num(s.share_amount),
      settled: s.settled,
    });
  }

  return rows.map((r) => ({
    id: r.id,
    groupId: r.group_id,
    description: r.description,
    totalAmount: num(r.total_amount),
    currency: r.currency as CurrencyCode,
    expenseDate: r.expense_date,
    categoryId: r.category_id,
    payers: payersByExp.get(r.id) ?? [],
    shares: sharesByExp.get(r.id) ?? [],
    createdAt: r.created_at,
  }));
}

export async function listSplitExpenses(groupId: number): Promise<SplitExpense[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("split_expenses")
    .select("*")
    .eq("group_id", groupId)
    .order("expense_date", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return enrichExpenses(data as SplitExpenseRow[], sb);
}

export async function getSplitExpense(id: number): Promise<SplitExpense | null> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("split_expenses")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const enriched = await enrichExpenses([data as SplitExpenseRow], sb);
  return enriched[0] ?? null;
}

export async function createSplitExpense(input: SplitExpenseInput): Promise<SplitExpense> {
  const sb = await createClient();

  const { data: expRow, error: expErr } = await sb
    .from("split_expenses")
    .insert({
      group_id: input.groupId,
      description: input.description.trim(),
      total_amount: input.totalAmount,
      currency: input.currency,
      expense_date: input.expenseDate,
      category_id: input.categoryId ?? null,
    })
    .select("*")
    .single();
  if (expErr) throw expErr;

  const splitId = (expRow as SplitExpenseRow).id;

  const [payerErr, shareErr] = await Promise.all([
    sb.from("split_payers").insert(
      input.payers.map((p) => ({
        split_expense_id: splitId,
        person_id: p.personId,
        amount_paid: p.amountPaid,
      }))
    ),
    sb.from("split_shares").insert(
      input.shares.map((s) => ({
        split_expense_id: splitId,
        person_id: s.personId,
        share_amount: s.shareAmount,
      }))
    ),
  ]);
  if (payerErr.error) throw payerErr.error;
  if (shareErr.error) throw shareErr.error;

  // Auto-create the user's personal expense for their share
  const self = await ensureSelfPerson();
  const myShare = input.shares.find((s) => s.personId === self.id);
  if (myShare) {
    await sb.from("expenses").insert({
      description: input.description.trim(),
      amount: myShare.shareAmount,
      currency: input.currency,
      category_id: input.categoryId ?? null,
      expense_date: input.expenseDate,
      split_expense_id: splitId,
    });
  }

  return (await getSplitExpense(splitId))!;
}

export async function updateSplitExpense(
  id: number,
  patch: SplitExpensePatch
): Promise<SplitExpense | null> {
  const sb = await createClient();

  const fields: Record<string, unknown> = {};
  if (patch.description !== undefined) fields.description = patch.description.trim();
  if (patch.totalAmount !== undefined) fields.total_amount = patch.totalAmount;
  if (patch.currency !== undefined) fields.currency = patch.currency;
  if (patch.expenseDate !== undefined) fields.expense_date = patch.expenseDate;
  if (patch.categoryId !== undefined) fields.category_id = patch.categoryId ?? null;

  if (Object.keys(fields).length > 0) {
    const { error } = await sb.from("split_expenses").update(fields).eq("id", id);
    if (error) throw error;
  }

  if (patch.payers) {
    await sb.from("split_payers").delete().eq("split_expense_id", id);
    await sb.from("split_payers").insert(
      patch.payers.map((p) => ({
        split_expense_id: id,
        person_id: p.personId,
        amount_paid: p.amountPaid,
      }))
    );
  }

  if (patch.shares) {
    await sb.from("split_shares").delete().eq("split_expense_id", id);
    await sb.from("split_shares").insert(
      patch.shares.map((s) => ({
        split_expense_id: id,
        person_id: s.personId,
        share_amount: s.shareAmount,
      }))
    );

    // Sync the linked personal expense
    const self = await ensureSelfPerson();
    const myShare = patch.shares.find((s) => s.personId === self.id);
    const { data: existing } = await sb
      .from("expenses")
      .select("id")
      .eq("split_expense_id", id)
      .maybeSingle();

    if (myShare && existing) {
      const updateFields: Record<string, unknown> = { amount: myShare.shareAmount };
      if (patch.currency) updateFields.currency = patch.currency;
      if (patch.expenseDate) updateFields.expense_date = patch.expenseDate;
      if (patch.description) updateFields.description = patch.description.trim();
      if (patch.categoryId !== undefined) updateFields.category_id = patch.categoryId ?? null;
      await sb.from("expenses").update(updateFields).eq("split_expense_id", id);
    } else if (!myShare && existing) {
      await sb.from("expenses").delete().eq("split_expense_id", id);
    }
  }

  return getSplitExpense(id);
}

export async function deleteSplitExpense(id: number): Promise<boolean> {
  const sb = await createClient();
  // Delete linked personal expense first
  await sb.from("expenses").delete().eq("split_expense_id", id);
  const { error, count } = await sb
    .from("split_expenses")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw error;
  return (count ?? 0) > 0;
}

// ── Owed Entries ─────────────────────────────────────────────────────────────

export async function getOwedEntries(): Promise<OwedEntry[]> {
  const sb = await createClient();
  const self = await ensureSelfPerson();

  // All expenses where user is a payer
  const { data: payerRows, error: pErr } = await sb
    .from("split_payers")
    .select("split_expense_id, amount_paid")
    .eq("person_id", self.id);
  if (pErr) throw pErr;
  if (!payerRows || payerRows.length === 0) return [];

  const expenseIds = (payerRows as PayerRow[]).map((p) => p.split_expense_id);

  const [expRes, selfShareRes, otherSharesRes, groupRes, otherPayersRes] = await Promise.all([
    sb.from("split_expenses").select("*").in("id", expenseIds),
    sb.from("split_shares").select("split_expense_id, share_amount").eq("person_id", self.id).in("split_expense_id", expenseIds),
    sb.from("split_shares").select("split_expense_id, person_id, share_amount, settled").in("split_expense_id", expenseIds).neq("person_id", self.id),
    sb.from("split_groups").select("id, name"),
    sb.from("split_payers").select("split_expense_id, person_id, amount_paid").in("split_expense_id", expenseIds).neq("person_id", self.id),
  ]);
  if (expRes.error) throw expRes.error;
  if (selfShareRes.error) throw selfShareRes.error;
  if (otherSharesRes.error) throw otherSharesRes.error;
  if (groupRes.error) throw groupRes.error;

  const expMap = new Map<number, SplitExpenseRow>(
    (expRes.data as SplitExpenseRow[]).map((e) => [e.id, e])
  );
  const selfShareMap = new Map<number, number>(
    (selfShareRes.data as Array<{ split_expense_id: number; share_amount: number | string }>)
      .map((s) => [s.split_expense_id, num(s.share_amount)])
  );
  const groupMap = new Map<number, string>(
    (groupRes.data as Array<{ id: number; name: string }>).map((g) => [g.id, g.name])
  );
  const myPaidMap = new Map<number, number>(
    (payerRows as PayerRow[]).map((p) => [p.split_expense_id, num(p.amount_paid)])
  );

  // Other people's paid amounts: keyed by "expId-personId"
  const otherPaidMap = new Map<string, number>();
  for (const p of (otherPayersRes.data ?? []) as PayerRow[]) {
    otherPaidMap.set(`${p.split_expense_id}-${p.person_id}`, num(p.amount_paid));
  }

  // Group other shares by expense
  const otherSharesByExp = new Map<number, ShareRow[]>();
  for (const s of (otherSharesRes.data ?? []) as ShareRow[]) {
    if (!otherSharesByExp.has(s.split_expense_id)) otherSharesByExp.set(s.split_expense_id, []);
    otherSharesByExp.get(s.split_expense_id)!.push(s);
  }

  // Resolve person names for all debtors
  const debtorIds = [...new Set((otherSharesRes.data as ShareRow[] ?? []).map((s) => s.person_id))];
  const peopleMap = new Map<number, string>();
  if (debtorIds.length > 0) {
    const { data: pplRows } = await sb.from("split_people").select("id, name").in("id", debtorIds);
    for (const p of (pplRows ?? []) as Array<{ id: number; name: string }>) {
      peopleMap.set(p.id, p.name);
    }
  }

  const entries: OwedEntry[] = [];
  for (const expId of expenseIds) {
    const myPaid = myPaidMap.get(expId) ?? 0;
    const myShare = selfShareMap.get(expId) ?? 0;
    if (myPaid - myShare <= 0.005) continue; // user didn't overpay

    const exp = expMap.get(expId);
    if (!exp) continue;

    for (const share of otherSharesByExp.get(expId) ?? []) {
      const theirPaid = otherPaidMap.get(`${expId}-${share.person_id}`) ?? 0;
      const theyOwe = num(share.share_amount) - theirPaid;
      if (theyOwe <= 0.005) continue;

      entries.push({
        splitExpenseId: expId,
        groupId: exp.group_id,
        description: exp.description,
        groupName: groupMap.get(exp.group_id) ?? "Group",
        currency: exp.currency as CurrencyCode,
        owedAmount: Math.round(theyOwe * 100) / 100,
        expenseDate: exp.expense_date,
        settled: share.settled,
        debtorPersonId: share.person_id,
        debtorPersonName: peopleMap.get(share.person_id) ?? "Unknown",
      });
    }
  }

  return entries.sort((a, b) => (a.expenseDate < b.expenseDate ? 1 : -1));
}

export async function getMyDebts(): Promise<DebtEntry[]> {
  const sb = await createClient();
  const self = await ensureSelfPerson();

  const { data: shareRows, error: sErr } = await sb
    .from("split_shares")
    .select("split_expense_id, share_amount")
    .eq("person_id", self.id);
  if (sErr) throw sErr;
  if (!shareRows || shareRows.length === 0) return [];

  const expenseIds = (shareRows as Array<{ split_expense_id: number; share_amount: number | string }>)
    .map((s) => s.split_expense_id);

  const { data: myPayerRows } = await sb
    .from("split_payers")
    .select("split_expense_id, amount_paid")
    .eq("person_id", self.id)
    .in("split_expense_id", expenseIds);

  const myPaidMap = new Map<number, number>(
    ((myPayerRows ?? []) as Array<{ split_expense_id: number; amount_paid: number | string }>)
      .map((p) => [p.split_expense_id, num(p.amount_paid)])
  );

  const debtExpenseIds = (shareRows as Array<{ split_expense_id: number; share_amount: number | string }>)
    .filter((s) => num(s.share_amount) - (myPaidMap.get(s.split_expense_id) ?? 0) > 0.005)
    .map((s) => s.split_expense_id);

  if (debtExpenseIds.length === 0) return [];

  const [expRes, groupRes, otherPayersRes] = await Promise.all([
    sb.from("split_expenses").select("*").in("id", debtExpenseIds),
    sb.from("split_groups").select("id, name"),
    sb.from("split_payers")
      .select("split_expense_id, person_id, amount_paid")
      .in("split_expense_id", debtExpenseIds)
      .neq("person_id", self.id),
  ]);
  if (expRes.error) throw expRes.error;
  if (groupRes.error) throw groupRes.error;

  const expMap = new Map<number, SplitExpenseRow>(
    (expRes.data as SplitExpenseRow[]).map((e) => [e.id, e])
  );
  const groupMap = new Map<number, string>(
    (groupRes.data as Array<{ id: number; name: string }>).map((g) => [g.id, g.name])
  );

  // Largest payer per expense (who I mainly owe)
  const mainPayerAmountByExp = new Map<number, number>();
  const mainPayerByExp = new Map<number, number>();
  for (const p of (otherPayersRes.data ?? []) as PayerRow[]) {
    const paid = num(p.amount_paid);
    const curAmt = mainPayerAmountByExp.get(p.split_expense_id) ?? -1;
    if (paid > curAmt) {
      mainPayerAmountByExp.set(p.split_expense_id, paid);
      mainPayerByExp.set(p.split_expense_id, p.person_id);
    }
  }

  const payerPersonIds = [...new Set(mainPayerByExp.values())];
  const peopleMap = new Map<number, string>();
  if (payerPersonIds.length > 0) {
    const { data: pplRows } = await sb.from("split_people").select("id, name").in("id", payerPersonIds);
    for (const p of (pplRows ?? []) as Array<{ id: number; name: string }>) {
      peopleMap.set(p.id, p.name);
    }
  }

  const shareMap = new Map<number, number>(
    (shareRows as Array<{ split_expense_id: number; share_amount: number | string }>)
      .map((s) => [s.split_expense_id, num(s.share_amount)])
  );

  const entries: DebtEntry[] = [];
  for (const expenseId of debtExpenseIds) {
    const exp = expMap.get(expenseId);
    if (!exp) continue;
    const share = shareMap.get(expenseId) ?? 0;
    const paid = myPaidMap.get(expenseId) ?? 0;
    const debt = share - paid;
    if (debt <= 0.005) continue;

    const payerPersonId = mainPayerByExp.get(expenseId);
    const payerName = payerPersonId ? (peopleMap.get(payerPersonId) ?? "Someone") : "Someone";

    entries.push({
      splitExpenseId: expenseId,
      groupId: exp.group_id,
      description: exp.description,
      groupName: groupMap.get(exp.group_id) ?? "Group",
      payerName,
      payerPersonId: payerPersonId ?? 0,
      currency: exp.currency as CurrencyCode,
      debtAmount: Math.round(debt * 100) / 100,
      expenseDate: exp.expense_date,
    });
  }

  return entries.sort((a, b) => (a.expenseDate < b.expenseDate ? 1 : -1));
}

export async function settleShare(splitExpenseId: number, personId: number): Promise<void> {
  const sb = await createClient();
  const { error } = await sb
    .from("split_shares")
    .update({ settled: true })
    .eq("split_expense_id", splitExpenseId)
    .eq("person_id", personId);
  if (error) throw error;
}
