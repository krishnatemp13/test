"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center bg-brand-cream p-6">
      <div className="max-w-lg border border-brand-sand bg-white p-8 text-center">
        <h1 className="text-4xl font-semibold text-ink-800">Something went wrong</h1>
        <p className="mt-3 text-ink-600">
          The page could not be loaded. Please try again.
        </p>
        <button
          onClick={reset}
          className="mt-6 min-h-11 rounded-md bg-green-600 px-5 font-semibold text-white"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
