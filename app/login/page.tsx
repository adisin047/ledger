"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setError(error.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center px-6">
      <div className="glow-blob" style={{ top: "-120px", left: "-120px", width: "520px", height: "520px" }} />
      <div className="glow-blob" style={{ bottom: "-160px", right: "-160px", width: "620px", height: "620px", animationDelay: "-6s" }} />

      <div className="lens p-10 md:p-14 w-full max-w-md relative z-10">
        <div className="sec-label mb-5">
          SEC_00 <span className="muted">// ACCESS_GRANT</span>
        </div>
        <h1 className="font-display text-4xl md:text-5xl font-light tracking-tighter uppercase leading-[0.95] mb-4">
          Ledger
          <br />
          <span className="text-on-surfaceVariant">Access</span>
        </h1>
        <p className="text-on-surfaceVariant text-sm mb-10 max-w-sm">
          Sign in to sync your entries across devices. No passwords — just your Google account.
        </p>

        <button
          onClick={handleSignIn}
          disabled={loading}
          className="btn-primary w-full justify-center disabled:opacity-50"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="currentColor"
              d="M21.35 11.1h-9.17v2.98h5.27c-.24 1.48-1.74 4.34-5.27 4.34-3.17 0-5.76-2.62-5.76-5.84s2.59-5.84 5.76-5.84c1.8 0 3.02.77 3.72 1.43l2.54-2.44C16.93 4.16 14.75 3.2 12.18 3.2 7.17 3.2 3.1 7.26 3.1 12.28s4.07 9.08 9.08 9.08c5.24 0 8.72-3.69 8.72-8.88 0-.6-.07-1.05-.15-1.38z"
            />
          </svg>
          {loading ? "Redirecting…" : "Continue with Google"}
        </button>

        {error && (
          <p className="mt-5 text-sm text-red-400">{error}</p>
        )}

        <div className="mt-10 pt-6 border-t border-white/[0.06]">
          <p className="text-[10px] font-display tracking-[0.2em] uppercase text-on-surfaceDim">
            // ENCRYPTED · LOCAL-FIRST · NO PASSWORDS
          </p>
        </div>
      </div>
    </div>
  );
}
