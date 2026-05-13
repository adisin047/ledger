import { NextResponse } from "next/server";
import { listSplitPeople, createSplitPerson } from "@/lib/split-queries";
import { splitPersonInputSchema } from "@/lib/validators";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const people = await listSplitPeople();
    return NextResponse.json({ people });
  } catch {
    return internalError("Could not fetch people");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = splitPersonInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const person = await createSplitPerson(parsed.data);
    return NextResponse.json({ person }, { status: 201 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : "Could not create person";
    if (msg.includes("already exists")) {
      return NextResponse.json({ error: msg }, { status: 409 });
    }
    return internalError(msg);
  }
}
