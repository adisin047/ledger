import { createClient } from "@supabase/supabase-js";

/**
 * Creates a Supabase client authenticated via a bearer token from the mobile app.
 * Unlike the cookie-based server client, this works with the JWT the mobile app
 * already has in SecureStore. RLS and auth.uid() function correctly because
 * Supabase reads the Authorization header on every request.
 */
export function createMobileClient(bearerToken: string) {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: {
        headers: { Authorization: `Bearer ${bearerToken}` },
      },
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}
