import { cn } from "@/lib/utils";

type Props = {
  value: number;
  limit: number;
  className?: string;
};

export function ProgressBar({ value, limit, className }: Props) {
  const pct = limit > 0 ? Math.min(100, (value / limit) * 100) : 0;
  const over = limit > 0 && value >= limit;
  const warn = limit > 0 && value / limit >= 0.7 && !over;

  return (
    <div className={cn("progress-track", className)}>
      <div
        className={cn("progress-fill", over && "over", warn && "warn")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
