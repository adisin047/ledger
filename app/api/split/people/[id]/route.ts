import { NextResponse } from "next/server";
import { deleteSplitPerson } from "@/lib/split-queries";
import { requireAuth, parseId, internalError } from "@/lib/api-utils";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const ok = await deleteSplitPerson(numId);
    if (!ok) return NextResponse.json({ error: "Not found or is self" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return internalError("Could not delete person");
  }
}
