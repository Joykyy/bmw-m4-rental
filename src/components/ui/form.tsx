import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

const field =
  "block w-full rounded-sm border border-line bg-graphite px-3.5 h-11 text-sm text-paper placeholder:text-silver-2 transition-colors focus:border-gold focus:outline-none focus-visible:outline-none aria-[invalid=true]:border-danger disabled:opacity-50";

export function Label({ children, className, ...p }: ComponentProps<"label">) {
  return (
    <label className={cn("mb-1.5 block text-[11px] font-medium uppercase tracking-[0.14em] text-silver", className)} {...p}>
      {children}
    </label>
  );
}

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input className={cn(field, className)} {...p} />;
}

export function Select({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select className={cn(field, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 fill=%22none%22 stroke=%22%23a7abb3%22><path d=%22M2 4l4 4 4-4%22/></svg>')] bg-[right_0.9rem_center] bg-no-repeat pr-9", className)} {...p}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea className={cn(field, "h-auto min-h-32 py-3", className)} {...p} />;
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !error && <p className="mt-1.5 text-xs text-silver-2">{hint}</p>}
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Checkbox({ label, className, ...p }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 text-sm text-silver", className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[var(--color-gold)]" {...p} />
      <span>{label}</span>
    </label>
  );
}
