// Keep unit tests off the network: the artifact reader would otherwise fetch the
// platform's published derivation on first request.
process.env.OFFERS_ARTIFACT_PATH = require("node:path").join(__dirname, "fixtures/derived-offers.json");
// This suite exercises more onboarding routes than the default per-minute cap.
process.env.ONBOARDING_RATE_LIMIT = "1000";
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
// Configuration alone must never expose an unqualified purchase path.
process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
const app = require("../server.js");

const AVAILABLE_ARTIFACT = require("node:path").join(__dirname, "fixtures/derived-offers-managed-available.json");
const UNAVAILABLE_ARTIFACT = require("node:path").join(__dirname, "fixtures/derived-offers.json");
// The platform's published derivation is the second gate. Tests that expect the
// tier to be sellable must supply evidence that the platform can deliver it.
function useOffer(state) {
  process.env.OFFERS_ARTIFACT_PATH = state === "available" ? AVAILABLE_ARTIFACT : UNAVAILABLE_ARTIFACT;
}

let server, base;
before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});
const post = body => fetch(`${base}/api/onboarding/subscribe`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});
test("service catalog preserves intended routes without claiming verified deployments", async () => {
  const response = await fetch(`${base}/api/services`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.status, "unverified");
  assert.equal(body.scope, "reference-catalog");
  assert.equal(body.productionSupported, false);
  assert.equal(body.routingStatus, "intended-unverified");
  assert.deepEqual(body.services.map(({ id, route }) => [id, route]), [
    ["bos", "/bos"], ["nexus", "/research"], ["gateway", "/docs"],
    ["market", "/commercial"], ["sdk", "/sdk"], ["corelibs", "/docs"],
  ]);
  for (const service of body.services) {
    assert.equal(service.productionSupported, false);
  }
  // market/sdk/corelibs are published libraries, not independently-run
  // runtimes, so they are catalogued rather than presented as uptime targets.
  for (const id of ["market", "sdk", "corelibs"]) {
    const service = body.services.find(entry => entry.id === id);
    assert.equal(service.status, "catalogued");
    assert.equal(service.probed, false);
  }
  // The probed runtimes carry their measured lifecycle, not a blanket "active".
  // Nothing is commissioned in this environment, so they are uncommissioned —
  // which is exactly what /api/status reports for the same three.
  for (const id of ["bos", "nexus", "gateway"]) {
    const service = body.services.find(entry => entry.id === id);
    assert.equal(service.probed, true);
    assert.equal(service.lifecycle, "uncommissioned");
    assert.equal(service.status, service.lifecycle);
    assert.notEqual(service.status, "active");
  }
  assert.equal(body.infrastructureTopology.status, "historical-reference");
  assert.equal(body.infrastructureTopology.verified, false);
  assert.equal(body.routingMatrix["conxian-business"], "bos.conxian-labs.com");
});
test("health verifies only this web process", async () => {
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  // status is derived from dependency verification, so it cannot read green
  // while dependenciesVerified is false (conxian-labs-site#358).
  assert.equal(body.status, "unverified");
  assert.equal(body.liveness, "alive");
  assert.equal(body.readiness, "unverified");
  assert.equal(body.scope, "web-process");
  assert.equal(body.dependenciesVerified, false);
  assert.equal(body.infrastructure.status, "unverified");
});
test("BOS discovery page and published site map remain accessible", async () => {
  const response = await fetch(`${base}/bos`, { redirect: "manual" });
  assert.equal(response.status, 200);
  const siteMap = await (await fetch(`${base}/api/site-map`)).json();
  assert.equal(siteMap.total, siteMap.routes.length);
  assert.ok(siteMap.routes.some(({ route }) => route === "/bos"));
  assert.ok(siteMap.routes.some(({ route }) => route === "/enterprise"));
  assert.equal((await fetch(`${base}/enterprise`)).status, 200);
});
test("pricing preserves reference amounts without a live offer or payment pointer", async () => {
  delete process.env.MANAGED_BILLING_BASE_URL;
  const response = await fetch(`${base}/api/pricing/managed`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.monthlyUsd, 200);
  assert.equal(body.pricingStatus, "reference-only");
  assert.equal(body.availability, "unavailable");
  assert.equal(body.productionSupported, false);
  for (const field of ["endpoint", "checkoutUrl", "x402PaymentPointer"]) assert.equal(body[field], null);
  assert.deepEqual(body.features, []);
});
test("valid signup cannot report purchase, entitlement or provisioning success", async () => {
  delete process.env.MANAGED_BILLING_BASE_URL;
  const response = await post({ tier: "managed", email: "buyer@example.invalid" });
  assert.equal(response.status, 200, "the host rewrites 503 into an HTML 504 page, so state answers are 200");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.code, "subscription_unavailable");
  assert.equal(body.checkoutUrl, null);
  assert.equal(body.x402Demand, null);
  assert.equal(body.availability, "unavailable");
  for (const field of ["apiKey", "license", "entitlement", "provisioned"]) assert.equal(body[field], undefined);
});
test("unconfigured checkout remains unavailable", async () => {
  delete process.env.MANAGED_BILLING_BASE_URL;
  assert.equal((await post({ tier: "managed", email: "buyer@example.invalid" })).status, 200);
});
test("invalid tier keeps its validation error", async () => {
  const response = await post({ tier: "unsupported", email: "buyer@example.invalid" });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "unsupported_tier");
});
test("invalid email keeps its validation error", async () => {
  const response = await post({ tier: "managed", email: "invalid" });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_email");
});
test("health and static pricing remain accessible", async () => {
  for (const path of ["/api/health", "/pricing"]) {
    const response = await fetch(base + path);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    await response.arrayBuffer();
  }
});
test("a billing base with platform evidence is a complete offer, endpoint defaulting to the base", async () => {
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  delete process.env.MANAGED_GATEWAY_ENDPOINT;
  const body = await (await fetch(`${base}/api/pricing/managed`)).json();
  assert.equal(body.productionSupported, true);
  assert.equal(body.availability, "available");
  assert.equal(body.endpoint, "https://gateway.conxian.org");
  assert.equal(body.checkoutUrl, null);
  // The rail is live, so subscribe relays an invoice rather than refusing.
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/subscribe")) {
      return { ok: true, json: async () => ({
        invoice_id: "inv_x", payment_request: "lnbc1u1p...", amount_sats: 37700,
        expires_at: 1893456000, term: "monthly",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await post({ tier: "managed", email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
  } finally {
    global.fetch = realFetch;
  }
});
test("a fully configured deployment relays a Lightning invoice without claiming entitlement", async () => {
  useOffer("available");
  process.env.LIGHTNING_BACKEND_AVAILABLE = "true";
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  process.env.MANAGED_GATEWAY_ENDPOINT = "https://api.conxian-labs.com/api/v1/agent";
  const pricing = await (await fetch(`${base}/api/pricing/managed`)).json();
  assert.equal(pricing.productionSupported, true);
  assert.equal(pricing.availability, "available");
  assert.equal(pricing.paymentRail, "card");
  assert.deepEqual(pricing.paymentRails, ["card", "lightning-pilot"]);
  assert.equal(pricing.lightningAvailable, true);
  assert.equal(pricing.checkoutUrl, null);

  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/subscribe")) {
      return { ok: true, json: async () => ({
        invoice_id: "inv_x", payment_request: "lnbc1u1p...", amount_sats: 37700,
        expires_at: 1893456000, term: "monthly",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await post({ tier: "managed", plan: "indie", email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.paymentRequest, "lnbc1u1p...");
    assert.equal(body.amountSats, 37700);
    assert.equal(body.entitlement, "pending-payment");
    for (const field of ["apiKey", "license", "provisioned"]) assert.equal(body[field], undefined);
  } finally {
    global.fetch = realFetch;
    delete process.env.MANAGED_GATEWAY_ENDPOINT;
    delete process.env.LIGHTNING_BACKEND_AVAILABLE;
  }
});

test("a zero or unusable invoice is refused, not relayed", async () => {
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const realFetch = global.fetch;
  const payloads = [
    { invoice_id: "inv_zero", payment_request: "lnbc1u1p...", amount_sats: 0, expires_at: 1893456000, term: "monthly" },
    { invoice_id: "inv_empty", payment_request: "", amount_sats: 37700, expires_at: 1893456000, term: "monthly" },
  ];
  try {
    for (const payload of payloads) {
      global.fetch = async (url, opts) => String(url).includes("/api/v1/billing/subscribe")
        ? { ok: true, json: async () => payload }
        : realFetch(url, opts);
      const response = await post({ tier: "managed", email: "buyer@example.invalid" });
      assert.equal(response.status, 502);
      const body = await response.json();
      assert.equal(body.code, "invoice_unavailable");
      assert.equal(body.paymentRequest, undefined);
    }
  } finally {
    global.fetch = realFetch;
    delete process.env.MANAGED_BILLING_BASE_URL;
  }
});

test("Lightning is not advertised when the gateway backend is not funded", async () => {
  delete process.env.LIGHTNING_BACKEND_AVAILABLE;
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const pricing = await (await fetch(`${base}/api/pricing/managed`)).json();
  assert.equal(pricing.paymentRail, "card");
  assert.deepEqual(pricing.paymentRails, ["card"]);
  assert.equal(pricing.lightningAvailable, false);
});

test("invoice QR endpoint returns SVG for a BOLT11 invoice and rejects junk", async () => {
  const invoice = "lnbc2500u1pvjluezpp5qqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqqqsyqcyq5rqwzqfqypqdq5xysxxatsyp3k7enxv4jsxqzpuaztrnwngzn3kdzw5hydlzf03qdgm2hdq27cqv3agm2awhz5se903vruatfhq77w3ls4evs3ch9zw97j25emudupq63nyw24cg27h2rspfj9srp";
  const ok = await fetch(`${base}/api/onboarding/invoice-qr?invoice=${encodeURIComponent(invoice)}`);
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get("content-type"), /image\/svg\+xml/);
  assert.match(await ok.text(), /^<svg/);
  const bad = await fetch(`${base}/api/onboarding/invoice-qr?invoice=not-an-invoice`);
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).code, "invalid_invoice");
});

const postAccess = body => fetch(`${base}/api/onboarding/request-access`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
});

test("a configured deployment relays a Paystack card checkout without claiming entitlement", async () => {
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const postCard = body => fetch(`${base}/api/onboarding/card`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const realFetch = global.fetch;
  let seenBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/paystack/checkout")) {
      seenBody = JSON.parse(opts.body);
      return { ok: true, json: async () => ({
        authorization_url: "https://checkout.paystack.com/x", reference: "T1", mode: "oneoff",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await postCard({ tier: "managed", plan: "business", email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.paymentRail, "card");
    assert.equal(body.authorizationUrl, "https://checkout.paystack.com/x");
    assert.equal(body.entitlement, "pending-payment");
    assert.ok(body.tenantId, "a tenant id keys the minted entitlement");
    // The site never sends an amount: the gateway owns the price.
    assert.equal(seenBody.amount, undefined);
    assert.equal(seenBody.tenant_id, body.tenantId);
    assert.match(seenBody.callback_url, /^https?:\/\/[^/]+\/console\/card-return\/$/);
    for (const field of ["apiKey", "license", "provisioned"]) assert.equal(body[field], undefined);
  } finally {
    global.fetch = realFetch;
  }
});

test("a configured deployment relays a Payfast signed form without claiming entitlement", async () => {
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const postPayfast = body => fetch(`${base}/api/onboarding/payfast`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const realFetch = global.fetch;
  let seenBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/payfast/checkout")) {
      seenBody = JSON.parse(opts.body);
      return { ok: true, json: async () => ({
        action_url: "https://sandbox.payfast.co.za/eng/process",
        fields: [
          { name: "merchant_id", value: "10000100" },
          { name: "signature", value: "f103e22c0418655fb03991538c51bfd5" },
        ],
        m_payment_id: "cxpf_test",
        claim_token: "ct_test",
        mode: "oneoff",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await postPayfast({ tier: "managed", email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.paymentRail, "payfast");
    assert.equal(body.actionUrl, "https://sandbox.payfast.co.za/eng/process");
    assert.equal(body.mPaymentId, "cxpf_test");
    assert.equal(body.entitlement, "pending-payment");
    assert.equal(seenBody.amount, undefined, "the site never sends an amount");
    assert.equal(seenBody.tenant_id, body.tenantId);
    assert.match(seenBody.callback_url, /\/console\/payfast-return\/$/);
    for (const field of ["apiKey", "license", "provisioned"]) assert.equal(body[field], undefined);
  } finally {
    global.fetch = realFetch;
  }
});

test("Payfast checkout rejects an untrusted action URL", async () => {
  useOffer("available");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/payfast/checkout")) {
      return { ok: true, json: async () => ({
        action_url: "https://evil.example/eng/process",
        fields: [{ name: "merchant_id", value: "10000100" }],
        m_payment_id: "cxpf_test",
        claim_token: "ct_test",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await fetch(`${base}/api/onboarding/payfast`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ tier: "managed", email: "buyer@example.invalid" }),
    });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.code, "checkout_unavailable");
    assert.equal(body.apiKey, undefined);
  } finally {
    global.fetch = realFetch;
  }
});

test("Payfast claim relays the one-time token and payment id", async () => {
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const realFetch = global.fetch;
  let seenBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/payfast/claim")) {
      seenBody = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({
        tenant_id: "web-123",
        api_key: "cxn_agent_live_once",
        endpoint_url: "https://api.conxian-labs.com/api/v1/agent?tenant=web-123",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await fetch(`${base}/api/onboarding/payfast/claim`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ claimToken: "abcdefghijklmnopqrstuvwx", mPaymentId: "cxpf_test" }),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(body.tenantId, "web-123");
    assert.equal(body.apiKey, "cxn_agent_live_once");
    assert.equal(seenBody.claim_token, "abcdefghijklmnopqrstuvwx");
    assert.equal(seenBody.m_payment_id, "cxpf_test");
  } finally {
    global.fetch = realFetch;
  }
});

test("Payfast claim rejects a malformed token before any provider call", async () => {
  const response = await fetch(`${base}/api/onboarding/payfast/claim`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ claimToken: "short", mPaymentId: "cxpf_test" }),
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_claim");
});

test("card recovery relays the receipt reference and email without holding the key", async () => {
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const postRecover = body => fetch(`${base}/api/onboarding/card/recover`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const realFetch = global.fetch;
  let seenBody = null;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/paystack/recover")) {
      seenBody = JSON.parse(opts.body);
      return { ok: true, status: 200, json: async () => ({
        tenant_id: "web-123", api_key: "cxn_agent_live_once", endpoint_url: "https://api.conxian-labs.com/api/v1/agent?tenant=web-123",
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await postRecover({ reference: "cxcard_abc123", email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = await response.json();
    assert.equal(body.tenantId, "web-123");
    assert.equal(body.apiKey, "cxn_agent_live_once");
    assert.equal(seenBody.reference, "cxcard_abc123");
    assert.equal(seenBody.email, "buyer@example.invalid");
  } finally {
    global.fetch = realFetch;
  }
});

test("card recovery maps an unverified receipt to a non-key answer", async () => {
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const realFetch = global.fetch;
  global.fetch = async (url, opts) => {
    if (String(url).includes("/api/v1/billing/paystack/recover")) {
      return { ok: false, status: 403, json: async () => ({ error: "mismatch" }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await fetch(`${base}/api/onboarding/card/recover`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ reference: "cxcard_abc123", email: "buyer@example.invalid" }),
    });
    assert.equal(response.status, 403);
    const body = await response.json();
    assert.equal(body.code, "recovery_email_mismatch");
    assert.equal(body.apiKey, undefined);
  } finally {
    global.fetch = realFetch;
  }
});

test("card recovery rejects a malformed reference before any provider call", async () => {
  const response = await fetch(`${base}/api/onboarding/card/recover`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ reference: "x", email: "buyer@example.invalid" }),
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_recovery");
});

test("card checkout rejects an invalid email before any provider call", async () => {
  const response = await fetch(`${base}/api/onboarding/card`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ tier: "managed", email: "nope" }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.code, "invalid_email");
});

test("pilot mode is sellable but never reported as production-supported", async () => {
  // Platform offer unavailable (no independent review yet) + operator enables pilot.
  useOffer("unavailable");
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  process.env.PILOT_ENABLED = "true";
  try {
    const pricing = await (await fetch(`${base}/api/pricing/managed`)).json();
    assert.equal(pricing.availability, "pilot");
    assert.equal(pricing.pilot, true);
    assert.equal(pricing.productionSupported, false, "a pilot is never production-supported");
  } finally {
    delete process.env.PILOT_ENABLED;
  }
});


test("request-access fails closed when online intake is unconfigured", async () => {
  delete process.env.ACCESS_REQUEST_ENDPOINT;
  const response = await postAccess({ email: "buyer@example.invalid", organization: "ACME", need: "gateway" });
  assert.equal(response.status, 200, "the host rewrites 503 into an HTML 504 page, so state answers are 200");
  assert.equal(response.headers.get("cache-control"), "no-store");
  const body = await response.json();
  assert.equal(body.received, false);
  assert.equal(body.code, "intake_not_configured");
  assert.match(body.fallbackUrl, /^mailto:labs@conxian-labs\.com/);
  // The response must not echo the submitted personal data.
  assert.equal(JSON.stringify(body).includes("buyer@example.invalid"), false);
  assert.equal(JSON.stringify(body).includes("ACME"), false);
  // The message is customer-facing: it must not leak internal deployment
  // vocabulary (the intake is a private integration, not a customer concept).
  assert.equal(/deployment|intake/i.test(body.next), false, "the fallback copy must stay customer-safe");
});

test("request-access validates the email before any intake call", async () => {
  const response = await postAccess({ email: "invalid" });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_email");
});

test("request-access reports received only after the intake accepts", async () => {
  const http = require("node:http");
  const intake = http.createServer((req, res) => {
    assert.equal(req.method, "POST");
    res.statusCode = 204;
    res.end();
  });
  await new Promise(resolve => intake.listen(0, "127.0.0.1", resolve));
  process.env.ACCESS_REQUEST_ENDPOINT = `http://127.0.0.1:${intake.address().port}/intake`;
  try {
    const response = await postAccess({ email: "buyer@example.invalid" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.received, true);
    for (const field of ["apiKey", "entitlement", "provisioned", "license"]) assert.equal(body[field], undefined);
  } finally {
    intake.close();
    delete process.env.ACCESS_REQUEST_ENDPOINT;
  }
});

test("request-access does not claim receipt when the intake rejects", async () => {
  const http = require("node:http");
  const intake = http.createServer((req, res) => { res.statusCode = 500; res.end(); });
  await new Promise(resolve => intake.listen(0, "127.0.0.1", resolve));
  process.env.ACCESS_REQUEST_ENDPOINT = `http://127.0.0.1:${intake.address().port}/intake`;
  try {
    const response = await postAccess({ email: "buyer@example.invalid" });
    assert.equal(response.status, 502);
    const body = await response.json();
    assert.equal(body.received, false);
    assert.equal(body.code, "intake_failed");
    assert.match(body.fallbackUrl, /^mailto:/);
    assert.equal(/deployment|intake/i.test(body.next), false, "the failure copy must stay customer-safe");
  } finally {
    intake.close();
    delete process.env.ACCESS_REQUEST_ENDPOINT;
  }
});
