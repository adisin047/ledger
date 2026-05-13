"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { CURRENCIES } from "@/lib/currency";
import type { Category, CurrencyCode, ExpenseFilters } from "@/lib/types";
import { Icon } from "@/components/icon";

type Props = {
  categories: Category[];
  value: ExpenseFilters;
  onChange: (next: ExpenseFilters) => void;
};

export function ExpenseFiltersBar({ categories, value, onChange }: Props) {
  const [open, setOpen] = useState(false);

  const selectedCats = new Set(value.categoryIds ?? []);

  function toggleCat(id: number) {
    const next = new Set(selectedCats);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange({ ...value, categoryIds: next.size ? [...next] : undefined });
  }

  const active =
    (value.categoryIds?.length ?? 0) +
    (value.from ? 1 : 0) +
    (value.to ? 1 : 0) +
    (value.minAmount != null ? 1 : 0) +
    (value.maxAmount != null ? 1 : 0) +
    (value.currency ? 1 : 0);

  return (
    <div className="lens p-6 space-y-5">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setOpen((v) => !v)}
          className="btn-tertiary"
          data-active={open}
        >
          {open ? "Hide filters" : "Show filters"}
          {active > 0 && (
            <span className="ml-2 chip-info h-5 px-2 text-[10px]">
              {active} active
            </span>
          )}
        </button>
        {active > 0 && (
          <button
            onClick={() => onChange({})}
            className="text-xs text-on-surfaceDim hover:text-danger transition-colors inline-flex items-center gap-1"
          >
            <Icon as={X} className="h-3 w-3" /> Clear all
          </button>
        )}
      </div>

      {open && (
        <div className="space-y-6 pt-2">
          <div>
            <div className="label">Categories</div>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const on = selectedCats.has(c.id);
                return (
                  <button
                    key={c.id}
                    onClick={() => toggleCat(c.id)}
                    data-active={on}
                    className="chip"
                    style={on ? undefined : { color: c.color }}
                  >
                    {!on && (
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: c.color }}
                      />
                    )}
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
            <div>
              <div className="label">From</div>
              <input
                type="date"
                className="field-sm"
                value={value.from ?? ""}
                onChange={(e) =>
                  onChange({ ...value, from: e.target.value || undefined })
                }
              />
            </div>
            <div>
              <div className="label">To</div>
              <input
                type="date"
                className="field-sm"
                value={value.to ?? ""}
                onChange={(e) =>
                  onChange({ ...value, to: e.target.value || undefined })
                }
              />
            </div>
            <div>
              <div className="label">Min amount</div>
              <input
                type="number"
                min="0"
                step="0.01"
                className="field-sm amount-mono"
                value={value.minAmount ?? ""}
                onChange={(e) =>
                  onChange({
                    ...value,
                    minAmount: e.target.value ? parseFloat(e.target.value) : undefined,
                  })
                }
              />
            </div>
            <div>
              <div className="label">Max amount</div>
              <input
                type="number"
                min="0"
                step="0.01"
                className="field-sm amount-mono"
                value={value.maxAmount ?? ""}
                onChange={(e) =>
                  onChange({
                    ...value,
                    maxAmount: e.target.value ? parseFloat(e.target.value) : undefined,
                  })
                }
              />
            </div>
          </div>

          <div>
            <div className="label">Currency</div>
            <select
              className="field-sm max-w-[200px]"
              value={value.currency ?? ""}
              onChange={(e) =>
                onChange({
                  ...value,
                  currency: (e.target.value || undefined) as CurrencyCode | undefined,
                })
              }
            >
              <option value="">Any</option>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.symbol}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
