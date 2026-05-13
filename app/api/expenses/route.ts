import { NextResponse } from "next/server";
import { listExpenses, createExpense } from "@/lib/queries";
import { expenseInputSchema } from "@/lib/validators";
import { isCurrencyCode } from "@/lib/currency";
import { requireAuth, internalError } from "@/lib/api-utils";
import type { ExpenseFilters, CurrencyCode } from "@/lib/types";

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const filters: ExpenseFilters = {};

    const cat = url.searchParams.get("categoryIds");
    if (cat) {
      filters.categoryIds = cat
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
    }

    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const min = url.searchParams.get("min");
    const max = url.searchParams.get("max");
    const currency = url.searchParams.get("currency");
    const limitParam = url.searchParams.get("limit");

    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) filters.from = from;
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) filters.to = to;
    if (min && isFinite(Number(min)) && Number(min) >= 0) filters.minAmount = Number(min);
    if (max && isFinite(Number(max)) && Number(max) >= 0) filters.maxAmount = Number(max);
    if (currency && isCurrencyCode(currency)) filters.currency = currency as CurrencyCode;
    if (limitParam && Number.isInteger(Number(limitParam)) && Number(limitParam) > 0) {
      filters.limit = Number(limitParam);
    }

    const expenses = await listExpenses(filters);
    return NextResponse.json({ expenses });
  } catch {
    return internalError("Could not fetch expenses");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = expenseInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const expense = await createExpense(parsed.data);
    return NextResponse.json({ expense }, { status: 201 });
  } catch {
    return internalError("Could not create expense");
  }
}
