// Guards the whole-estate view of /api/status and the agreement between
// /api/status and /api/services.
//
// Both endpoints used to describe the same three runtimes differently:
// /api/services said `status: "active"` while /api/status said
// `lifecycle: "uncommissioned"` and `overall: "unverified"`. A reader taking
// the catalogue at face value would have concluded three services were live.
// These tests fail if the two ever drift apart again.
process.env.OFFERS_ARTIFACT_PATH = require("node:path").join(__dirname, "fixtures/derived-offers.json");
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const realFetch = global.fetch;
const realProduction = process.env.STATUS_PRODUCTION_SERVICES;
const realLimits = {
  attempts: process.env.STATUS_PROBE_ATTEMPTS,
  timeout: process.env.STATUS_PROBE_ATTEMPT_TIMEOUT_MS,
  backoff: process.env.STATUS_PROBE_BACKOFF_MS,
  budget: process.env.STATUS_PROBE_TOTAL_BUDGET_MS,
};
// Nothing is commissioned, which is the real deployed state.
process.env.STATUS_PRODUCTION_SERVICES = "";
process.env.STATUS_PROBE_ATTEMPTS = "1";
process.env.STATUS_PROBE_ATTEMPT_TIMEOUT_MS = "50";
process.env.STATUS_PROBE_BACKOFF_MS = "1";
process.env.STATUS_PROBE_TOTAL_BUDGET_MS = "5000";

const app = require("../server.js");
let server, base;

before(async () => {
  // The probe targets are the only outbound calls stubbed here. DNS is left
  // real: the routes block is supposed to report the actual resolution state,
  // and a test that forced it would stop testing that.
  global.fetch = async (url, init) => {
    const target = String(url);
    if (target.startsWith("http://127.0.0.1")) return realFetch(url, init);
    const identities = {
      "https://bos.conxian-labs.com/api/health": "conxian-business",
      "https://gateway.conxian.org/api/v1/health": "conxian-gateway",
      "https://nexus.conxian.org/health": "conxian-nexus",
    };
    const service = identities[target];
    return {
      status: 200,
      text: async () => JSON.stringify({ service, status: "healthy" }),
    };
  };
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  global.fetch = realFetch;
  const restore = {
    STATUS_PRODUCTION_SERVICES: realProduction,
    STATUS_PROBE_ATTEMPTS: realLimits.attempts,
    STATUS_PROBE_ATTEMPT_TIMEOUT_MS: realLimits.timeout,
    STATUS_PROBE_BACKOFF_MS: realLimits.backoff,
    STATUS_PROBE_TOTAL_BUDGET_MS: realLimits.budget,
  };
  for (const [key, value] of Object.entries(restore)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
});

const getJson = async path => (await fetch(base + path)).json();

test("/api/services never reports an uncommissioned runtime as active", async () => {
  const services = await getJson("/api/services");
  const status = await getJson("/api/status");
  const byId = new Map(status.services.map(s => [s.id, s]));
  for (const row of services.services) {
    assert.notEqual(row.status, "active", `${row.id} must not be advertised as active`);
    assert.equal(typeof row.probed, "boolean", `${row.id} must state whether it is probed`);
    if (!row.probed) {
      assert.equal(row.status, "catalogued", `${row.id} is a catalogued surface`);
      continue;
    }
    const live = byId.get(row.id);
    assert.ok(live, `${row.id} is probed so /api/status must describe it`);
    assert.equal(row.status, live.lifecycle, `${row.id}: catalogue status must match the measured lifecycle`);
    assert.equal(row.lifecycle, live.lifecycle, `${row.id}: lifecycle must match /api/status`);
  }
});

test("/api/services does not describe Market as an engine", async () => {
  const services = await getJson("/api/services");
  const market = services.services.find(s => s.id === "market");
  assert.ok(market, "market must be catalogued");
  assert.ok(!/engine/i.test(market.name), "market name must not claim an engine");
  assert.ok(!/engine/i.test(market.type), "market type must not claim an engine");
  assert.match(market.name, /SDK/, "market is a settlement and fee-model SDK");
});

test("/api/services does not present a retired provider as the current host", async () => {
  const services = await getJson("/api/services");
  const topology = services.infrastructureTopology;
  assert.equal(topology.renderHost, undefined, "Render is retired; it must not be reported as the host");
  assert.equal(topology.deployPlatform, "digitalocean-app-platform");
  assert.ok(Array.isArray(topology.retiredProviders) && topology.retiredProviders.includes("render"));
});

test("/api/status reports a schema version and the age of the reading", async () => {
  const status = await getJson("/api/status");
  assert.match(status.schemaVersion, /^\d+\.\d+$/);
  assert.equal(typeof status.ageMs, "number");
  assert.ok(status.ageMs >= 0);
  // The second read is served from the snapshot cache and must disclose that.
  const cached = await getJson("/api/status");
  assert.equal(cached.cached, true);
  assert.equal(typeof cached.ageMs, "number");
});

test("/api/status lists every surface that is not probed, with a reason", async () => {
  const status = await getJson("/api/status");
  assert.ok(Array.isArray(status.catalogue));
  assert.ok(status.catalogue.length > 0, "the catalogue must not be empty");
  const ids = status.catalogue.map(c => c.id);
  for (const required of ["market", "sdk", "corelibs", "platform"]) {
    assert.ok(ids.includes(required), `catalogue must include ${required}`);
  }
  for (const entry of status.catalogue) {
    assert.equal(entry.probed, false, `${entry.id} must be marked probed:false`);
    assert.ok(typeof entry.reason === "string" && entry.reason.length > 20, `${entry.id} must carry a stated reason`);
    // A catalogued surface must never be presented as verified or operational.
    assert.equal(entry.verified, undefined);
    assert.equal(entry.state, undefined);
  }
  // Catalogue and probe set must not overlap: a surface is one or the other.
  const probedIds = new Set(status.services.map(s => s.id));
  for (const id of ids) {
    assert.ok(!probedIds.has(id), `${id} cannot be both probed and catalogued`);
  }
});

test("platform.conxian.org lands on the operators surface", async () => {
  const response = await fetch(`${base}/`, {
    headers: { "x-forwarded-host": "platform.conxian.org" },
    redirect: "manual",
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "/operators");
});

test("/api/status reports every advertised route with a measured resolution", async () => {
  const status = await getJson("/api/status");
  assert.ok(Array.isArray(status.routes));
  const hosts = status.routes.map(r => r.host);
  for (const required of [
    "nexus.conxian.org", "gateway.conxian.org", "sdk.conxian.org",
    "platform.conxian.org", "market.conxian.org", "docs.conxian.org",
    "bos.conxian-labs.com", "www.conxian-labs.com",
  ]) {
    assert.ok(hosts.includes(required), `routes must cover ${required}`);
  }
  for (const route of status.routes) {
    assert.equal(typeof route.resolves, "boolean", `${route.host} must report a measured resolution`);
    assert.equal(typeof route.latencyMs, "number");
    if (route.resolves) {
      assert.ok(route.address, `${route.host} resolved so it must carry an address`);
    } else {
      assert.equal(route.address, null);
      assert.ok(route.error, `${route.host} did not resolve so it must carry an error code`);
    }
  }
});

test("the catalogue does not change the outage calculation", async () => {
  // Only commissioned runtimes drive `overall`; catalogued surfaces must not.
  const status = await getJson("/api/status");
  assert.equal(status.production.commissioned, 0);
  assert.equal(status.overall, "unverified");
  assert.equal(status.catalogue.length > 0, true);
});

test("health cannot claim healthy while dependencies are unverified", async () => {
  // conxian-labs-site#358: the payload said `healthy` and `unverified` at once.
  const health = await getJson("/api/health");
  assert.equal(health.dependenciesVerified, false);
  assert.notEqual(health.status, "healthy", "status must be derived from dependency verification");
  assert.equal(health.status, health.readiness);
  assert.equal(health.liveness, "alive");
});

test("liveness and readiness are separate endpoints with separate meanings", async () => {
  const live = await fetch(base + "/api/health/live");
  assert.equal(live.status, 200);
  const liveBody = await live.json();
  assert.equal(liveBody.status, "alive");
  assert.equal(liveBody.dependenciesVerified, undefined, "liveness must not carry a readiness claim");

  const ready = await fetch(base + "/api/health/ready");
  // Business state, not an infrastructure failure: the App Platform ingress
  // rewrites an upstream 503 into its own 504 page.
  assert.equal(ready.status, 200);
  const readyBody = await ready.json();
  assert.equal(readyBody.status, "unverified");
  assert.equal(readyBody.dependenciesVerified, false);
  assert.ok(readyBody.reason && readyBody.reason.length > 20);
});
