import { NextResponse } from "next/server";
import { listSplitExpenses, createSplitExpense } from "@/lib/split-queries";
import { splitExpenseInputSchema } from "@/lib/validators";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const groupId = Number(url.searchParams.get("groupId"));
    if (!Number.isInteger(groupId) || groupId <= 0) {
      return NextResponse.json({ error: "groupId required" }, { status: 400 });
    }
    const expenses = await listSplitExpenses(groupId);
    return NextResponse.json({ expenses });
  } catch {
    return internalError("Could not fetch split expenses");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = splitExpenseInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const expense = await createSplitExpense(parsed.data);
    return NextResponse.json({ expense }, { status: 201 });
  } catch {
    return internalError("Could not create split expense");
  }
}
