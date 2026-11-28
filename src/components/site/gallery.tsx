"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/cn";

interface Img { id: string; url: string; alt: string }

export function Gallery({ images, labels }: { images: Img[]; labels: { openImage: string; prev: string; next: string; close: string } }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const n = images.length;
  const go = useCallback((delta: number) => setActive((i) => (i + delta + n) % n), [n]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    if (!open && dlg.open) dlg.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  if (n === 0) return null;
  const current = images[active];
  const label = (i: number) => labels.openImage.replace("{n}", String(i + 1)).replace("{total}", String(n));

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)} className="group relative block aspect-[16/9] w-full overflow-hidden rounded-sm bg-graphite" aria-label={label(active)}>
        <Image src={current.url} alt={current.alt} fill priority sizes="(min-width: 1280px) 1200px, 100vw" className="object-cover transition-transform duration-700 group-hover:scale-[1.02]" />
      </button>
      {n > 1 && (
        <ul className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6 lg:grid-cols-8">
          {images.map((img, i) => (
            <li key={img.id}>
              <button
                type="button"
                onClick={() => setActive(i)}
                onDoubleClick={() => setOpen(true)}
                aria-label={label(i)}
                aria-current={i === active || undefined}
                className={cn("relative block aspect-[4/3] w-full overflow-hidden rounded-sm border transition-opacity", i === active ? "border-gold opacity-100" : "border-transparent opacity-60 hover:opacity-100")}
              >
                <Image src={img.url} alt="" fill sizes="160px" className="object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <dialog ref={dialogRef} onClose={() => setOpen(false)} className="m-0 h-dvh max-h-none w-screen max-w-none bg-ink/95 p-0 backdrop:bg-ink/90">
        <div className="relative flex h-full w-full items-center justify-center">
          <div className="relative h-[80vh] w-[92vw]">
            <Image src={current.url} alt={current.alt} fill sizes="92vw" className="object-contain" />
          </div>
          <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-xs tabular-nums tracking-[0.2em] text-silver">{active + 1} / {n}</p>
          <button type="button" onClick={() => setOpen(false)} className="absolute right-5 top-5 p-3 text-paper" aria-label={labels.close} autoFocus>
            <X className="size-6" strokeWidth={1.25} />
          </button>
          {n > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} className="absolute left-3 top-1/2 -translate-y-1/2 p-3 text-paper sm:left-6" aria-label={labels.prev}>
                <ChevronLeft className="size-8" strokeWidth={1} />
              </button>
              <button type="button" onClick={() => go(1)} className="absolute right-3 top-1/2 -translate-y-1/2 p-3 text-paper sm:right-6" aria-label={labels.next}>
                <ChevronRight className="size-8" strokeWidth={1} />
              </button>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
