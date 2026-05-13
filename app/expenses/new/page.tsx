import { ExpenseForm } from "@/components/expense-form";
import { ClickOutsideBack } from "@/components/click-outside-back";

export default function NewExpensePage() {
  return (
    <ClickOutsideBack>
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: "720px",
            height: "720px",
            background: "rgba(255, 0, 125, 0.06)",
            filter: "blur(120px)",
          }}
        />
      </div>

      <div className="relative z-10 w-full max-w-[680px] lens-modal p-10 md:p-14 scanlines-overlay">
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
        <ExpenseForm />
      </div>
    </ClickOutsideBack>
  );
}
