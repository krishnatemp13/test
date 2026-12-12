import { Link } from "react-router-dom";
import { workspaces } from "../lib/workspaces";

export function DashboardPage() {
  return (
    <section className="max-w-5xl" aria-labelledby="workspace-title">
      <h1
        id="workspace-title"
        className="font-display text-[28px] font-semibold leading-tight text-ink-800"
      >
        Shop workspace
      </h1>
      <p className="mt-2 max-w-prose text-sm text-ink-700">
        Manage the catalogue, stock and business settings in one place.
      </p>
      <div className="mt-4 h-0.5 w-12 bg-brand-gold" aria-hidden="true" />
      <ul className="mt-8 grid overflow-hidden rounded-md border border-brand-sand bg-white sm:grid-cols-2">
        {workspaces.map(({ to, label, description }) => (
          <li
            key={to}
            className="border-b border-brand-sand last:border-0 sm:odd:border-r sm:[&:nth-last-child(2)]:border-b-0"
          >
            <Link
              to={to}
              className="block h-full px-5 py-4 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600"
            >
              <span className="block text-base font-semibold text-green-700">
                {label}
              </span>
              <span className="mt-1 block text-sm text-ink-700">{description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
