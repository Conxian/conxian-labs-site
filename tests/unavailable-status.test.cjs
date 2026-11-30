// Keep unit tests off the network: the artifact reader would otherwise fetch the
// platform's published derivation on first request.
process.env.OFFERS_ARTIFACT_PATH = require("node:path").join(__dirname, "fixtures/derived-offers.json");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const app = require("../server.js");

// DigitalOcean App Platform replaces an upstream 503 with its own branded 504 HTML
// page. A truthful "this offer is not available" answer therefore reached customers
// as an HTML error page with the wrong status — measured in production on
// 2026-11-30 for both /api/onboarding/subscribe and /api/onboarding/verify.
// Business-state answers must return 200 with availability: "unavailable".
const saved = {
  MANAGED_BILLING_BASE_URL: process.env.MANAGED_BILLING_BASE_URL,
  MANAGED_GATEWAY_ENDPOINT: process.env.MANAGED_GATEWAY_ENDPOINT,
};
let server, base;

before(async () => {
  delete process.env.MANAGED_BILLING_BASE_URL;
  delete process.env.MANAGED_GATEWAY_ENDPOINT;
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(e => (e ? reject(e) : resolve())));
});

function post(pathname, body) {
  return fetch(base + pathname, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("an unavailable subscription answers 200 JSON, never 503", async () => {
  const response = await post("/api/onboarding/subscribe", {
    tier: "managed",
    plan: "indie",
    email: "buyer@example.com",
  });
  assert.notEqual(response.status, 503, "503 is replaced by the host's HTML error page");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") || "", /application\/json/);
  const body = await response.json();
  assert.equal(body.availability, "unavailable");
  assert.equal(body.code, "subscription_unavailable");
  assert.equal(body.checkoutUrl, null);
});

test("an unavailable activation answers 200 JSON, never 503", async () => {
  const response = await post("/api/onboarding/verify", {
    email: "buyer@example.com",
    invoiceId: "abcdefgh12345678",
    plan: "indie",
  });
  assert.notEqual(response.status, 503);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.availability, "unavailable");
});

test("no handler answers 503, because the host would rewrite it", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.equal(
    source.includes("status(503)"),
    false,
    "503 from this origin becomes a branded 504 HTML page; use unavailable(res, ...)"
  );
});

test("every unavailable answer goes through the helper", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(source, /function unavailable\(res, payload\)/);
  assert.match(source, /return res\.status\(200\)\.json\(\{ availability: "unavailable", \.\.\.payload \}\)/);
});
