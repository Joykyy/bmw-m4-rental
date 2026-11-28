import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Shows a real photo when one is uploaded; otherwise an understated "studio"
 * placeholder. No stock or manufacturer imagery is bundled.
 */
export function VehicleVisual({ src, alt, priority, className, label = "M4 Competition", sizes = "100vw", zoom }: { src?: string | null; alt: string; priority?: boolean; className?: string; label?: string; sizes?: string; zoom?: boolean }) {
  if (src) {
    return (
      <div className={cn("relative overflow-hidden bg-graphite", className)}>
        <Image src={src} alt={alt} fill priority={priority} sizes={sizes} className={cn("object-cover", zoom && "animate-slow-zoom")} />
      </div>
    );
  }
  return (
    <div className={cn("stage-light relative overflow-hidden", className)} role="img" aria-label={alt}>
      <div className="absolute inset-x-0 bottom-[28%] h-px bg-gradient-to-r from-transparent via-silver/30 to-transparent" />
      <div className="absolute inset-x-[10%] bottom-[22%] h-24 rounded-[50%] bg-black/60 blur-2xl" />
      <p
        aria-hidden
        className="absolute inset-x-0 bottom-[30%] select-none text-center font-display text-[18vw] font-light uppercase leading-none tracking-[-0.04em] text-transparent sm:text-[12vw]"
        style={{ WebkitTextStroke: "1px rgba(167,171,179,0.18)" }}
      >
        {label}
      </p>
    </div>
  );
}
