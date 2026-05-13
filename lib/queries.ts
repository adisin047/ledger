import { createClient } from "./supabase/server";
import type {
  Category,
  Expense,
  ExpenseFilters,
  MonthlyBudget,
  CurrencyCode,
} from "./types";
import type { CategoryInput, ExpenseInput, BudgetInput } from "./validators";

type CategoryRow = {
  id: number;
  user_id: string;
  name: string;
  limit_amount: number | string | null;
  limit_currency: string | null;
  color: string;
  position: number;
  icon: string | null;
  created_at: string;
};

type ExpenseRow = {
  id: number;
  user_id: string;
  category_id: number | null;
  description: string;
  amount: number | string;
  currency: string;
  expense_date: string;
  created_at: string;
  split_expense_id?: number | null;
  transaction_type: string;
};

type BudgetRow = {
  user_id: string;
  month: string;
  amount: number | string;
  currency: string;
  updated_at: string;
};

function num(v: number | string | null | undefined): number | null {
  if (v == null) return null;
  return typeof v === "number" ? v : parseFloat(v);
}

function toCategory(r: CategoryRow): Category {
  return {
    id: r.id,
    name: r.name,
    limitAmount: num(r.limit_amount),
    limitCurrency: (r.limit_currency as CurrencyCode | null) ?? null,
    color: r.color,
    position: r.position ?? 0,
    icon: r.icon ?? undefined,
    createdAt: r.created_at,
  };
}

function toExpense(r: ExpenseRow): Expense {
  return {
    id: r.id,
    description: r.description,
    amount: num(r.amount)!,
    currency: r.currency as CurrencyCode,
    categoryId: r.category_id,
    expenseDate: r.expense_date,
    createdAt: r.created_at,
    splitExpenseId: r.split_expense_id ?? null,
    transactionType: (r.transaction_type === "credit" ? "credit" : "debit"),
  };
}

function toBudget(r: BudgetRow): MonthlyBudget {
  return {
    month: r.month,
    amount: num(r.amount)!,
    currency: r.currency as CurrencyCode,
  };
}

// === Categories ===

export async function listCategories(): Promise<Category[]> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("categories")
    .select("*")
    .order("position")
    .order("name");
  if (error) throw error;
  return (data as CategoryRow[]).map(toCategory);
}

export async function updateCategoryPositions(
  positions: { id: number; position: number }[]
): Promise<void> {
  const sb = await createClient();
  await Promise.all(
    positions.map(({ id, position }) =>
      sb.from("categories").update({ position }).eq("id", id)
    )
  );
}

export async function getCategoryById(id: number): Promise<Category | null> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("categories")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? toCategory(data as CategoryRow) : null;
}

export async function findCategoryByName(name: string): Promise<Category | null> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("categories")
    .select("*")
    .ilike("name", name.trim())
    .maybeSingle();
  if (error) throw error;
  return data ? toCategory(data as CategoryRow) : null;
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const existing = await findCategoryByName(input.name);
  if (existing) return existing;
  const sb = await createClient();
  const currentCount = (await listCategories()).length;
  const { data, error } = await sb
    .from("categories")
    .insert({
      name: input.name.trim(),
      limit_amount: input.limitAmount ?? null,
      limit_currency: input.limitCurrency ?? null,
      color: input.color ?? pickColor(currentCount),
    })
    .select("*")
    .single();
  if (error) throw error;
  return toCategory(data as CategoryRow);
}

export async function updateCategory(
  id: number,
  patch: Partial<CategoryInput>
): Promise<Category | null> {
  const sb = await createClient();
  const fields: Record<string, unknown> = {};
  if (patch.name !== undefined) fields.name = patch.name.trim();
  if (patch.limitAmount !== undefined) fields.limit_amount = patch.limitAmount;
  if (patch.limitCurrency !== undefined) fields.limit_currency = patch.limitCurrency ?? null;
  if (patch.color !== undefined) fields.color = patch.color;
  if (Object.keys(fields).length === 0) return getCategoryById(id);
  const { data, error } = await sb
    .from("categories")
    .update(fields)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data ? toCategory(data as CategoryRow) : null;
}

export async function deleteCategory(id: number): Promise<boolean> {
  const sb = await createClient();
  const { error, count } = await sb
    .from("categories")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw error;
  return (count ?? 0) > 0;
}

// === Expenses ===

export async function listExpenses(filters: ExpenseFilters = {}): Promise<Expense[]> {
  const sb = await createClient();
  let q = sb.from("expenses").select("*");
  if (filters.categoryIds?.length) q = q.in("category_id", filters.categoryIds);
  if (filters.from) q = q.gte("expense_date", filters.from);
  if (filters.to) q = q.lte("expense_date", filters.to);
  if (filters.currency) q = q.eq("currency", filters.currency);
  if (filters.minAmount != null) q = q.gte("amount", filters.minAmount);
  if (filters.maxAmount != null) q = q.lte("amount", filters.maxAmount);
  q = q.order("expense_date", { ascending: false }).order("id", { ascending: false });
  if (filters.limit != null) q = q.limit(filters.limit);
  const { data, error } = await q;
  if (error) throw error;
  return (data as ExpenseRow[]).map(toExpense);
}

export async function getExpenseById(id: number): Promise<Expense | null> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("expenses")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? toExpense(data as ExpenseRow) : null;
}

export async function createExpense(input: ExpenseInput): Promise<Expense> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("expenses")
    .insert({
      description: input.description.trim(),
      amount: input.amount,
      currency: input.currency,
      category_id: input.categoryId,
      expense_date: input.expenseDate,
    })
    .select("*")
    .single();
  if (error) throw error;
  return toExpense(data as ExpenseRow);
}

export async function updateExpense(
  id: number,
  patch: Partial<ExpenseInput>
): Promise<Expense | null> {
  const sb = await createClient();
  const fields: Record<string, unknown> = {};
  if (patch.description !== undefined) fields.description = patch.description.trim();
  if (patch.amount !== undefined) fields.amount = patch.amount;
  if (patch.currency !== undefined) fields.currency = patch.currency;
  if (patch.categoryId !== undefined) fields.category_id = patch.categoryId;
  if (patch.expenseDate !== undefined) fields.expense_date = patch.expenseDate;
  if (Object.keys(fields).length === 0) return getExpenseById(id);
  const { data, error } = await sb
    .from("expenses")
    .update(fields)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data ? toExpense(data as ExpenseRow) : null;
}

export async function deleteExpense(id: number): Promise<boolean> {
  const sb = await createClient();
  const { error, count } = await sb
    .from("expenses")
    .delete({ count: "exact" })
    .eq("id", id);
  if (error) throw error;
  return (count ?? 0) > 0;
}

export async function bulkCreateExpenses(
  rows: Array<Omit<ExpenseInput, "categoryId"> & { categoryName: string; transactionType?: "debit" | "credit" }>
): Promise<{ created: number; newCategories: number }> {
  const sb = await createClient();
  const existing = await listCategories();
  const byLower = new Map(existing.map((c) => [c.name.toLowerCase(), c]));
  let newCategories = 0;

  const expenseInserts: Array<Record<string, unknown>> = [];

  for (const row of rows) {
    const catName = row.categoryName.trim();
    let cat = byLower.get(catName.toLowerCase());
    if (!cat) {
      const { data, error } = await sb
        .from("categories")
        .insert({
          name: catName,
          color: pickColor(existing.length + newCategories),
        })
        .select("*")
        .single();
      if (error) throw error;
      cat = toCategory(data as CategoryRow);
      byLower.set(catName.toLowerCase(), cat);
      newCategories++;
    }
    expenseInserts.push({
      description: row.description.trim(),
      amount: row.amount,
      currency: row.currency,
      category_id: cat.id,
      expense_date: row.expenseDate,
      transaction_type: row.transactionType ?? "debit",
    });
  }

  if (expenseInserts.length > 0) {
    const { error } = await sb.from("expenses").insert(expenseInserts);
    if (error) throw error;
  }

  return { created: rows.length, newCategories };
}

// === Budgets ===

export async function getBudget(month: string): Promise<MonthlyBudget | null> {
  const sb = await createClient();
  const { data, error } = await sb
    .from("budgets")
    .select("*")
    .eq("month", month)
    .maybeSingle();
  if (error) throw error;
  return data ? toBudget(data as BudgetRow) : null;
}

export async function upsertBudget(input: BudgetInput): Promise<MonthlyBudget> {
  const sb = await createClient();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  const { data, error } = await sb
    .from("budgets")
    .upsert(
      {
        user_id: user.id,
        month: input.month,
        amount: input.amount,
        currency: input.currency,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,month" }
    )
    .select("*")
    .single();
  if (error) throw error;
  return toBudget(data as BudgetRow);
}

const PALETTE = [
  "#f97316", "#06b6d4", "#a855f7", "#ec4899",
  "#eab308", "#10b981", "#ef4444", "#3b82f6",
  "#f472b6", "#84cc16", "#14b8a6", "#c9a96a",
];

function pickColor(index: number): string {
  return PALETTE[index % PALETTE.length];
}
