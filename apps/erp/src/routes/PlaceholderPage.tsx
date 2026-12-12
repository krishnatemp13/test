import { useLocation } from "react-router-dom";

export function PlaceholderPage() {
  const location = useLocation();
  const name = location.pathname.slice(1).replace(/-/g, " ");
  return (
    <>
      <h1 className="font-display text-4xl font-semibold capitalize text-ink-800">
        {name}
      </h1>
      <p className="mt-3 text-ink-600">
        This module is reserved in the Phase 1 structure and is built in a later phase.
      </p>
    </>
  );
}
