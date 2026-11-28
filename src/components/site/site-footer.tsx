import Link from "next/link";
import type { Locale } from "@/lib/i18n/config";
import { pick } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import type { Settings } from "@/lib/settings-schema";

export function SiteFooter({ locale, d, settings }: { locale: Locale; d: Dictionary; settings: Settings }) {
  const b = settings.business;
  const p = (s: string) => `/${locale}${s}`;
  const year = new Date().getFullYear();
  const socials = [
    { label: "Instagram", href: b.instagram },
    { label: "Facebook", href: b.facebook },
    { label: "TikTok", href: b.tiktok },
  ].filter((s) => s.href);
  const address = [b.addressLine, b.city, b.province, b.postalCode].filter(Boolean).join(", ");
  const hours = pick(locale, b.hours.fr, b.hours.en);

  return (
    <footer className="border-t border-line bg-ink-2">
      <div className="container-luxe grid gap-12 py-16 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="font-display text-sm font-medium uppercase tracking-[0.32em]">{b.name || d.meta.siteName}</p>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-silver">{d.meta.tagline}</p>
          {socials.length > 0 && (
            <ul className="mt-6 flex gap-5">
              {socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noopener noreferrer" className="text-xs uppercase tracking-[0.16em] text-silver hover:text-paper">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="eyebrow mb-5">{d.footer.contact}</p>
          <ul className="space-y-2 text-sm text-silver">
            {b.phone && <li><a href={`tel:${b.phone.replace(/[^+\d]/g, "")}`} className="hover:text-paper">{b.phone}</a></li>}
            {b.email && <li><a href={`mailto:${b.email}`} className="hover:text-paper">{b.email}</a></li>}
            <li>{address || "Montréal, QC"}</li>
            {hours && <li className="whitespace-pre-line">{hours}</li>}
            <li><Link href={p("/contact")} className="text-paper underline decoration-gold/50 underline-offset-4 hover:decoration-gold">{d.nav.contact}</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-5">{d.footer.information}</p>
          <ul className="space-y-2 text-sm text-silver">
            <li><Link href={p("/vehicles")} className="hover:text-paper">{d.nav.vehicle}</Link></li>
            <li><Link href={p("/requirements")} className="hover:text-paper">{d.nav.requirements}</Link></li>
            <li><Link href={p("/faq")} className="hover:text-paper">{d.nav.faq}</Link></li>
            <li><Link href={p("/about")} className="hover:text-paper">{d.nav.about}</Link></li>
          </ul>
        </div>
        <div>
          <p className="eyebrow mb-5">{d.footer.legal}</p>
          <ul className="space-y-2 text-sm text-silver">
            <li><Link href={p("/policies")} className="hover:text-paper">{d.footer.policies}</Link></li>
            <li><Link href={p("/privacy")} className="hover:text-paper">{d.footer.privacy}</Link></li>
            <li><Link href={p("/terms")} className="hover:text-paper">{d.footer.terms}</Link></li>
          </ul>
          <div className="mt-6 flex gap-3 text-xs uppercase tracking-[0.16em]">
            <Link href="/fr" hrefLang="fr" className={locale === "fr" ? "text-paper" : "text-silver hover:text-paper"}>FR</Link>
            <span className="text-line">/</span>
            <Link href="/en" hrefLang="en" className={locale === "en" ? "text-paper" : "text-silver hover:text-paper"}>EN</Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="container-luxe flex flex-col gap-3 py-6 text-[11px] leading-relaxed text-silver-2 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {b.legalName || b.name || d.meta.siteName}. {d.footer.rights}
            {b.gstNumber && ` ${d.footer.gst} ${b.gstNumber}.`}
            {b.qstNumber && ` ${d.footer.qst} ${b.qstNumber}.`}
          </p>
          <p className="max-w-xl sm:text-right">{d.footer.trademark}</p>
        </div>
      </div>
    </footer>
  );
}
