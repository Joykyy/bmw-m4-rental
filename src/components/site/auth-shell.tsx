export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="container-luxe flex min-h-[80svh] items-center justify-center pt-32 pb-20">
      <div className="w-full max-w-md">
        <h1 className="mb-10 text-4xl font-light">{title}</h1>
        {children}
      </div>
    </section>
  );
}
