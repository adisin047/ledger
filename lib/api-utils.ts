import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Verifies the caller has a valid session (cookie-based, web routes only).
 * Returns the user ID on success, or a 401 NextResponse to return immediately.
 *
 * Usage:
 *   const auth = await requireAuth();
 *   if (auth instanceof NextResponse) return auth;
 *   // auth is the user ID string
 */
export async function requireAuth(): Promise<string | NextResponse> {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return user.id;
}

/**
 * Parses and validates a route segment as a positive integer.
 * Returns null if the value is not a valid positive integer.
 */
export function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Shorthand for a generic 500 error response. */
export function internalError(message = "Internal server error"): NextResponse {
  return NextResponse.json({ error: message }, { status: 500 });
}
