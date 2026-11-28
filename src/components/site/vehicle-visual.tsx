import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * Shows a real photo when one is uploaded; otherwise an understated "studio"
 * placeholder. No stock or manufacturer imagery is bundled.
 */
export function VehicleVisual({ src, alt, priority, className, label = "M4 Competition", sizes = "100vw", zoom, labelClassName }: { src?: string | null; alt: string; priority?: boolean; className?: string; label?: string; sizes?: string; zoom?: boolean; labelClassName?: string }) {
  if (src) {
    return (
      <div className={cn("overflow-hidden bg-graphite", className)}>
        <div className="relative h-full w-full">
        <Image src={src} alt={alt} fill priority={priority} sizes={sizes} className={cn("object-cover", zoom && "animate-slow-zoom")} />
        </div>
      </div>
    );
  }
  return (
    <div className={cn("overflow-hidden", className)} role="img" aria-label={alt}>
      <div className="stage-light relative h-full w-full">
      <div className="absolute inset-x-0 bottom-[28%] h-px bg-gradient-to-r from-transparent via-silver/50 to-transparent" />
      <div className="absolute inset-x-[20%] top-0 h-1/2 bg-[radial-gradient(50%_100%_at_50%_0%,rgba(244,244,242,0.07),transparent)]" />
      <div className="absolute inset-x-[10%] bottom-[22%] h-24 rounded-[50%] bg-black/60 blur-2xl" />
      <p
        aria-hidden
        className={cn("absolute inset-x-0 bottom-[30%] select-none text-center font-display text-[18vw] font-light uppercase leading-none tracking-[-0.04em] text-transparent sm:text-[12vw]", labelClassName)}
        style={{ WebkitTextStroke: "1px rgba(200,203,210,0.32)" }}
      >
        {label}
      </p>
      </div>
    </div>
  );
}
