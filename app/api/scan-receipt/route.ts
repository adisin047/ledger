import { NextResponse } from "next/server";
import { createMobileClient } from "@/lib/supabase/mobile";

const DAILY_LIMIT = 20;
const GEMINI_MODEL = "gemini-2.0-flash";
const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // 20 MB decoded

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

export const maxDuration = 30;

export async function POST(req: Request) {
  // ── 1. Authenticate ────────────────────────────────────────────────────────
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = authHeader.slice(7);
  const supabase = createMobileClient(token);

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Rate limit ──────────────────────────────────────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const { data: usageRow } = await supabase
    .from("scan_usage")
    .select("count")
    .eq("user_id", user.id)
    .eq("scan_date", today)
    .maybeSingle();

  const currentCount: number = (usageRow as { count: number } | null)?.count ?? 0;
  if (currentCount >= DAILY_LIMIT) {
    return NextResponse.json(
      { error: `Daily scan limit reached (${DAILY_LIMIT}/day). Resets at midnight.` },
      { status: 429 }
    );
  }

  // ── 3. Validate request body ───────────────────────────────────────────────
  const body = await req.json().catch(() => null);
  if (!body?.image || typeof body.image !== "string") {
    return NextResponse.json({ error: "Missing image data" }, { status: 400 });
  }

  const rawMime: unknown = body.mimeType;
  const mimeType: string =
    typeof rawMime === "string" && ALLOWED_MIME_TYPES.has(rawMime.toLowerCase())
      ? rawMime.toLowerCase()
      : "image/jpeg";

  // Validate decoded image size
  const imageBytes = Buffer.byteLength(body.image, "base64");
  if (imageBytes > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Image too large (max 20 MB)" }, { status: 413 });
  }

  // ── 4. Increment usage BEFORE calling Gemini ──────────────────────────────
  await supabase.from("scan_usage").upsert(
    { user_id: user.id, scan_date: today, count: currentCount + 1 },
    { onConflict: "user_id,scan_date" }
  );

  // ── 5. Call Gemini ─────────────────────────────────────────────────────────
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Receipt scanning is not configured on this server." },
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
            { inline_data: { mime_type: mimeType, data: body.image } },
            {
              text: `Extract all purchased items from this receipt. Return ONLY a JSON object (no markdown, no explanation) with this exact shape:
{
  "merchant": "store name or null",
  "date": "YYYY-MM-DD or null",
  "currency": "ISO 4217 code e.g. AUD USD INR",
  "items": [
    { "description": "item name", "amount": 12.50 }
  ]
}
List every individual item. Do NOT include subtotals, grand totals, taxes, tips, or service charges as separate items. If the receipt only shows a total with no line items, include it as a single item with the merchant name as description. Amounts must be positive numbers.`,
            },
          ],
        }],
      }),
    }
  );

  if (!geminiRes.ok) {
    return NextResponse.json(
      { error: "Scan service unavailable. Please try again." },
      { status: 502 }
    );
  }

  // ── 6. Parse and return ────────────────────────────────────────────────────
  const data = await geminiRes.json();
  const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const cleaned = text.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();

  let parsed: Record<string, unknown>;
  try {
    const raw = JSON.parse(cleaned);
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error();
    parsed = raw as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Could not read receipt data. Try a clearer, well-lit photo." },
      { status: 422 }
    );
  }

  const currency = String(parsed.currency ?? "AUD").toUpperCase();
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items = rawItems
    .filter((it): it is Record<string, unknown> => typeof it === "object" && it !== null)
    .map((it, i) => ({
      id: `scan-${Date.now()}-${i}`,
      description: String(it.description ?? "").trim(),
      amount: Math.abs(Number(it.amount ?? 0)),
      currency,
    }))
    .filter((it) => it.description.length > 0 && it.amount > 0);

  return NextResponse.json({
    merchant: parsed.merchant ? String(parsed.merchant).trim() : null,
    date: parsed.date ? String(parsed.date).slice(0, 10) : null,
    currency,
    items,
  });
}
