import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { ImportRow, ImportError } from "@/lib/types";

const PDF_DAILY_LIMIT = 5;
const GEMINI_MODEL = "gemini-2.0-flash";

export const maxDuration = 60;

export async function POST(req: Request) {
  // ── 1. Auth ────────────────────────────────────────────────────────────────
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Rate limit (5 PDF parses / user / day) ──────────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const { data: usage } = await supabase
    .from("pdf_parse_usage")
    .select("count")
    .eq("user_id", user.id)
    .eq("parse_date", today)
    .maybeSingle();

  const currentCount: number = (usage as { count: number } | null)?.count ?? 0;
  if (currentCount >= PDF_DAILY_LIMIT) {
    return NextResponse.json(
      { error: `Daily PDF parse limit reached (${PDF_DAILY_LIMIT}/day). Resets at midnight.` },
      { status: 429 }
    );
  }

  // ── 3. Parse multipart form ────────────────────────────────────────────────
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data" }, { status: 400 });
  }

  const file = formData.get("file") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }
  if (file.type !== "application/pdf") {
    return NextResponse.json({ error: "File must be a PDF" }, { status: 400 });
  }
  if (file.size > 20 * 1024 * 1024) {
    return NextResponse.json({ error: "PDF must be under 20 MB" }, { status: 400 });
  }

  // ── 4. Increment usage BEFORE calling Gemini ───────────────────────────────
  await supabase.from("pdf_parse_usage").upsert(
    { user_id: user.id, parse_date: today, count: currentCount + 1 },
    { onConflict: "user_id,parse_date" }
  );

  // ── 5. Convert PDF to base64 ───────────────────────────────────────────────
  const buffer = await file.arrayBuffer();
  const base64 = Buffer.from(buffer).toString("base64");

  // ── 6. Call Gemini ─────────────────────────────────────────────────────────
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "PDF parsing is not configured on this server." },
      { status: 503 }
    );
  }

  const geminiRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{
          parts: [
            { inline_data: { mime_type: "application/pdf", data: base64 } },
            {
              text: `Extract every cleared/posted transaction from this bank statement. Return ONLY a raw JSON array with no markdown, no explanation, no extra text:
[{"date":"YYYY-MM-DD","description":"exact description as printed","amount":123.45,"type":"debit","currency":"AUD"}]

Rules:
- Include ALL transactions across ALL pages of the document
- SKIP: any row labelled "Opening Balance", "Closing Balance", "PENDING", "HOLD", or similar non-transaction rows
- amount is always a POSITIVE number regardless of direction
- type is "debit" when money goes OUT of the account, "credit" when money comes IN
- Normalize all dates to YYYY-MM-DD format
- If currency is not shown, default to "AUD"
- description must be the full transaction description as printed on the statement
- If a row has both a debit column and a credit column, use whichever has a value to determine type`,
            },
          ],
        }],
      }),
    }
  );

  if (!geminiRes.ok) {
    return NextResponse.json(
      { error: "PDF parsing service unavailable. Please try again." },
      { status: 502 }
    );
  }

  // ── 7. Parse Gemini response ───────────────────────────────────────────────
  const geminiData = await geminiRes.json();
  const rawText: string = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = rawText.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  let rows: any[];
  try {
    const parsed = JSON.parse(cleaned);
    rows = Array.isArray(parsed) ? parsed : [];
  } catch {
    return NextResponse.json(
      { error: "Could not extract transactions from this PDF. The document may not be a standard bank statement." },
      { status: 422 }
    );
  }

  // ── 8. Validate and normalise each row ────────────────────────────────────
  const valid: ImportRow[] = [];
  const errors: ImportError[] = [];

  rows.forEach((row: any, i: number) => {
    const rowNum = i + 1;
    const desc = String(row.description ?? "").trim();
    const amount = Math.abs(Number(row.amount ?? 0));
    const type = String(row.type ?? "debit").toLowerCase();
    const currency = String(row.currency ?? "AUD").toUpperCase();
    const date = String(row.date ?? "").slice(0, 10);

    if (!desc) { errors.push({ row: rowNum, reason: "Missing description" }); return; }
    if (!amount || !isFinite(amount) || amount <= 0) { errors.push({ row: rowNum, reason: "Invalid amount" }); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { errors.push({ row: rowNum, reason: `Invalid date: ${row.date}` }); return; }

    valid.push({
      description: desc,
      amount,
      currency: currency as ImportRow["currency"],
      category: "Other",
      date,
      transactionType: type === "credit" ? "credit" : "debit",
    });
  });

  return NextResponse.json({ valid, errors });
}
