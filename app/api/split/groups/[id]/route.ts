import { NextResponse } from "next/server";
import { getSplitGroup, updateSplitGroup, deleteSplitGroup } from "@/lib/split-queries";
import { splitGroupPatchSchema } from "@/lib/validators";
import { requireAuth, parseId, internalError } from "@/lib/api-utils";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const group = await getSplitGroup(numId);
    if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ group });
  } catch {
    return internalError("Could not fetch group");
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
    const parsed = splitGroupPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const group = await updateSplitGroup(numId, parsed.data);
    if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ group });
  } catch {
    return internalError("Could not update group");
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const numId = parseId(id);
  if (!numId) return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  try {
    const ok = await deleteSplitGroup(numId);
    if (!ok) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch {
    return internalError("Could not delete group");
  }
}
