import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function AdminPage({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-light">{title}</h1>
          {description && <div className="mt-2 max-w-3xl text-sm text-silver">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Panel({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-sm border border-line bg-graphite/40", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5">
          {title && <h2 className="text-sm font-medium text-paper">{title}</h2>}
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "warn" | "ok" | "danger" }) {
  return (
    <div className="rounded-sm border border-line bg-graphite/40 p-5">
      <p className="text-[11px] uppercase tracking-[0.14em] text-silver-2">{label}</p>
      <p className={cn("mt-3 font-display text-3xl font-light tabular-nums", tone === "warn" && "text-warn", tone === "ok" && "text-ok", tone === "danger" && "text-danger")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-silver">{hint}</p>}
    </div>
  );
}

/** Table that becomes stacked cards on small screens (labels via data-label). */
export function DataTable({ head, children, empty }: { head: string[]; children: ReactNode; empty?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-sm border border-line">
      <table className="w-full text-left text-sm [&_td]:align-top">
        <thead className="hidden bg-graphite/60 text-[11px] uppercase tracking-[0.12em] text-silver-2 md:table-header-group">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line [&_tr]:block md:[&_tr]:table-row [&_td]:block [&_td]:px-4 [&_td]:py-1.5 md:[&_td]:table-cell md:[&_td]:py-3 [&_tr]:py-3 md:[&_tr]:py-0 [&_td[data-label]]:before:mr-2 [&_td[data-label]]:before:text-[11px] [&_td[data-label]]:before:uppercase [&_td[data-label]]:before:tracking-wider [&_td[data-label]]:before:text-silver-2 [&_td[data-label]]:before:content-[attr(data-label)] md:[&_td[data-label]]:before:content-none">
          {children}
        </tbody>
      </table>
      {empty}
    </div>
  );
}
