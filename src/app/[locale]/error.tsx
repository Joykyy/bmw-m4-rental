"use client";

import { buttonClass } from "@/components/ui/button";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow mb-6">Erreur · Error</p>
      <h1 className="text-3xl font-light">Une erreur est survenue · Something went wrong</h1>
      <button type="button" onClick={reset} className={buttonClass("secondary", "md", "mt-10")}>Réessayer · Try again</button>
    </main>
  );
}
