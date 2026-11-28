import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

// Rendered inside the locale root layout. Bilingual because params are not available here.
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow mb-6">404</p>
      <h1 className="text-4xl font-light">Page introuvable · Page not found</h1>
      <div className="mt-10 flex gap-4">
        <Link href="/fr" className={buttonClass("secondary")}>Accueil</Link>
        <Link href="/en" className={buttonClass("secondary")}>Home</Link>
      </div>
    </main>
  );
}
