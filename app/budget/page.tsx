import { BudgetPanel } from "@/components/budget-panel";

export default function BudgetPage() {
  return (
    <div className="space-y-14">
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-8 pb-12 border-b border-white/[0.06]">
        <div>
          <div className="sec-label mb-5">
            SEC_03 <span className="muted">// LEDGER_ALLOCATION</span>
          </div>
          <h1 className="font-display text-[3.5rem] md:text-[5rem] leading-[0.95] tracking-tighter font-light uppercase">
            Budget
            <br />
            <span className="text-on-surfaceVariant">Matrix</span>
          </h1>
          <p className="text-on-surfaceVariant mt-5 text-sm max-w-md">
            Monthly budget is independent of category limits — set each however
            feels right.
          </p>
        </div>
      </header>
      <BudgetPanel />
    </div>
  );
}
