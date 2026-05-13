import { NextResponse } from "next/server";
import { getMyDebts } from "@/lib/split-queries";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const entries = await getMyDebts();
    return NextResponse.json({ entries });
  } catch {
    return internalError("Could not fetch debts");
  }
}
