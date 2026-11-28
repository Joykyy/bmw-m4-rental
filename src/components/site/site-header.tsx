"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X, User } from "lucide-react";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui/button";
import type { Locale } from "@/lib/i18n/config";

interface Props {
  locale: Locale;
  brand: string;
  labels: { home: string; vehicle: string; booking: string; requirements: string; faq: string; contact: string; bookNow: string; account: string; signIn: string; menu: string; close: string; language: string; skipToContent: string };
  signedIn: boolean;
}

export function SiteHeader({ locale, brand, labels, signedIn }: Props) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  // The menu closes itself on navigation: it is "open" only for the path it was opened on.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (v: boolean | ((o: boolean) => boolean)) => setOpenOn((typeof v === "function" ? v(open) : v) ? pathname : null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const other: Locale = locale === "fr" ? "en" : "fr";
  const switchHref = pathname.replace(/^\/(fr|en)(?=\/|$)/, `/${other}`);
  const p = (s: string) => `/${locale}${s}`;
  const links = [
    { href: p(""), label: labels.home },
    { href: p("/vehicles/bmw-m4-competition"), label: labels.vehicle },
    { href: p("/booking"), label: labels.booking },
    { href: p("/requirements"), label: labels.requirements },
    { href: p("/faq"), label: labels.faq },
    { href: p("/contact"), label: labels.contact },
  ];
  const isActive = (href: string) => (href === p("") ? pathname === href : pathname.startsWith(href));

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-paper focus:px-4 focus:py-2 focus:text-ink">
        {labels.skipToContent}
      </a>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-50 transition-[background,border-color,backdrop-filter] duration-500",
          scrolled || open ? "border-b border-line bg-ink/85 backdrop-blur-md" : "border-b border-transparent bg-transparent",
        )}
      >
        <div className="container-luxe flex h-18 items-center justify-between gap-6 sm:h-20">
          <Link href={p("")} className="whitespace-nowrap font-display text-xs font-medium uppercase tracking-[0.24em] text-paper sm:text-sm sm:tracking-[0.32em]">
            {brand}
          </Link>
          <nav aria-label="Main" className="hidden lg:block">
            <ul className="flex items-center gap-8">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    aria-current={isActive(l.href) ? "page" : undefined}
                    className={cn("text-[12px] uppercase tracking-[0.16em] transition-colors hover:text-paper", isActive(l.href) ? "text-paper" : "text-silver")}
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2 sm:gap-4">
            <Link href={switchHref} hrefLang={other} lang={other} aria-label={`${labels.language}: ${other === "fr" ? "Français" : "English"}`} className="px-2 py-1 text-[12px] uppercase tracking-[0.16em] text-silver hover:text-paper">
              {other}
            </Link>
            <Link href={signedIn ? p("/account") : p("/login")} aria-label={signedIn ? labels.account : labels.signIn} className="hidden p-2 text-silver hover:text-paper sm:block">
              <User className="size-4" strokeWidth={1.5} />
            </Link>
            <Link href={p("/booking")} className={buttonClass("primary", "sm", "hidden sm:inline-flex")}>
              {labels.bookNow}
            </Link>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? labels.close : labels.menu} className="p-2 text-paper lg:hidden">
              {open ? <X className="size-5" strokeWidth={1.5} /> : <Menu className="size-5" strokeWidth={1.5} />}
            </button>
          </div>
        </div>
        <div id="mobile-nav" hidden={!open} className="h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-line bg-ink lg:hidden">
          <nav aria-label="Mobile" className="container-luxe py-8">
            <ul className="space-y-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={cn("block py-3 font-display text-3xl font-light", isActive(l.href) ? "text-paper" : "text-silver")}>
                    {l.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href={signedIn ? p("/account") : p("/login")} className="block py-3 font-display text-3xl font-light text-silver">
                  {signedIn ? labels.account : labels.signIn}
                </Link>
              </li>
            </ul>
            <Link href={p("/booking")} className={buttonClass("primary", "lg", "mt-10 w-full")}>
              {labels.bookNow}
            </Link>
          </nav>
        </div>
      </header>
    </>
  );
}
