import { defineConfig } from "vitest/config";

export default defineConfig({
  // Next compiles preserved JSX itself. Vitest needs Vite to emit the React runtime.
  oxc: { jsx: { runtime: "automatic" } },
});
