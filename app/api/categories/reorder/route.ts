import { NextResponse } from "next/server";
import { z } from "zod";
import { updateCategoryPositions } from "@/lib/queries";
import { requireAuth, internalError } from "@/lib/api-utils";

const schema = z.object({
  positions: z.array(
    z.object({ id: z.number().int().positive(), position: z.number().int().min(0) })
  ).min(1),
});

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    await updateCategoryPositions(parsed.data.positions);
    return NextResponse.json({ ok: true });
  } catch {
    return internalError("Could not reorder categories");
  }
}
