import { NextResponse } from "next/server";
import { getBudget, upsertBudget } from "@/lib/queries";
import { budgetInputSchema } from "@/lib/validators";
import { currentMonth } from "@/lib/utils";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const month = url.searchParams.get("month") ?? currentMonth();
    const budget = await getBudget(month);
    return NextResponse.json({ month, budget });
  } catch {
    return internalError("Could not fetch budget");
  }
}

export async function PUT(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = budgetInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const budget = await upsertBudget(parsed.data);
    return NextResponse.json({ budget });
  } catch {
    return internalError("Could not save budget");
  }
}
