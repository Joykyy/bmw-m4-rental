import { cn } from "@/lib/cn";

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex flex-wrap gap-x-8 gap-y-3" aria-label="Progress">
      {steps.map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined} className={cn("flex items-center gap-3 text-[11px] uppercase tracking-[0.16em]", i === current ? "text-paper" : i < current ? "text-silver" : "text-silver-2")}>
          <span className={cn("flex size-6 items-center justify-center rounded-full border text-[10px] tabular-nums", i === current ? "border-gold text-gold" : i < current ? "border-silver/50" : "border-line")}>{i + 1}</span>
          {s}
        </li>
      ))}
    </ol>
  );
}
