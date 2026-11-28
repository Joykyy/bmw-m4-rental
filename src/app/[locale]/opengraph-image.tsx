import { ImageResponse } from "next/og";
import { hasLocale } from "@/lib/i18n/config";
import { getDictionary } from "@/lib/i18n/dictionaries";

export const alt = "BMW M4 Competition · Montréal";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Typographic share image (no vehicle photo is bundled with the code). */
export default async function OgImage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const d = await getDictionary(hasLocale(locale) ? locale : "fr");
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 80, background: "linear-gradient(135deg, #0a0a0b 0%, #17181b 60%, #24262b 100%)", color: "#f4f2ee" }}>
        <div style={{ fontSize: 22, letterSpacing: 8, textTransform: "uppercase", color: "#c9a96e" }}>Montréal</div>
        <div style={{ fontSize: 96, fontWeight: 300, marginTop: 16, lineHeight: 1 }}>BMW M4 Competition</div>
        <div style={{ fontSize: 30, marginTop: 28, color: "#a7abb3", maxWidth: 900 }}>{d.meta.homeDescription}</div>
      </div>
    ),
    size,
  );
}
