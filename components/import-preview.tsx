"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import type { ImportResult } from "@/lib/types";
import { formatAmount } from "@/lib/currency";
import { Icon } from "@/components/icon";

type Props = {
  filename: string;
  result: ImportResult;
  onDone: (created: number, newCategories: number) => void;
  onReset: () => void;
};

export function ImportPreview({ filename, result, onDone, onReset }: Props) {
  const [importing, setImporting] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  async function handleImport() {
    if (result.valid.length === 0) return;
    setImporting(true);
    setApiError(null);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: result.valid }),
      });
      if (!res.ok) {
        setApiError("Import failed — please review your rows and try again.");
        return;
      }
      const d = (await res.json()) as { created: number; newCategories: number };
      onDone(d.created, d.newCategories);
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="lens p-7 flex items-center justify-between gap-6 flex-wrap">
        <div>
          <div className="sec-label mb-2">
            <span className="muted">//</span> FILE
          </div>
          <div className="font-display font-medium text-on-surface">{filename}</div>
          <div className="text-sm text-on-surfaceVariant mt-2">
            <span className="text-success">{result.valid.length} valid</span>
            {result.errors.length > 0 && (
              <>
                <span className="mx-2 text-on-surfaceDim">·</span>
                <span className="text-danger">
                  {result.errors.length} error
                  {result.errors.length > 1 ? "s" : ""}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={onReset} className="btn-secondary">
            Start over
          </button>
          <button
            onClick={handleImport}
            disabled={result.valid.length === 0 || importing}
            className="btn-primary"
          >
            {importing ? (
              <Icon as={Loader2} className="h-4 w-4 animate-spin" />
            ) : null}
            Import {result.valid.length} expense
            {result.valid.length === 1 ? "" : "s"}
          </button>
        </div>
      </div>

      {apiError && (
        <div
          className="p-4 text-danger text-sm rounded-lg"
          style={{
            outline: "1px solid rgba(239,68,68,0.30)",
            background: "rgba(239,68,68,0.05)",
          }}
        >
          {apiError}
        </div>
      )}

      {result.errors.length > 0 && (
        <div>
          <header className="flex items-center gap-3 px-6 py-4 bg-surface-containerLow rounded-t-lg">
            <Icon as={AlertTriangle} className="h-4 w-4 text-warning" />
            <div className="font-display text-sm uppercase tracking-[0.12em] text-on-surface">
              Rows with problems
            </div>
          </header>
          <ul className="surface rounded-t-none">
            {result.errors.map((e) => (
              <li
                key={e.row}
                className="flex items-center gap-5 px-6 py-4 text-sm"
              >
                <span className="chip-danger h-6 px-2 text-[10px] amount-mono">
                  row {e.row}
                </span>
                <span className="text-on-surfaceVariant">{e.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.valid.length > 0 && (
        <div>
          <header className="flex items-center gap-3 px-6 py-4 bg-surface-containerLow rounded-t-lg">
            <Icon as={CheckCircle2} className="h-4 w-4 text-success" />
            <div className="font-display text-sm uppercase tracking-[0.12em] text-on-surface">
              Ready to import
            </div>
          </header>
          <div className="max-h-[480px] overflow-y-auto surface rounded-t-none">
            <table className="w-full text-sm border-separate border-spacing-0">
              <thead className="sticky top-0 bg-surface-containerLow/95 backdrop-blur-sm">
                <tr className="text-left text-[10px] font-display uppercase tracking-[0.14em] text-on-surfaceDim">
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Description</th>
                  <th className="px-6 py-3 font-medium">Category</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {result.valid.map((r, i) => (
                  <tr
                    key={i}
                    style={{
                      background:
                        i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.02)",
                    }}
                  >
                    <td className="px-6 py-3 text-on-surfaceVariant amount-mono">
                      {r.date}
                    </td>
                    <td className="px-6 py-3 truncate max-w-[320px] text-on-surface">
                      {r.description}
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="chip-info text-xs">{r.category}</span>
                        {r.transactionType === "credit" && (
                          <span className="chip text-[10px] px-2 h-5" style={{ background: "rgba(16,185,129,0.12)", color: "#10b981", outline: "1px solid rgba(16,185,129,0.25)" }}>CREDIT</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-3 text-right amount-mono" style={{ color: r.transactionType === "credit" ? "#10b981" : undefined }}>
                      {r.transactionType === "credit" ? "+" : ""}{formatAmount(r.amount, r.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
