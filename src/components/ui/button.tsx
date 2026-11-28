import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "light";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-sm font-medium tracking-wide transition-[background,color,border-color,opacity] duration-300 ease-[var(--ease-luxe)] disabled:pointer-events-none disabled:opacity-40 whitespace-nowrap";
const variants: Record<Variant, string> = {
  primary: "bg-gold text-ink hover:bg-paper",
  secondary: "border border-paper/25 text-paper hover:border-paper hover:bg-paper/5",
  ghost: "text-silver hover:text-paper",
  danger: "bg-danger text-ink hover:bg-danger/85",
  light: "bg-paper text-ink hover:bg-gold",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-xs uppercase tracking-[0.14em]",
  md: "h-11 px-6 text-xs uppercase tracking-[0.16em]",
  lg: "h-14 px-8 text-[13px] uppercase tracking-[0.18em]",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  loading,
  children,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button className={buttonClass(variant, size, className)} disabled={loading || props.disabled} aria-busy={loading || undefined} {...props}>
      {loading && <span className="size-3 animate-spin rounded-full border border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string; variant?: Variant; size?: Size; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...props}>
      {children}
    </Link>
  );
}
