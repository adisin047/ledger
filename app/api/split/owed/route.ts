import { NextResponse } from "next/server";
import { getOwedEntries, settleShare } from "@/lib/split-queries";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const entries = await getOwedEntries();
    return NextResponse.json({ entries });
  } catch {
    return internalError("Could not fetch owed entries");
  }
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const splitExpenseId = Number(body?.splitExpenseId);
    const personId = Number(body?.personId);
    if (!Number.isInteger(splitExpenseId) || splitExpenseId <= 0) {
      return NextResponse.json({ error: "Invalid splitExpenseId" }, { status: 400 });
    }
    if (!Number.isInteger(personId) || personId <= 0) {
      return NextResponse.json({ error: "Invalid personId" }, { status: 400 });
    }
    await settleShare(splitExpenseId, personId);
    return NextResponse.json({ ok: true });
  } catch {
    return internalError("Could not settle entry");
  }
}
