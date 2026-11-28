import "server-only";
import { cache } from "react";
import { createSupabasePublic } from "@/lib/supabase/server";
import { defaultFaq, defaultPage, type ContentPage, type FaqItem } from "@/lib/content-defaults";
import type { Settings } from "@/lib/settings-schema";
import type { Vehicle } from "@/lib/types";

export const getFaq = cache(async (settings: Settings, vehicle: Vehicle | null): Promise<FaqItem[]> => {
  const sb = createSupabasePublic();
  if (sb) {
    const { data } = await sb.from("faq_items").select("*").eq("is_published", true).order("sort_order");
    if (data && data.length > 0) {
      return data.map((r) => ({
        id: r.id,
        category: r.category,
        question: { fr: r.question_fr, en: r.question_en },
        answer: { fr: r.answer_fr, en: r.answer_en },
      }));
    }
  }
  return defaultFaq(settings, vehicle);
});

export const getContentPage = cache(async (slug: ContentPage["slug"], settings: Settings): Promise<ContentPage> => {
  const sb = createSupabasePublic();
  if (sb) {
    const { data } = await sb.from("content_pages").select("*").eq("slug", slug).maybeSingle();
    if (data) return { slug, body: { fr: data.body_fr, en: data.body_en }, draft: !data.legal_reviewed, updatedAt: data.updated_at };
  }
  return defaultPage(slug, settings);
});

export interface Testimonial {
  id: string;
  name: string;
  body: string;
  rating: number | null;
  rentedOn: string | null;
}

/** Only real, admin-approved reviews. Returns [] when there are none. */
export const getTestimonials = cache(async (locale: "fr" | "en"): Promise<Testimonial[]> => {
  const sb = createSupabasePublic();
  if (!sb) return [];
  const { data } = await sb
    .from("testimonials")
    .select("id, display_name, body, language, rating, rented_on")
    .eq("status", "approved")
    .order("rented_on", { ascending: false })
    .limit(6);
  return (data ?? [])
    .sort((a, b) => Number(b.language === locale) - Number(a.language === locale))
    .map((r) => ({ id: r.id, name: r.display_name, body: r.body, rating: r.rating, rentedOn: r.rented_on }));
});
