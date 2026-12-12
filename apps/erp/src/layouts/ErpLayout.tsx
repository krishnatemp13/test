import { Suspense } from "react";
import { Navigate, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { Button } from "../components/Button";
import { workspaces } from "../lib/workspaces";

const nav = [{ to: "/", label: "Workspace" }, ...workspaces];

export function ErpLayout() {
  const { admin, loading, logout } = useAuth();
  if (loading)
    return (
      <main className="p-8" role="status">
        Checking secure session
      </main>
    );
  // AuthContext obtains the admin from /me, which requires a full session server-side.
  if (admin === null) return <Navigate to="/login" replace />;

  return (
    <div className="min-h-screen bg-brand-cream md:grid md:grid-cols-[180px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]">
      <a
        href="#erp-main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-3"
      >
        Skip to workspace
      </a>
      <aside className="bg-green-800 p-4 text-brand-cream md:p-5">
        <p className="font-display text-2xl font-semibold">ShopWithBNS</p>
        <nav
          className="mt-3 grid grid-cols-2 gap-1 min-[480px]:grid-cols-3 md:mt-8 md:grid-cols-1"
          aria-label="ERP sections"
        >
          {nav.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `flex min-h-11 items-center rounded px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-gold ${isActive ? "bg-green-600 font-semibold text-white" : "text-green-100 hover:bg-green-700"}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-16 items-center justify-between gap-4 border-b border-brand-sand bg-white px-4 md:px-6">
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink-800">{admin.name}</p>
            <p className="text-xs text-ink-600">{admin.role}</p>
          </div>
          <Button
            className="shrink-0 bg-transparent px-3 text-green-700 ring-1 ring-green-600 hover:bg-green-50"
            onClick={() => void logout()}
          >
            Sign out
          </Button>
        </header>
        <main id="erp-main" tabIndex={-1} className="p-4 md:p-6">
          <Suspense fallback={<p role="status">Loading workspace…</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
