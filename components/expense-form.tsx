"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus, Loader2, X } from "lucide-react";
import { CURRENCIES, DEFAULT_CURRENCY } from "@/lib/currency";
import { expenseInputSchema, type ExpenseInput } from "@/lib/validators";
import type { Category, Expense } from "@/lib/types";
import { todayIso } from "@/lib/utils";
import { Icon } from "@/components/icon";

type Props = {
  initial?: Expense;
  onSaved?: (e: Expense) => void;
  onCancel?: () => void;
};

export function ExpenseForm({ initial, onSaved, onCancel }: Props) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [creatingCat, setCreatingCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const DRAFT_KEY = "expense-draft";

  function loadDraft(): Partial<ExpenseInput> | null {
    if (typeof window === "undefined" || initial) return null;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  const draft = loadDraft();

  const {
    register,
    handleSubmit,
    control,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseInput>({
    resolver: zodResolver(expenseInputSchema),
    defaultValues: initial
      ? {
          description: initial.description,
          amount: initial.amount,
          currency: initial.currency,
          categoryId: initial.categoryId,
          expenseDate: initial.expenseDate,
        }
      : {
          description: draft?.description ?? "",
          amount: draft?.amount ?? 0,
          currency: draft?.currency ?? DEFAULT_CURRENCY,
          categoryId: draft?.categoryId ?? null,
          expenseDate: draft?.expenseDate ?? todayIso(),
        },
  });

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(d.categories ?? []));
  }, []);

  const watchedValues = watch();
  useEffect(() => {
    if (initial) return;
    const { description, amount, currency, categoryId, expenseDate } = watchedValues;
    const isDirty = description.trim() !== "" || amount > 0 || categoryId != null;
    if (isDirty) {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ description, amount, currency, categoryId, expenseDate }));
    }
  }, [watchedValues, initial]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCatId = watch("categoryId");

  async function handleAddCategory() {
    const name = newCatName.trim();
    if (!name) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      setError("Could not create category");
      return;
    }
    const { category } = (await res.json()) as { category: Category };
    setCategories((prev) =>
      prev.some((c) => c.id === category.id) ? prev : [...prev, category]
    );
    setValue("categoryId", category.id, { shouldValidate: true });
    setNewCatName("");
    setCreatingCat(false);
  }

  async function onSubmit(data: ExpenseInput) {
    setError(null);
    const url = initial ? `/api/expenses/${initial.id}` : "/api/expenses";
    const method = initial ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      setError("Save failed. Please check inputs and retry.");
      return;
    }
    const { expense } = (await res.json()) as { expense: Expense };
    if (!initial) localStorage.removeItem(DRAFT_KEY);
    if (onSaved) onSaved(expense);
    else {
      router.push("/expenses");
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
      <div>
        <label className="label">Description</label>
        <input
          type="text"
          placeholder="Dinner with friends"
          className="field"
          {...register("description")}
          autoFocus
        />
        {errors.description && (
          <p className="text-danger text-xs mt-2">{errors.description.message}</p>
        )}
      </div>

      <div className="grid grid-cols-[1fr_160px] gap-6">
        <div>
          <label className="label">Amount</label>
          <Controller
            control={control}
            name="amount"
            render={({ field }) => (
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                placeholder="0.00"
                className="field amount-mono"
                value={Number.isFinite(field.value) ? field.value : ""}
                onChange={(e) => field.onChange(parseFloat(e.target.value))}
              />
            )}
          />
          {errors.amount && (
            <p className="text-danger text-xs mt-2">{errors.amount.message}</p>
          )}
        </div>
        <div>
          <label className="label">Currency</label>
          <select className="field" {...register("currency")}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.symbol}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label">Category</label>
        {!creatingCat ? (
          <div className="grid grid-cols-[1fr_auto] gap-5 items-end">
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <select
                  className="field"
                  value={field.value ?? ""}
                  onChange={(e) =>
                    field.onChange(e.target.value ? Number(e.target.value) : null)
                  }
                >
                  <option value="">— Uncategorized —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            />
            <button
              type="button"
              onClick={() => setCreatingCat(true)}
              className="btn-tertiary"
            >
              <Icon as={Plus} className="h-3.5 w-3.5" />
              New category
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 items-end">
            <input
              type="text"
              autoFocus
              placeholder="e.g. Groceries"
              className="field"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCategory();
                }
              }}
            />
            <button type="button" onClick={handleAddCategory} className="btn-primary h-10 px-4">
              <Icon as={Check} className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingCat(false);
                setNewCatName("");
              }}
              className="btn-secondary h-10 px-4"
            >
              <Icon as={X} className="h-4 w-4" />
            </button>
          </div>
        )}
        {selectedCatId ? (
          <p className="text-on-surfaceDim text-xs mt-3">
            Linked to {categories.find((c) => c.id === selectedCatId)?.name ?? "—"}
          </p>
        ) : null}
      </div>

      <div>
        <label className="label">Date</label>
        <input type="date" className="field" {...register("expenseDate")} />
        {errors.expenseDate && (
          <p className="text-danger text-xs mt-2">{errors.expenseDate.message}</p>
        )}
      </div>

      {error && (
        <div
          className="text-danger text-sm px-4 py-3 rounded-lg"
          style={{ outline: "1px solid rgba(239,68,68,0.30)", background: "rgba(239,68,68,0.05)" }}
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-6 pt-4">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="btn-tertiary"
          >
            Cancel_Op
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary px-8"
        >
          {isSubmitting ? <Icon as={Loader2} className="h-4 w-4 animate-spin" /> : null}
          {initial ? "Save_Changes" : "Execute_Txn"}
        </button>
      </div>
    </form>
  );
}
