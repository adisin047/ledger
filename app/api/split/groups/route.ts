import { NextResponse } from "next/server";
import { listSplitGroups, createSplitGroup } from "@/lib/split-queries";
import { splitGroupInputSchema } from "@/lib/validators";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const groups = await listSplitGroups();
    return NextResponse.json({ groups });
  } catch {
    return internalError("Could not fetch groups");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = splitGroupInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const group = await createSplitGroup(parsed.data);
    return NextResponse.json({ group }, { status: 201 });
  } catch {
    return internalError("Could not create group");
  }
}
