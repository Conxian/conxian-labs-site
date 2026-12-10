const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

process.env.OFFERS_ARTIFACT_PATH = require("node:path").join(__dirname, "fixtures/derived-offers.json");
delete process.env.SESSION_SECRET;
delete process.env.GOOGLE_CLIENT_ID;
delete process.env.GOOGLE_CLIENT_SECRET;
delete process.env.MICROSOFT_CLIENT_ID;
delete process.env.MICROSOFT_CLIENT_SECRET;

const app = require("../server.js");
let server;
let base;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("an unconfigured deployment exposes no sign-in providers", async () => {
  const response = await fetch(`${base}/auth/providers`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).providers, []);
});

test("an unconfigured provider cannot start an OAuth flow", async () => {
  const response = await fetch(`${base}/auth/google`, { redirect: "manual" });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).code, "sso_not_configured");
});

test("the account API reports an anonymous visitor without inventing a session", async () => {
  const response = await fetch(`${base}/api/account`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.authenticated, false);
  assert.equal(body.account, null);
});

test("the account page is served without a provider configuration", async () => {
  const response = await fetch(`${base}/account`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Continue with your identity provider/);
});

test("the server-side auth module is never served as a static asset", async () => {
  const response = await fetch(`${base}/auth.js`);
  assert.equal(response.status, 404);
});

test("a forged session cookie is rejected", async () => {
  const response = await fetch(`${base}/api/account`, {
    headers: { cookie: "cx_session=not-a-valid-jwt" },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).authenticated, false);
});

test("a complete provider pair is advertised; an incomplete pair stays dark", async () => {
  process.env.SESSION_SECRET = "test-session-secret-that-is-long-enough-123456";
  process.env.GOOGLE_CLIENT_ID = "google-client";
  process.env.GOOGLE_CLIENT_SECRET = "google-secret";
  process.env.MICROSOFT_CLIENT_ID = "microsoft-client";
  delete process.env.MICROSOFT_CLIENT_SECRET;
  try {
    const body = await (await fetch(`${base}/auth/providers`)).json();
    assert.deepEqual(body.providers, [{ id: "google", name: "Google" }]);
  } finally {
    delete process.env.SESSION_SECRET;
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.MICROSOFT_CLIENT_ID;
  }
});

test("managed-key relays reject a malformed key before any provider call", async () => {
  const response = await fetch(`${base}/api/account/key-status`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: "not-a-key" }),
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "invalid_key");
});

test("managed-key relays stay honest when the rail is not configured", async () => {
  const response = await fetch(`${base}/api/account/key-rotate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: "cxn_agent_" + "a".repeat(32) }),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).availability, "unavailable");
});

test("account usage is hidden when the gateway has no authorized usage view", async () => {
  const response = await fetch(`${base}/api/account/usage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: "cxn_agent_" + "a".repeat(32) }),
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).available, false);
});

test("account usage reads only the tenant bound to the key", async () => {
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  const realFetch = global.fetch;
  const seen = [];
  global.fetch = async (url, opts) => {
    const target = String(url);
    seen.push(target);
    if (target.endsWith("/api/v1/agent/account")) {
      return { ok: true, json: async () => ({ tenant_id: "tenant_1", tier: "managed" }) };
    }
    if (target.endsWith("/api/v1/billing/usage/tenant_1")) {
      return { ok: true, json: async () => ({
        managed_requests: 3, relay_messages: 2, rwa_verifications: 1,
        settlement_ops: 0, rated: false,
      }) };
    }
    return realFetch(url, opts);
  };
  try {
    const response = await fetch(`${base}/api/account/usage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ apiKey: "cxn_agent_" + "a".repeat(32) }),
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.available, true);
    assert.equal(body.managed_requests, 3);
    assert.ok(seen.some(url => url.endsWith("/api/v1/billing/usage/tenant_1")));
  } finally {
    global.fetch = realFetch;
    delete process.env.MANAGED_BILLING_BASE_URL;
  }
});
