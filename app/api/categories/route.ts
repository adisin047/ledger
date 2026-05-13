import { NextResponse } from "next/server";
import { listCategories, createCategory } from "@/lib/queries";
import { categoryInputSchema } from "@/lib/validators";
import { requireAuth, internalError } from "@/lib/api-utils";

export async function GET() {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const categories = await listCategories();
    return NextResponse.json({ categories });
  } catch {
    return internalError("Could not fetch categories");
  }
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = categoryInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const category = await createCategory(parsed.data);
    return NextResponse.json({ category }, { status: 201 });
  } catch {
    return internalError("Could not create category");
  }
}
