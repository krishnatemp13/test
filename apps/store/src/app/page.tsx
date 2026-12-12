export default function HomePage() {
  return (
    <main className="min-h-screen bg-brand-cream">
      <header className="border-b border-brand-sand bg-white">
        <div className="mx-auto flex min-h-20 max-w-[1200px] items-center justify-between px-5">
          <div>
            <p
              className="text-3xl font-semibold text-green-800"
              style={{ fontFamily: "var(--font-display)" }}
            >
              BNS
            </p>
            <p className="text-xs text-ink-500">Bhatia Novelty Store</p>
          </div>
          <span className="rounded-sm bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
            Phase 1 foundation
          </span>
        </div>
      </header>

      <section className="mx-auto grid min-h-[calc(100vh-80px)] max-w-[1200px] content-center px-5 py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-green-600">
          ShopWithBNS rebuild
        </p>
        <h1
          className="mt-4 max-w-3xl text-5xl font-semibold leading-tight text-ink-800 md:text-7xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          A strong foundation for the new ShopWithBNS store.
        </h1>
        <div className="mt-5 h-0.5 w-12 bg-brand-gold" />
        <p className="mt-6 max-w-2xl text-lg leading-8 text-ink-600">
          The storefront shell is running. Catalogue, customer accounts and checkout are
          connected after the ERP is complete.
        </p>
        <dl className="mt-10 grid max-w-3xl gap-4 sm:grid-cols-3">
          {[
            ["Storefront", "Next.js"],
            ["ERP", "React and Vite"],
            ["Backend", "NestJS and Express"],
          ].map(([label, value]) => (
            <div key={label} className="border border-brand-sand bg-white p-5">
              <dt className="text-xs uppercase tracking-wider text-ink-500">{label}</dt>
              <dd className="mt-2 font-semibold text-green-700">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
