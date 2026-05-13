"use client";

import { useState } from "react";
import { Loader2, Upload, FileSpreadsheet } from "lucide-react";
import type { ImportResult } from "@/lib/types";
import { Icon } from "@/components/icon";

type Props = {
  onParsed: (filename: string, result: ImportResult) => void;
};

export function ImportDropzone({ onParsed }: Props) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File) {
    setError(null);
    const name = file.name.toLowerCase();
    if (!name.endsWith(".xlsx") && !name.endsWith(".csv")) {
      setError("Only .xlsx and .csv files are supported");
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/import/parse", { method: "POST", body: fd });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error ?? "Parse failed");
        return;
      }
      const result = (await res.json()) as ImportResult;
      onParsed(file.name, result);
    } finally {
      setBusy(false);
    }
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
      data-drag={drag}
      className="lens p-16 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all data-[drag=true]:outline-primary"
      style={
        drag
          ? {
              outlineColor: "#ff007d",
              outlineWidth: "1px",
              boxShadow: "0 0 48px -8px rgba(255,0,125,0.35)",
            }
          : undefined
      }
    >
      <input
        type="file"
        accept=".xlsx,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.currentTarget.value = "";
        }}
      />
      <div
        className="h-16 w-16 rounded-lg grid place-items-center bg-surface-containerHighest"
        style={
          drag
            ? { animation: "pulse-primary 1.8s infinite" }
            : undefined
        }
      >
        {busy ? (
          <Icon as={Loader2} className="h-6 w-6 animate-spin text-primary" />
        ) : (
          <Icon as={Upload} className="h-6 w-6 text-primary" />
        )}
      </div>
      <div className="font-display text-lg font-medium text-on-surface">
        {busy ? "Reading your file…" : "Drop a spreadsheet here"}
      </div>
      <div className="text-on-surfaceVariant text-sm flex items-center gap-2">
        <Icon as={FileSpreadsheet} className="h-3.5 w-3.5" />
        .xlsx or .csv — max 10 MB
      </div>
      {error && (
        <div
          className="text-danger text-sm mt-3 px-4 py-2 rounded-lg"
          style={{
            outline: "1px solid rgba(239,68,68,0.30)",
            background: "rgba(239,68,68,0.05)",
          }}
        >
          {error}
        </div>
      )}
    </label>
  );
}
