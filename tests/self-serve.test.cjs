// Keep unit tests off the network: the artifact reader would otherwise fetch the
// platform's published derivation on first request.
process.env.OFFERS_ARTIFACT_PATH = require("node:path").join(__dirname, "fixtures/derived-offers.json");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");

process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
const app = require("../server.js");

const AVAILABLE_ARTIFACT = require("node:path").join(__dirname, "fixtures/derived-offers-managed-available.json");
const UNAVAILABLE_ARTIFACT = require("node:path").join(__dirname, "fixtures/derived-offers.json");
// The platform's published derivation is the second gate. Tests that expect the
// tier to be sellable must supply evidence that the platform can deliver it.
function useOffer(state) {
  process.env.OFFERS_ARTIFACT_PATH = state === "available" ? AVAILABLE_ARTIFACT : UNAVAILABLE_ARTIFACT;
}


const root = path.join(__dirname, "..");
let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(e => (e ? reject(e) : resolve())));
});

const INVOICE = "b9da0a9efb260653932469c2a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4";

test("status rejects a malformed invoice id before any gateway call", async () => {
  const res = await fetch(`${base}/api/onboarding/status?invoiceId=bad`);
  assert.equal(res.status, 400);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal((await res.json()).code, "invalid_invoice");
});

test("status fails closed when the tier is unavailable", async () => {
  const saved = process.env.MANAGED_BILLING_BASE_URL;
  delete process.env.MANAGED_BILLING_BASE_URL;
  try {
    const res = await fetch(`${base}/api/onboarding/status?invoiceId=${INVOICE}`);
    assert.equal(res.status, 200, "the host rewrites 503 into an HTML 504 page, so state answers are 200");
    assert.equal((await res.json()).code, "subscription_unavailable");
  } finally {
    process.env.MANAGED_BILLING_BASE_URL = saved;
  }
});

test("status reports pending-payment when the gateway shows no settled credit", async () => {
  useOffer("available");
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/api/v1/billing/balance")) {
      return { ok: true, status: 200, json: async () => ({ tenant_id: INVOICE, balance_sats: 0 }) };
    }
    return realFetch(url);
  };
  try {
    const res = await fetch(`${base}/api/onboarding/status?invoiceId=${INVOICE}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.entitlement, "pending-payment");
    assert.equal(body.balanceSats, 0);
    assert.equal(body.endpoint, "https://gateway.conxian.org");
    assert.equal(body.apiKey, undefined);
  } finally {
    global.fetch = realFetch;
  }
});

test("status reports active only when the gateway shows settled credit", async () => {
  useOffer("available");
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/api/v1/billing/balance")) {
      return { ok: true, status: 200, json: async () => ({ tenant_id: INVOICE, balance_sats: 37700 }) };
    }
    return realFetch(url);
  };
  try {
    const body = await (await fetch(`${base}/api/onboarding/status?invoiceId=${INVOICE}`)).json();
    assert.equal(body.entitlement, "active");
    assert.equal(body.balanceSats, 37700);
  } finally {
    global.fetch = realFetch;
  }
});

test("status fails closed when the gateway is unreachable", async () => {
  useOffer("available");
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    if (String(url).includes("/api/v1/billing/balance")) {
      return { ok: false, status: 502, json: async () => ({}) };
    }
    return realFetch(url);
  };
  try {
    const res = await fetch(`${base}/api/onboarding/status?invoiceId=${INVOICE}`);
    assert.equal(res.status, 502);
    assert.equal((await res.json()).code, "status_unavailable");
  } finally {
    global.fetch = realFetch;
  }
});

test("no page depends on an external QR/image host (CSP img-src 'self' data:)", () => {
  const shared = fs.readFileSync(path.join(root, "onboarding.js"), "utf8");
  for (const page of ["pricing/index.html", "get-started/index.html", "console/index.html"]) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    assert.ok(!/qrserver|chart\.googleapis|api\.qr/.test(html), `${page} must not call an external image host`);
    assert.ok(html.includes("qrcode.min.js"), `${page} must load the self-hosted QR renderer`);
    assert.ok(html.includes("onboarding.js"), `${page} must load the shared onboarding client`);
  }
  assert.ok(shared.includes("createDataURL"), "the shared client must render the invoice QR locally as a data: URI");
});

test("get-started exposes the self-serve provision flow", () => {
  const html = fs.readFileSync(path.join(root, "get-started", "index.html"), "utf8");
  const shared = fs.readFileSync(path.join(root, "onboarding.js"), "utf8");
  assert.ok(html.includes("onboarding.js"), "get-started must load the shared onboarding client");
  assert.ok(shared.includes("/api/onboarding/subscribe"), "the shared client must offer self-serve subscribe");
  assert.ok(shared.includes("/api/onboarding/verify"), "the shared client must offer the claim step");
  assert.ok(html.includes('id="request-access"'), "get-started must keep the request-access anchor");
  assert.ok(html.includes('id="access-form"'), "get-started must keep the access-request form");
});

test("the request-access fallback copy stays customer-safe", () => {
  // The intake endpoint is a private integration. A visitor must see a plain
  // "we could not record it, email us" message, never internal deployment
  // vocabulary like "not configured on this deployment" or "intake system".
  const html = fs.readFileSync(path.join(root, "get-started", "index.html"), "utf8");
  assert.ok(!/not configured/i.test(html), "get-started must not tell a visitor the intake is 'not configured'");
  assert.ok(!/intake system/i.test(html), "get-started must not expose the internal 'intake system' term");
  assert.ok(html.includes("Email the team"), "the fallback must still offer the mailto escape hatch");
});

test("console exposes the self-serve provision flow and the status lookup", () => {
  const html = fs.readFileSync(path.join(root, "console", "index.html"), "utf8");
  const shared = fs.readFileSync(path.join(root, "onboarding.js"), "utf8");
  assert.ok(html.includes("onboarding.js"), "console must load the shared onboarding client");
  for (const endpoint of ["/api/onboarding/subscribe", "/api/onboarding/verify", "/api/onboarding/status"]) {
    assert.ok(shared.includes(endpoint), `the shared client must offer ${endpoint}`);
  }
});

test("the onboarding flow has a single implementation", () => {
  const shared = fs.readFileSync(path.join(root, "onboarding.js"), "utf8");
  for (const page of ["pricing/index.html", "get-started/index.html", "console/index.html"]) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    assert.ok(!html.includes("createDataURL"), `${page} must not re-implement invoice QR rendering`);
    assert.ok(!html.includes('fetch("/api/onboarding/subscribe"'), `${page} must not re-implement subscribe`);
    assert.ok(!html.includes('fetch("/api/onboarding/verify"'), `${page} must not re-implement verify`);
  }
  for (const endpoint of ["/api/onboarding/subscribe", "/api/onboarding/verify", "/api/onboarding/status"]) {
    assert.ok(shared.includes(endpoint), `the shared client must own ${endpoint}`);
  }
});

test("console renders the invoice QR locally with a fallback when rendering fails", () => {
  const html = fs.readFileSync(path.join(root, "console", "index.html"), "utf8");
  // The QR <img> must start hidden so an un-rendered invoice never shows a
  // broken image, and a paste-the-invoice fallback must be present.
  assert.match(html, /id="ss-qr"[^>]*\bhidden\b/, "the invoice QR must be hidden until an invoice renders it");
  assert.ok(html.includes('id="ss-qr-note"'), "the console must offer a paste-the-invoice fallback when QR rendering fails");
});
