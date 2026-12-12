import http from "k6/http";
import { check, sleep } from "k6";
import { Trend } from "k6/metrics";

// Only run against a disposable ERP and database on this machine. Do not pass
// cookies on the command line or enable request/response debug logging.
const base = __ENV.K6_ERP_URL || "http://127.0.0.1:4099";
if (!/^https?:\/\/(?:127\.0\.0\.1|localhost):\d{1,5}$/.test(base)) {
  throw new Error("K6_ERP_URL must be a loopback origin with an explicit port.");
}
const cookies = JSON.parse(__ENV.K6_ERP_COOKIES_JSON || "[]");
const vus = Number(__ENV.K6_ERP_VUS || 100);
if (
  !Number.isInteger(vus) ||
  vus < 1 ||
  vus > 100 ||
  !Array.isArray(cookies) ||
  cookies.length < vus ||
  new Set(cookies.slice(0, vus)).size < vus ||
  !cookies.slice(0, vus).every((cookie) => /^[\w-]+=[A-Za-z0-9_-]+$/.test(cookie))
) {
  throw new Error(
    "Provide one distinct disposable admin session cookie per virtual user (1–100).",
  );
}

const searchProcessing = new Trend("search_server_ms", true);
export const options = {
  scenarios: { erp_reads: { executor: "constant-vus", vus, duration: "1m" } },
  thresholds: {
    http_req_failed: ["rate==0"],
    checks: ["rate==1"],
    "http_req_duration{route:products}": ["p(95)<200"],
    "http_req_duration{route:inventory}": ["p(95)<200"],
    "http_req_duration{route:search}": ["p(95)<200"],
    search_server_ms: ["p(95)<50"],
  },
};

export default function () {
  const headers = { Cookie: cookies[__VU - 1] };
  const httpOptions = (route, extraHeaders = {}) => ({
    headers: { ...headers, ...extraHeaders },
    tags: { route },
    redirects: 0,
    timeout: "3s",
  });
  const routes = [
    ["products", "/v1/admin/catalogue/products?q=sample&pageSize=48"],
    ["inventory", "/v1/admin/inventory?status=LOW_STOCK&pageSize=48"],
  ];
  for (const [route, path] of routes) {
    const response = http.get(`${base}${path}`, httpOptions(route));
    check(response, {
      [`${route} returns a successful page`]: (res) => res.status === 200,
    });
  }
  const search = http.post(
    `${base}/v1/admin/search/test-query`,
    JSON.stringify({ query: __ITER % 2 === 0 ? "poshak" : "mukut" }),
    httpOptions("search", { "Content-Type": "application/json" }),
  );
  const parsed = search.status === 200 ? search.json() : null;
  if (typeof parsed?.processingTimeMs === "number")
    searchProcessing.add(parsed.processingTimeMs);
  check(parsed, {
    "search responds with indexed results and timing": (body) =>
      body?.hits?.length > 0 && Number.isFinite(body.processingTimeMs),
  });
  sleep(1);
}
