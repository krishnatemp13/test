import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-brand-cream p-6">
      <div className="max-w-lg text-center">
        <p className="text-sm font-semibold text-green-600">404</p>
        <h1 className="mt-2 text-5xl font-semibold text-ink-800">Page not found</h1>
        <p className="mt-4 text-ink-600">
          This link does not point to an available page.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex min-h-11 items-center rounded-md bg-green-600 px-5 font-semibold text-white"
        >
          Return home
        </Link>
      </div>
    </main>
  );
}
