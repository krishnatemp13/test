import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import HomePage from "./page";

it("renders the storefront shell with a main landmark and heading", () => {
  const html = renderToStaticMarkup(<HomePage />);
  expect(html).toMatch(/<main\b/);
  expect(html).toMatch(/<h1\b[^>]*>[^<]*ShopWithBNS/);
  expect(html).toContain("Phase 1 foundation");
});
