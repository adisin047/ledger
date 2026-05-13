import { NextResponse } from "next/server";
import { z } from "zod";
import { bulkCreateExpenses } from "@/lib/queries";
import { currencyEnum } from "@/lib/validators";
import { requireAuth, internalError } from "@/lib/api-utils";

const rowSchema = z.object({
  description: z.string().trim().min(1).max(200),
  amount: z.number().positive().finite(),
  currency: currencyEnum,
  category: z.string().trim().min(1).max(60),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  transactionType: z.enum(["debit", "credit"]).optional().default("debit"),
});

const bodySchema = z.object({ rows: z.array(rowSchema).min(1).max(5000) });

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const prepared = parsed.data.rows.map((r) => ({
      description: r.description,
      amount: r.amount,
      currency: r.currency,
      expenseDate: r.date,
      categoryName: r.category,
      transactionType: r.transactionType,
    }));
    const result = await bulkCreateExpenses(prepared);
    return NextResponse.json(result);
  } catch {
    return internalError("Import failed");
  }
}
