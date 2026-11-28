"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CalendarDays, Car, ClipboardCheck, FileWarning, Gauge, Landmark, LayoutDashboard, Menu, ReceiptText, Settings, ShieldCheck, Users, X, FileText } from "lucide-react";
import { cn } from "@/lib/cn";

const icons = { LayoutDashboard, ReceiptText, CalendarDays, Users, Landmark, FileWarning, ClipboardCheck, Car, Gauge, FileText, Settings, ShieldCheck };
export type NavItem = { href: string; label: string; icon: keyof typeof icons };

export function AdminNav({ items, brand, siteHref, siteLabel }: { items: NavItem[]; brand: string; siteHref: string; siteLabel: string }) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const active = (href: string) => (href.endsWith("/admin") ? pathname === href : pathname.startsWith(href));
  const list = (
    <ul className="space-y-0.5">
      {items.map((it) => {
        const Icon = icons[it.icon];
        return (
          <li key={it.href}>
            <Link href={it.href} aria-current={active(it.href) ? "page" : undefined} className={cn("flex items-center gap-3 rounded-sm px-3 py-2 text-sm transition-colors", active(it.href) ? "bg-graphite-2 text-paper" : "text-silver hover:bg-graphite hover:text-paper")}>
              <Icon className="size-4" strokeWidth={1.5} aria-hidden />
              {it.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
  return (
    <>
      <div className="flex h-14 items-center justify-between border-b border-line px-4 lg:hidden">
        <span className="text-xs font-medium uppercase tracking-[0.24em]">{brand}</span>
        <button type="button" onClick={() => setOpenOn(open ? null : pathname)} aria-expanded={open} aria-controls="admin-nav" className="p-2" aria-label="Menu">
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      <aside id="admin-nav" className={cn("border-line bg-ink-2 lg:fixed lg:inset-y-0 lg:left-0 lg:block lg:w-60 lg:border-r", open ? "block border-b" : "hidden")}>
        <div className="hidden h-16 items-center px-5 lg:flex">
          <span className="text-xs font-medium uppercase tracking-[0.24em]">{brand}</span>
        </div>
        <nav aria-label="Admin" className="p-3">{list}</nav>
        <div className="border-t border-line p-3 lg:absolute lg:inset-x-0 lg:bottom-0">
          <Link href={siteHref} className="block px-3 py-2 text-xs uppercase tracking-[0.14em] text-silver hover:text-paper">← {siteLabel}</Link>
        </div>
      </aside>
    </>
  );
}
