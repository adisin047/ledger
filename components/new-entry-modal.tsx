"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ExpenseForm } from "@/components/expense-form";

export function NewEntryModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  function handleSaved() {
    onClose();
    router.refresh();
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center px-4"
      style={{ background: "rgba(5,5,5,0.82)", backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <div
        className="relative z-10 w-full max-w-[680px] lens-modal p-10 md:p-14 scanlines-overlay max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="mb-10">
          <div className="sec-label mb-3">
            TXN_INIT <span className="muted">// NEW_ENTRY</span>
          </div>
          <h1 className="font-display text-5xl md:text-6xl leading-none tracking-tighter font-light uppercase">
            Record
            <br />
            <span className="text-on-surfaceVariant">Data</span>
          </h1>
          <p className="text-on-surfaceVariant mt-5 text-sm max-w-md">
            Initialize a new ledger entry. Create a new category inline if you need one.
          </p>
        </header>
        <ExpenseForm onSaved={handleSaved} onCancel={onClose} />
      </div>
    </div>
  );
}
