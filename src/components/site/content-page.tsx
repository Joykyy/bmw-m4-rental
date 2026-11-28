import type { ContentPage } from "@/lib/content-defaults";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries";
import { formatDate } from "@/lib/format";
import { Markdown } from "@/lib/markdown";
import { Notice, PageHeader } from "@/components/ui/misc";

export function ContentPageView({ page, locale, d, title, eyebrow, intro, draftNotice, children }: { page: ContentPage; locale: Locale; d: Dictionary; title: string; eyebrow?: string; intro?: string; draftNotice?: string; children?: React.ReactNode }) {
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} intro={intro} />
      <section className="container-luxe max-w-3xl py-16 sm:py-24">
        {page.draft && draftNotice && <Notice tone="warn" className="mb-10">{draftNotice}</Notice>}
        {children}
        <Markdown source={page.body[locale]} />
        {page.updatedAt && <p className="mt-12 text-xs text-silver-2">{d.legal.lastUpdated}: {formatDate(page.updatedAt, locale)}</p>}
      </section>
    </>
  );
}
