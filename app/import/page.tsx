"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { ImportDropzone } from "@/components/import-dropzone";
import { ImportPreview } from "@/components/import-preview";
import { Icon } from "@/components/icon";
import type { ImportResult } from "@/lib/types";

type Stage =
  | { kind: "idle" }
  | { kind: "preview"; filename: string; result: ImportResult }
  | { kind: "done"; created: number; newCategories: number };

type Tab = "sheet" | "pdf";

async function parsePdf(file: File): Promise<ImportResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch("/api/import/parse-pdf", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data as ImportResult;
}

export default function ImportPage() {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [tab, setTab] = useState<Tab>("sheet");
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  function handleTabChange(t: Tab) {
    setTab(t);
    setStage({ kind: "idle" });
    setPdfError(null);
  }

  async function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfError(null);
    setPdfLoading(true);
    try {
      const result = await parsePdf(file);
      if (result.valid.length === 0 && result.errors.length === 0) {
        setPdfError("No transactions found in this PDF. Make sure it's a bank statement.");
        return;
      }
      setStage({ kind: "preview", filename: file.name, result });
    } catch (err: any) {
      setPdfError(err.message ?? "Failed to parse PDF. Please try again.");
    } finally {
      setPdfLoading(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-10">
      <header className="pb-10 border-b border-white/[0.06]">
        <div className="sec-label mb-5">
          SEC_04 <span className="muted">// DATA_INGEST</span>
        </div>
        <h1 className="font-display text-[3.5rem] md:text-[5rem] leading-[0.95] tracking-tighter font-light uppercase">
          Data
          <br />
          <span className="text-on-surfaceVariant">Stream</span>
        </h1>
        <p className="text-on-surfaceVariant mt-5 text-sm max-w-xl">
          Import from a spreadsheet or let AI extract transactions directly from any bank statement PDF.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[7fr_3fr] gap-10">
        <div className="space-y-6">
          {/* Tab switcher — only shown in idle state */}
          {stage.kind === "idle" && (
            <div className="flex gap-1 p-1 rounded-xl w-fit" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
              {(["sheet", "pdf"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => handleTabChange(t)}
                  className="btn-tertiary capitalize"
                  data-active={tab === t}
                >
                  {t === "sheet" ? "Spreadsheet (CSV / XLSX)" : "Bank Statement (PDF)"}
                </button>
              ))}
            </div>
          )}

          {stage.kind === "idle" && tab === "sheet" && (
            <ImportDropzone
              onParsed={(filename, result) =>
                setStage({ kind: "preview", filename, result })
              }
            />
          )}

          {stage.kind === "idle" && tab === "pdf" && (
            <div className="lens p-10 flex flex-col items-center gap-6 text-center">
              <div className="space-y-2">
                <div className="sec-label"><span className="muted">//</span> ANY BANK · ANY FORMAT</div>
                <p className="text-on-surfaceVariant text-sm max-w-md">
                  Upload any bank statement PDF — CBA, ANZ, Westpac, NAB, or any other bank.
                  AI reads the document and extracts all cleared transactions automatically.
                  No specific format required.
                </p>
              </div>

              <label className="btn-pill cursor-pointer">
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={handlePdfUpload}
                  disabled={pdfLoading}
                />
                {pdfLoading ? "Reading statement…" : "Upload Bank Statement PDF"}
              </label>

              {pdfLoading && (
                <p className="text-on-surfaceVariant text-xs animate-pulse">
                  Extracting transactions — this may take 10–20 seconds for long statements…
                </p>
              )}

              {pdfError && (
                <p className="text-sm" style={{ color: "#ef4444" }}>{pdfError}</p>
              )}

              <p className="text-xs text-on-surfaceDim">
                Max 20 MB · Up to 5 statements per day · Transactions default to the "Other" category — reassign after import
              </p>
            </div>
          )}

          {stage.kind === "preview" && (
            <ImportPreview
              filename={stage.filename}
              result={stage.result}
              onReset={() => setStage({ kind: "idle" })}
              onDone={(created, newCategories) =>
                setStage({ kind: "done", created, newCategories })
              }
            />
          )}

          {stage.kind === "done" && (
            <div className="lens p-12 text-center space-y-5">
              <div className="h-14 w-14 rounded-lg grid place-items-center mx-auto bg-success/15" style={{ outline: "1px solid rgba(16,185,129,0.30)" }}>
                <Icon as={CheckCircle2} className="h-7 w-7 text-success" />
              </div>
              <div>
                <div className="sec-label mb-2">
                  <span className="muted">//</span> IMPORT COMPLETE
                </div>
                <div className="font-display text-2xl font-semibold">
                  Added {stage.created} expense{stage.created === 1 ? "" : "s"}
                </div>
                {stage.newCategories > 0 && (
                  <div className="text-on-surfaceVariant text-sm mt-2">
                    + {stage.newCategories} new categor{stage.newCategories === 1 ? "y" : "ies"}
                  </div>
                )}
              </div>
              <div className="flex items-center justify-center gap-4 pt-2">
                <button
                  onClick={() => setStage({ kind: "idle" })}
                  className="btn-secondary"
                >
                  Import another
                </button>
                <Link href="/expenses" className="btn-primary">
                  View expenses <Icon as={ArrowRight} className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>

        <aside className="space-y-8 h-fit lg:sticky lg:top-8">
          {/* Sheet format reference */}
          <div className="lens p-8">
            <div className="sec-label mb-3">
              <span className="muted">//</span> SHEET FORMAT
            </div>
            <h2 className="font-display text-lg font-semibold mb-4">
              Spreadsheet columns
            </h2>
            <p className="text-sm text-on-surfaceVariant mb-6">
              First row must be a header. Column order doesn&apos;t matter; names are
              case-insensitive.
            </p>

            <div className="space-y-4 text-sm">
              <Row name="Description" example="Lunch at cafe" note="Text. Required." />
              <Row name="Amount"      example="450" note="Positive number. Required." />
              <Row name="Currency"    example="AUD, INR, USD…" note="ISO code. Required." />
              <Row name="Category"    example="Food" note="Auto-created if new." />
              <Row name="Date"        example="2026-04-15" note="YYYY-MM-DD or Excel date cell." />
            </div>

            <ul className="text-xs text-on-surfaceVariant space-y-2.5 list-disc pl-5 mt-6">
              <li>Blank rows are skipped.</li>
              <li>Invalid rows are reported; valid ones still import.</li>
              <li>Unknown currencies are rejected.</li>
              <li>New categories are created automatically.</li>
            </ul>
          </div>

          {/* PDF info */}
          <div className="lens p-8">
            <div className="sec-label mb-3">
              <span className="muted">//</span> PDF IMPORT
            </div>
            <h2 className="font-display text-lg font-semibold mb-4">
              Bank statement PDF
            </h2>
            <ul className="text-xs text-on-surfaceVariant space-y-2.5 list-disc pl-5">
              <li>Any bank, any format — AI reads the document structure.</li>
              <li>All pages processed in one pass.</li>
              <li>Pending and balance rows are automatically skipped.</li>
              <li>Both debits and credits are imported.</li>
              <li>All transactions default to the "Other" category — edit after import.</li>
              <li>Limit: 5 PDFs per day, max 20 MB each.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Row({ name, example, note }: { name: string; example: string; note: string }) {
  return (
    <div className="grid grid-cols-[auto_1fr] items-start gap-x-4 gap-y-0.5">
      <span className="chip-info h-6 text-[10px] px-2">{name}</span>
      <span className="amount-mono text-on-surface">{example}</span>
      <span />
      <span className="text-xs text-on-surfaceDim">{note}</span>
    </div>
  );
}
