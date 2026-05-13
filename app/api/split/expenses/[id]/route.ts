import { NextResponse } from "next/server";
import { getSplitExpense, updateSplitExpense, deleteSplitExpense } from "@/lib/split-queries";
import { splitExpensePatchSchema } from "@/lib/validators";
import { requireAuth, parseId, internalError } from "@/lib/api-utils";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const expense = await getSplitExpense(numId);
    if (!expense) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ expense });
  } catch {
    return internalError("Could not fetch split expense");
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const body = await req.json().catch(() => null);
    const parsed = splitExpensePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const expense = await updateSplitExpense(numId, parsed.data);
    if (!expense) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ expense });
  } catch {
    return internalError("Could not update split expense");
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const ok = await deleteSplitExpense(numId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return internalError("Could not delete split expense");
  }
}
