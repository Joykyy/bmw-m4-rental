import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cn("rounded-sm border border-line bg-graphite/60", className)} {...p} />;
}

type Tone = "neutral" | "ok" | "warn" | "danger" | "gold" | "info";
const tones: Record<Tone, string> = {
  neutral: "border-line text-silver",
  ok: "border-ok/40 text-ok",
  warn: "border-warn/40 text-warn",
  danger: "border-danger/40 text-danger",
  gold: "border-gold/50 text-gold",
  info: "border-paper/30 text-paper",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-sm border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em]", tones[tone], className)}>
      {children}
    </span>
  );
}

export function SectionHeading({ eyebrow, title, intro, align = "left", as: Tag = "h2" }: { eyebrow?: string; title: string; intro?: ReactNode; align?: "left" | "center"; as?: "h1" | "h2" }) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      {eyebrow && <p className="eyebrow mb-4">{eyebrow}</p>}
      <Tag className={cn("text-paper", Tag === "h1" ? "text-4xl sm:text-5xl lg:text-6xl" : "text-3xl sm:text-4xl")}>{title}</Tag>
      {intro && <div className="mt-5 text-base leading-relaxed text-silver">{intro}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-sm bg-graphite-2", className)} aria-hidden />;
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-sm border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="mb-4 text-silver-2">{icon}</div>}
      <p className="text-sm font-medium text-paper">{title}</p>
      {body && <div className="mt-2 max-w-md text-sm text-silver">{body}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "neutral", children, className }: { tone?: "neutral" | "warn" | "danger" | "ok"; children: ReactNode; className?: string }) {
  const t = { neutral: "border-line bg-graphite/50 text-silver", warn: "border-warn/30 bg-warn/5 text-warn", danger: "border-danger/30 bg-danger/5 text-danger", ok: "border-ok/30 bg-ok/5 text-ok" }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-sm border px-4 py-3 text-sm leading-relaxed", t, className)}>
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, intro }: { eyebrow?: string; title: string; intro?: ReactNode }) {
  return (
    <header className="border-b border-line pt-36 pb-14 sm:pt-44 sm:pb-20">
      <div className="container-luxe animate-fade-up">
        <SectionHeading as="h1" eyebrow={eyebrow} title={title} intro={intro} />
      </div>
    </header>
  );
}

export function DefinitionList({ items, className }: { items: { term: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn("divide-y divide-line border-y border-line", className)}>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-[minmax(0,14rem)_1fr] sm:gap-6">
          <dt className="text-[11px] font-medium uppercase tracking-[0.14em] text-silver-2">{it.term}</dt>
          <dd className="text-sm text-paper">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}
