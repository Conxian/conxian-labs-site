const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const UNAVAILABLE = path.join(__dirname, "fixtures/derived-offers.json");
const AVAILABLE = path.join(__dirname, "fixtures/derived-offers-managed-available.json");
process.env.OFFERS_ARTIFACT_PATH = UNAVAILABLE;

const app = require("../server.js");

// The site may not decide what the platform can deliver. It reads the platform's
// published derivation and can only narrow that answer. A billing rail alone used
// to make the tier sellable, which is a claim the platform cannot back: today the
// derivation says 1 of 5 offers available, and managed-gateway is not one of them.
const saved = {
  MANAGED_BILLING_BASE_URL: process.env.MANAGED_BILLING_BASE_URL,
  MANAGED_GATEWAY_ENDPOINT: process.env.MANAGED_GATEWAY_ENDPOINT,
  OFFERS_ARTIFACT_PATH: process.env.OFFERS_ARTIFACT_PATH,
  HOSTING_PROVIDER: process.env.HOSTING_PROVIDER,
};
let server, base;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(e => (e ? reject(e) : resolve())));
});

function useOffer(artifact) {
  process.env.OFFERS_ARTIFACT_PATH = artifact;
}

function withRail() {
  process.env.MANAGED_BILLING_BASE_URL = "https://gateway.conxian.org";
  delete process.env.MANAGED_GATEWAY_ENDPOINT;
}

async function pricing() {
  const response = await fetch(`${base}/api/pricing/managed`);
  assert.equal(response.status, 200);
  return response.json();
}

test("a configured rail cannot open the offer when the platform says unavailable", async () => {
  useOffer(UNAVAILABLE);
  withRail();
  const view = await pricing();
  assert.equal(view.availability, "unavailable");
  assert.equal(view.productionSupported, false);
  assert.equal(view.blockedBy, "platform-offer-unavailable");
  assert.equal(view.platformOffer.availability, "unavailable");
  assert.equal(view.platformOffer.evidenceStatus, "verified");
  assert.deepEqual(view.features, []);
});

test("the offer opens only when both gates agree", async () => {
  useOffer(AVAILABLE);
  withRail();
  const view = await pricing();
  assert.equal(view.availability, "available");
  assert.equal(view.productionSupported, true);
  assert.equal(view.blockedBy, null);
  assert.equal(view.platformOffer.availability, "available");
});

test("platform evidence alone cannot open the offer without a rail", async () => {
  useOffer(AVAILABLE);
  delete process.env.MANAGED_BILLING_BASE_URL;
  const view = await pricing();
  assert.equal(view.availability, "unavailable");
  assert.equal(view.blockedBy, "billing-rail-unconfigured");
});

test("an unreadable artifact fails closed and says why", async () => {
  useOffer(path.join(os.tmpdir(), "derived-offers-does-not-exist.json"));
  withRail();
  const view = await pricing();
  assert.equal(view.availability, "unavailable");
  assert.equal(view.productionSupported, false);
  assert.equal(view.platformOffer.evidenceStatus, "unverified");
  assert.match(String(view.platformOffer.error), /ENOENT|no such file/i);
});

test("an artifact that omits the offer fails closed", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "offers-"));
  const trimmed = path.join(tmp, "derived-offers.json");
  fs.writeFileSync(
    trimmed,
    JSON.stringify({
      contractVersion: "1.0.0",
      offers: [{ id: "gateway-observability", availability: "available" }],
    })
  );
  useOffer(trimmed);
  withRail();
  const view = await pricing();
  assert.equal(view.availability, "unavailable");
  assert.equal(view.platformOffer.availability, "unavailable");
});

test("an unrelated available offer does not leak into the managed tier", async () => {
  useOffer(UNAVAILABLE);
  withRail();
  const view = await pricing();
  assert.equal(view.platformOffer.id, "managed-gateway");
  assert.equal(view.availability, "unavailable");
});

test("subscribe refuses while the platform withholds the offer", async () => {
  useOffer(UNAVAILABLE);
  withRail();
  const response = await fetch(`${base}/api/onboarding/subscribe`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ tier: "managed", plan: "indie", email: "buyer@example.invalid" }),
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.availability, "unavailable");
  assert.equal(body.checkoutUrl, null);
});

test("health does not claim a hosting provider it was not told about", async () => {
  delete process.env.HOSTING_PROVIDER;
  const body = await (await fetch(`${base}/api/health`)).json();
  assert.equal(body.infrastructure.provider, "unreported");
  assert.equal(body.infrastructure.status, "unverified");
});

test("health reports the provider when the host states it", async () => {
  process.env.HOSTING_PROVIDER = "digitalocean-app-platform";
  try {
    const body = await (await fetch(`${base}/api/health`)).json();
    assert.equal(body.infrastructure.provider, "digitalocean-app-platform");
  } finally {
    delete process.env.HOSTING_PROVIDER;
  }
});
