import { Skeleton } from "@/components/ui/misc";

export default function Loading() {
  return (
    <div className="container-luxe pt-40 pb-24" aria-busy="true">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-6 h-14 w-2/3" />
      <Skeleton className="mt-4 h-5 w-1/2" />
      <div className="mt-16 grid gap-6 md:grid-cols-2">
        <Skeleton className="aspect-[16/10]" />
        <Skeleton className="aspect-[16/10]" />
      </div>
    </div>
  );
}
