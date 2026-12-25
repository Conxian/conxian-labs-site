const express = require("express");
const compression = require("compression");
const { rateLimit } = require("express-rate-limit");
const path = require("path");
const fs = require("fs");
const dns = require("node:dns").promises;

// Loaded once at startup so the request handler does no file-system access.
const agentCard = require("./.well-known/agent-card.json");
const auth = require("./auth");
const qrcode = require("./qrcode.min.js");

const app = express();
const PORT = process.env.PORT || 3000;

// Behind the Cloudflare Worker proxy, so use the real client IP from the
// forwarded chain for rate-limit keying. `1` trusts exactly the one proxy hop.
app.set("trust proxy", 1);

app.use(compression());
app.use(express.json());

app.use((req, res, next) => {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy",
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self';");
  next();
});

// Product subdomains are all served by this one site host (see the Cloudflare
// `conxian-proxy` Worker). Landing every one of them on the same homepage
// presents four products as one undifferentiated surface, so route each host
// to its own product page. The Worker forwards the original host in
// X-Forwarded-Host; direct Render access has no such header and keeps the
// homepage.
const HOST_LANDING_ROUTES = {
  "sdk.conxian.org": "/sdk",
  "platform.conxian.org": "/operators",
  "market.conxian.org": "/commercial",
  "wallet.conxian.org": "/enterprise",
  "docs.conxian.org": "/docs",
};

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (req.path !== "/" && req.path !== "/index.html") return next();
  const forwarded = String(req.headers["x-forwarded-host"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const target = HOST_LANDING_ROUTES[forwarded];
  if (!target) return next();
  res.redirect(302, target);
});

const pageMetadata = [
  { route: "", title: "Home", desc: "Proof-first software stack for the Conxian ecosystem", priority: 1.0 },
  { route: "sdk", title: "SDK — Conxius Enclave SDK", desc: "Cross-platform enclave and key-management boundaries", priority: 0.9 },
  { route: "docs", title: "Docs — Documentation", desc: "Technical documentation for the Conxian ecosystem", priority: 0.8 },
  { route: "changelog", title: "Changelog — Conxian Labs", desc: "Dated public record of site changes with the commit or pull request behind each claim", priority: 0.5 },
  { route: "pricing", title: "Pricing & Packaging", desc: "Commercial packaging and plan matrix", priority: 0.7 },
  { route: "get-started", title: "Get Started", desc: "Gated access request and onboarding journey", priority: 0.9 },
  { route: "get-started/signup", title: "Create a free sandbox", desc: "Self-serve sign-up for a free sandbox tenant and API key", priority: 0.9 },
  { route: "console", title: "Console", desc: "Provision a managed gateway self-serve, claim your key, and look up a subscription", priority: 0.9 },
  { route: "console/card-return", title: "Card payment return", desc: "Claim the managed API key after a hosted card checkout", priority: 0.3 },
  { route: "console/payfast-return", title: "Payfast payment return", desc: "Claim the managed API key after a hosted Payfast checkout", priority: 0.3 },
  { route: "account", title: "Account", desc: "Sign in with Google or Microsoft and recover your gateway subscription", priority: 0.7 },
  { route: 'commercial', title: "Commercial Brief", desc: "Executive buyer brief and ecosystem readiness", priority: 0.8 },
  { route: 'commercial/pilot', title: "Scoped Pilot Brief", desc: "Bounded pilot narrative and evaluation criteria", priority: 0.8 },
  { route: "partners", title: "Partners", desc: "Ecosystem partners and collaborative initiatives", priority: 0.6 },
  { route: "operators", title: "Operators", desc: "Node operators and infrastructure providers", priority: 0.6 },
  { route: "bos", title: "BOS — Business Operating System", desc: "Public-safe operating model, knowledge graph, and framework", priority: 0.7 },
  { route: "enterprise", title: "Enterprise", desc: "Institutional deployment discovery and governance", priority: 0.6 },
  { route: "research", title: "Research", desc: "Research surfaces and cryptographic papers", priority: 0.6 },
  { route: "about", title: "About — Conxian Labs", desc: "Builder and operator layer around Conxian", priority: 0.5 },
  { route: "security", title: "Security — Conxian Labs", desc: "Security posture and vulnerability disclosure", priority: 0.5 },
  { route: "status", title: "Status — Conxian Labs", desc: "Live reachability of the public Conxian service surfaces", priority: 0.6 },
  { route: "privacy", title: "Privacy Policy", desc: "Data protection and privacy commitments", priority: 0.3 },
  { route: "terms", title: "Terms of Service", desc: "Legal terms governing infrastructure use", priority: 0.3 }
];

const staticPages = pageMetadata.map(p => p.route);

// The pricing page carries Service + Offer JSON-LD generated from the live
// service catalogue (managedTierView), so the structured data cannot drift from
// /api/pricing/managed. Registered before the generic static loop so it wins.
// The template is read once at startup: the file is immutable for the process
// lifetime, so a per-request disk read only adds unbounded I/O under load.
const PRICING_INDEX_PATH = path.join(__dirname, "pricing", "index.html");
const PRICING_PAGE_TEMPLATE = fs.existsSync(PRICING_INDEX_PATH)
  ? fs.readFileSync(PRICING_INDEX_PATH, "utf8")
  : null;

if (PRICING_PAGE_TEMPLATE !== null) {
  app.get("/pricing", (req, res) => {
    res.type("html").send(withPricingJsonLd(PRICING_PAGE_TEMPLATE));
  });
}

// Managed Service + Offer JSON-LD remains confined to /pricing until the
// pricing, legal, operational and independent acceptance gates are complete.

for (const p of pageMetadata) {
  const indexPath = path.join(__dirname, p.route, "index.html");
  if (fs.existsSync(indexPath)) {
    app.get(`/${p.route}`, (req, res) => {
      res.sendFile(indexPath);
    });
  }
}

// Machine-readable discovery files for autonomous agents. Served explicitly
// because express.static denies dotfiles (.well-known) and these must be
// readable at stable, spec-defined paths.
app.get("/llms.txt", (req, res) => {
  res.type("text/plain").sendFile(path.join(__dirname, "llms.txt"));
});

// RSL licensing terms: the directory URL is what /rsl.xml and llms.txt point
// at, and the gated static handler only resolves file paths, not directory
// indexes, so both forms are served explicitly.
app.get(["/ai-licensing", "/ai-licensing/"], (req, res) => {
  res.type("html").sendFile(path.join(__dirname, "ai-licensing", "index.html"));
});

app.get("/.well-known/security.txt", (req, res) => {
  res.type("text/plain").sendFile(path.join(__dirname, ".well-known", "security.txt"), { dotfiles: "allow" });
});

app.get("/.well-known/agent-card.json", (req, res) => {
  res.json(agentCard);
});

// The onboarding and auth endpoints do outbound work (subscription/intake,
// provider token exchange), so cap the per-IP request rate to bound abuse and
// accidental hammering.
const onboardingLimiter = rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.ONBOARDING_RATE_LIMIT) || 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests", code: "rate_limited" },
});

// Customer identity. Providers stay disabled until the operator supplies a
// session secret and complete OAuth client pairs; the account page then shows
// the configured buttons. No user table is written.
app.get("/auth/providers", auth.providersHandler);
app.get("/auth/logout", auth.logoutHandler);
app.get("/api/account", auth.accountHandler);
app.get("/auth/:provider", onboardingLimiter, auth.startHandler);
app.get("/auth/:provider/callback", onboardingLimiter, auth.callbackHandler);

// The repository root also holds server code, tests, CI configuration and
// internal operations documents (AGENTS.md, progress.md, DOMAIN_CUTOVER.md).
// Serving the directory wholesale published those files, including internal
// provider resource identifiers. The static handler is therefore gated to an
// allowlist of web asset types, and the internal paths and server-side files
// are denied outright. Anything not matched here falls through to the 404 page.
const PUBLIC_ASSET_EXTENSIONS = new Set([
  ".html", ".css", ".js", ".mjs",
  ".svg", ".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".ico",
  ".ttf", ".woff", ".woff2", ".otf",
  ".txt", ".xml", ".webmanifest",
]);
const DENIED_STATIC_BASENAMES = new Set([
  "server.js", "auth.js", "tailwind.config.js", "package.json", "package-lock.json",
  "render.yaml", "playwright.config.ts", "cname", "codeowners", "license",
]);
const DENIED_STATIC_PREFIXES = [
  "/scripts/", "/tests/", "/openspec/", "/.github/", "/.agents/",
  "/node_modules/", "/test-results/", "/.openhands/",
];

app.use((req, res, next) => {
  // Dynamic API endpoints are registered after this handler and are matched by
  // the trailing router, so they must pass through untouched.
  if (req.path.startsWith("/api/")) return next();

  let pathname;
  try {
    pathname = decodeURIComponent(req.path).toLowerCase();
  } catch {
    return res.status(404).sendFile(path.join(__dirname, "404.html"));
  }

  const basename = path.posix.basename(pathname);
  const extension = path.posix.extname(pathname);
  const denied =
    DENIED_STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    DENIED_STATIC_BASENAMES.has(basename) ||
    basename.endsWith(".md") ||
    !PUBLIC_ASSET_EXTENSIONS.has(extension);

  if (denied) {
    return res.status(404).sendFile(path.join(__dirname, "404.html"));
  }
  return next();
});

app.use(express.static(path.join(__dirname), {
  index: false,
  dotfiles: "deny",
}));

// Dynamic API endpoints
// Live service registry. Each entry is probed at request time so the public
// catalog reflects real reachability rather than a static declaration. Only
// public HTTPS hosts are probed; results are cached briefly to bound egress.
const SERVICE_REGISTRY = [
  { id: "bos", name: "Business Operating System (BOS)", role: "State orchestration & governance", host: "bos.conxian-labs.com", probe: "https://bos.conxian-labs.com/api/health", expect: [200], identity: "conxian-business", route: "/bos" },
  { id: "gateway", name: "Gateway (Fusion & Sentinel)", role: "Middleware & access control", host: "gateway.conxian.org", probe: "https://gateway.conxian.org/api/v1/health", expect: [200], identity: "conxian-gateway", route: "/docs" },
  { id: "nexus", name: "Conxian Nexus Proof & Price Oracle", role: "Proof & oracle layer", host: "nexus.conxian.org", probe: "https://nexus.conxian.org/health", expect: [200], identity: "conxian-nexus", route: "/research" },
];

// Published packages (market, enclave-sdk, corelibs) are libraries, not
// independently-run runtimes: they ship to registries and are consumed by the
// deployed services, so there is no separate host to probe. Their liveness is
// implied by the site being up. They are documented as libraries in
// /api/services rather than presented here as uptime targets.
//
// Any future surface that shares the public site host is still detected at
// request time (see classifyProbe) and shown honestly as an alias, so a shared
// host is never presented as an independently verified service.
const ALIAS_REGISTRY = [];

// Surfaces that exist but cannot be probed for reachability, each with the
// reason. Reported alongside the probes so the status surface covers the whole
// estate instead of only the three runtimes, without implying an uptime
// measurement that does not exist. `probed: false` is the machine-readable form
// of that distinction.
const CATALOGUE_REGISTRY = [
  { id: "market", name: "Conxian Market Settlement & Fee-Model SDK", kind: "library", route: "/commercial", reason: "Published library. Execution and settlement are not yet live, so there is no runtime to probe." },
  { id: "sdk", name: "Conxius Enclave SDK", kind: "library", route: "/sdk", reason: "Published library, consumed by services rather than hosted as a separate runtime." },
  { id: "corelibs", name: "Corelibs Cryptographic Library", kind: "library", route: "/docs", reason: "Published library, consumed by services rather than hosted as a separate runtime." },
  { id: "platform", name: "Conxius Platform", kind: "tooling", route: "/operators", reason: "Development and control-plane scaffolding. No public runtime endpoint to probe." },
  { id: "site", name: "Conxian Labs site", kind: "runtime", route: "/", reason: "This host answers the probe itself, so it cannot independently verify its own identity." },
];

// Every host the site advertises as a route, including the ones that are not
// probed over HTTP. Declared is not the same as resolved: when this was first
// measured, sdk/platform/market.conxian.org did not resolve at all while still
// being advertised. Resolving each host turns the declared routing matrix into
// a measured one, for the cost of a DNS lookup per snapshot instead of an HTTP
// request.
const ROUTE_REGISTRY = [
  { host: "nexus.conxian.org", service: "nexus" },
  { host: "gateway.conxian.org", service: "gateway" },
  { host: "sdk.conxian.org", service: "sdk" },
  { host: "platform.conxian.org", service: "platform" },
  { host: "market.conxian.org", service: "market" },
  { host: "docs.conxian.org", service: "corelibs" },
  { host: "bos.conxian-labs.com", service: "bos" },
  { host: "www.conxian-labs.com", service: "site" },
];

// Bumped when the /api/status payload changes shape, so a consumer can pin a
// version instead of discovering a field appeared by surprise.
const STATUS_SCHEMA_VERSION = "1.2";

async function resolveRoute(route) {
  const started = Date.now();
  try {
    const record = await dns.lookup(route.host);
    return {
      ...route, resolves: true, address: record.address, family: record.family,
      latencyMs: Date.now() - started,
    };
  } catch (error) {
    return {
      ...route, resolves: false, address: null, family: null,
      error: String((error && error.code) || error),
      latencyMs: Date.now() - started,
    };
  }
}


const PROBE_CACHE_MS = 30000;
// Render free instances spin down when idle and pay a cold start on the next
// request, which can exceed any single tight timeout. Probing once with a short
// timeout reported healthy-but-cold runtimes as "unreachable" and produced
// false major-outage banners. Retry within a bounded budget instead, so
// "unreachable" only means the runtime stayed unresponsive after every attempt.
//
// Warming the three services permanently is not an option: Render grants 750
// free instance-hours per workspace per month, while three always-on services
// would need roughly 2,160. So the fix belongs in how we probe and report.
const PROBE_ATTEMPTS = 3;
const PROBE_ATTEMPT_TIMEOUT_MS = 18000;
const PROBE_BACKOFF_MS = 500;
const PROBE_TOTAL_BUDGET_MS = 60000;
const SITE_IDENTITY = "conxian-labs-site";

// Optional overrides let operators tune the budget per environment, and let the
// regression tests exercise retry behaviour without waiting on real timeouts.
function probeLimits() {
  const positive = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };
  return {
    attempts: Math.floor(positive(process.env.STATUS_PROBE_ATTEMPTS, PROBE_ATTEMPTS)),
    attemptTimeoutMs: positive(process.env.STATUS_PROBE_ATTEMPT_TIMEOUT_MS, PROBE_ATTEMPT_TIMEOUT_MS),
    backoffMs: positive(process.env.STATUS_PROBE_BACKOFF_MS, PROBE_BACKOFF_MS),
    totalBudgetMs: positive(process.env.STATUS_PROBE_TOTAL_BUDGET_MS, PROBE_TOTAL_BUDGET_MS),
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Commissioning is an explicit operational decision, not inferred from a DNS
// record or a successful HTTP response. No service is assumed production by
// default. Set STATUS_PRODUCTION_SERVICES to comma-separated known IDs only
// after owner-approved, evidenced end-to-end qualification.
function productionServiceIds() {
  const candidates = new Set(SERVICE_REGISTRY.map(s => s.id));
  return new Set(String(process.env.STATUS_PRODUCTION_SERVICES || "")
    .split(",").map(v => v.trim()).filter(id => candidates.has(id)));
}
let probeCache = { at: 0, results: null, productionKey: "" };
let probeInFlight = null;

function classifyProbe(service, httpStatus, detail) {
  // A 429 is an answer from a live edge: DNS resolved, TLS completed and the
  // application edge replied. The runtime is alive and merely throttling the
  // caller, so folding it into "unreachable" reported a false major outage
  // whenever the prober itself was rate limited. Kept distinct from an expected
  // 2xx, which is the only status that can prove a verified service.
  const rateLimited = httpStatus === 429;
  const reachable = service.expect.includes(httpStatus) || rateLimited;
  const servedService = detail && typeof detail.service === "string" ? detail.service : null;
  const servedBySite = servedService === SITE_IDENTITY;
  const alias = reachable && !rateLimited && (servedBySite || ALIAS_REGISTRY.some(s => s.id === service.id));
  const safetyMode = Boolean(detail && (detail.safety_mode === true ||
    detail.status === "safety-mode" || detail.status === "safety_mode"));
  const identityMatches = servedService === service.identity;
  const verified = reachable && !rateLimited && identityMatches && !alias && !safetyMode;
  const state = alias ? "alias" : rateLimited ? "rate-limited" : !reachable ? "unreachable" :
    !identityMatches ? "unverified" : safetyMode ? "degraded" : "operational";
  return { alias, verified, reachable, rateLimited, safetyMode, servedService, identityMatches, state };
}

async function probeOnce(service, timeoutMs) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(service.probe, {
      method: "GET", signal: controller.signal, redirect: "manual",
    });
    const latencyMs = Date.now() - started;
    let detail = null;
    try {
      const responseText = (await response.text()).slice(0, 600);
      if (responseText.trim().startsWith("{")) detail = JSON.parse(responseText);
    } catch { detail = null; }
    return {
      response, detail, latencyMs,
      classification: classifyProbe(service, response.status, detail),
    };
  } finally {
    clearTimeout(timer);
  }
}

// A probe result is kept only when the runtime actually answered. An HTTP error
// status still counts as an answer (classified honestly as unreachable or
// unverified); only a transport failure or timeout is retried, because that is
// the signature of a cold free-tier instance.
async function probeService(service) {
  const limits = probeLimits();
  const started = Date.now();
  let lastError = null;
  let attempts = 0;

  while (attempts < limits.attempts) {
    const elapsed = Date.now() - started;
    if (attempts > 0 && elapsed + limits.attemptTimeoutMs > limits.totalBudgetMs) break;
    attempts += 1;
    try {
      const { response, detail, latencyMs, classification } = await probeOnce(service, limits.attemptTimeoutMs);
      return {
        ...service, ...classification, httpStatus: response.status, latencyMs,
        detail, attempts, coldStart: attempts > 1, checkedAt: new Date().toISOString(),
      };
    } catch (error) {
      lastError = error;
      if (attempts < limits.attempts) await sleep(limits.backoffMs);
    }
  }

  return {
    ...service, ...classifyProbe(service, null, null), httpStatus: null,
    latencyMs: Date.now() - started, attempts, coldStart: false,
    detail: { error: String(lastError && lastError.name ? lastError.name : lastError) },
    checkedAt: new Date().toISOString(),
  };
}

async function serviceSnapshot() {
  const now = Date.now();
  const production = productionServiceIds();
  const productionKey = [...production].sort().join(",");
  if (probeCache.results && now - probeCache.at < PROBE_CACHE_MS
    && probeCache.productionKey === productionKey) {
    return { ...probeCache.results, cached: true, ageMs: now - probeCache.at };
  }
  // Coalesce concurrent callers onto one probe sweep. Without this, a burst of
  // requests after a cache expiry would each wake the free-tier runtimes.
  if (probeInFlight && probeInFlight.productionKey === productionKey) {
    return probeInFlight.promise;
  }
  const promise = (async () => {
    const [results, routes] = await Promise.all([
      Promise.all([...SERVICE_REGISTRY, ...ALIAS_REGISTRY].map(s => probeService(s))),
      Promise.all(ROUTE_REGISTRY.map(r => resolveRoute(r))),
    ]);
    return buildSnapshot(results, production, productionKey, routes);
  })().finally(() => { probeInFlight = null; });
  probeInFlight = { productionKey, promise };
  return promise;
}

function buildSnapshot(results, production, productionKey, routes = []) {
  const commissioned = results.filter(r => production.has(r.id));
  // Rate limiting is not an outage: the edge answered and proved the runtime is
  // alive, so it must not drive the banner red the way a genuine failure does.
  const unhealthy = commissioned.filter(r => r.state !== "operational" && r.state !== "rate-limited");
  const unreachable = commissioned.filter(r => r.state === "unreachable");
  const rateLimited = commissioned.filter(r => r.state === "rate-limited");
  // `overall` is the production-commissioning answer: it only moves when a
  // commissioned runtime is unhealthy. `probeStatus` is the reachability
  // answer for every probed runtime, so an all-verified estate is not hidden
  // behind "unverified" just because no production service is commissioned.
  const overall = commissioned.length === 0 ? "unverified" :
    unhealthy.length === 0 ? "operational" :
    unreachable.length === commissioned.length ? "major-outage" : "partial-outage";
  const probeNeedsAttention = results.filter(r => r.state !== "operational");
  const probeStatus = results.length === 0 ? "unverified" :
    probeNeedsAttention.length === 0 ? "operational" :
    results.every(r => r.state === "unreachable") ? "major-outage" :
    results.some(r => r.state === "unreachable") ? "partial-outage" : "degraded";
  const probeSummary = {
    total: results.length,
    verified: results.filter(r => r.state === "operational").length,
    needsAttention: probeNeedsAttention.length,
    degraded: results.filter(r => r.state === "degraded").length,
    rateLimited: results.filter(r => r.state === "rate-limited").length,
    unreachable: results.filter(r => r.state === "unreachable").length,
  };
  const total = results.length;
  const limits = probeLimits();
  const snapshot = {
    schemaVersion: STATUS_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    // Age of this reading. 0 on a fresh sweep, and the true elapsed time when
    // the snapshot is served from cache, so a consumer can tell a 2-second-old
    // reading from a 29-second-old one instead of assuming freshness.
    ageMs: 0,
    total,
    reachable: results.filter(r => r.reachable).length,
    verified: results.filter(r => r.verified).length,
    aliases: results.filter(r => r.alias).length,
    down: results.filter(r => !r.reachable).length,
    degraded: results.filter(r => r.state !== "operational").length,
    // Services that only answered after a retry were cold, not down. Reported
    // separately so a slow free-tier wake-up is never read as an outage.
    coldStarts: results.filter(r => r.coldStart).length,
    // Throttled callers are disclosed so an observer-triggered rate limit is
    // never mistaken for a service fault.
    rateLimited: results.filter(r => r.rateLimited).length,
    probe: {
      attempts: limits.attempts,
      attemptTimeoutMs: limits.attemptTimeoutMs,
      totalBudgetMs: limits.totalBudgetMs,
    },
    // Snapshot cache lifetime, disclosed so the status page can show how fresh
    // the reading is and time its refresh to the actual cache boundary rather
    // than polling blindly.
    cacheTtlMs: PROBE_CACHE_MS,
    overall,
    // Probe-scoped view of the same sweep. A verified but uncommissioned
    // runtime is reachable and healthy; it is not a production commitment.
    probeStatus,
    probeSummary,
    production: {
      commissioned: commissioned.length,
      operational: commissioned.filter(r => r.state === "operational").length,
      degraded: commissioned.filter(r => r.state === "degraded").length,
      unreachable: unreachable.length,
      unverified: commissioned.filter(r => r.state === "unverified").length,
      rateLimited: rateLimited.length,
    },
    services: results.map(({ probe, expect, identity, ...rest }) => ({
      ...rest,
      lifecycle: production.has(rest.id) ? "production" : "uncommissioned",
    })),
    // The rest of the estate. These are deliberately not probed; `probed: false`
    // plus a stated reason is the honest form, and it stops "not listed" from
    // reading as "healthy".
    catalogue: CATALOGUE_REGISTRY.map(entry => ({ ...entry, probed: false })),
    // Declared routes, resolved. A host that does not resolve is reported as
    // such rather than presented as a working route.
    routes,
    cached: false,
  };
  probeCache = { at: Date.now(), results: snapshot, productionKey };
  return snapshot;
}

app.get("/api/status", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    res.json(await serviceSnapshot());
  } catch (error) {
    res.status(500).json({ error: "status-probe-failed", detail: String(error) });
  }
});

// Health is split into liveness and readiness, because one field cannot mean
// both. This endpoint used to answer `status: "healthy"` while also declaring
// `dependenciesVerified: false` in the same payload — a monitor reading the
// headline field went green while the site could not reach anything it depends
// on (conxian-labs-site#358).
//
// `status` is now derived from the dependency result, so `unverified` can never
// present as healthy. `liveness` answers "is the process up"; `readiness`
// answers "can it serve". A business-state answer stays 200: the App Platform
// ingress rewrites an upstream 503 into its own 504 page, so a 503 would be
// reported as an infrastructure failure rather than a state.
function healthPayload() {
  const dependenciesVerified = false;
  return {
    // Derived, not asserted. Nothing here probes the databases, so the honest
    // value is "unverified" until a real dependency check exists.
    status: dependenciesVerified ? "healthy" : "unverified",
    liveness: "alive",
    readiness: dependenciesVerified ? "ready" : "unverified",
    meaning: "status is derived from dependency verification; liveness is process-only",
    scope: "web-process",
    dependenciesVerified,
    service: "conxian-labs-site",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || "development",
    version: require("./package.json").version,
    node: process.version,
    infrastructure: {
      status: "unverified",
      // The provider is reported only when the host states it. This process runs
      // on DigitalOcean App Platform and previously claimed "Render" here, which
      // was simply false. An unreported provider is honest; a wrong one is not.
      provider: process.env.HOSTING_PROVIDER || "unreported",
      databases: ["corelibs", "Software dev kit", "Business Operating System", "market", "Gateway", "Conxian Nexus"]
    }
  };
}

app.get("/api/health", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(healthPayload());
});

// Process liveness only. A monitor that wants "is it up" points here and cannot
// accidentally read a readiness claim out of it.
app.get("/api/health/live", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    status: "alive",
    scope: "web-process",
    service: "conxian-labs-site",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Readiness. Dependencies are not probed, so this cannot claim `ready`; it
// reports `unverified` with the reason, at HTTP 200 (see the note above on 503).
app.get("/api/health/ready", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const payload = healthPayload();
  res.json({
    status: payload.readiness,
    scope: "web-process",
    dependenciesVerified: payload.dependenciesVerified,
    reason: "Dependency reachability is not probed by this process, so readiness cannot be confirmed.",
    service: payload.service,
    timestamp: payload.timestamp,
    infrastructure: payload.infrastructure,
  });
});

app.get("/api/services", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  // This catalogue used to advertise the three probed runtimes as active while
  // /api/status reported the same three as uncommissioned and overall
  // unverified. Two endpoints of the same site contradicted each other. The
  // lifecycle is now derived from the one commissioning rule
  // (STATUS_PRODUCTION_SERVICES) that /api/status uses, so the two cannot drift
  // apart again: an uncommissioned runtime is described as uncommissioned here.
  const production = productionServiceIds();
  const probed = new Map(SERVICE_REGISTRY.map(s => [s.id, s]));
  const catalogue = new Map(CATALOGUE_REGISTRY.map(s => [s.id, s]));
  const rows = [
    { id: "bos", name: "Business Operating System (BOS)", type: "State orchestration & governance", route: "/bos" },
    { id: "nexus", name: "Conxian Nexus Proof & Price Oracle", type: "Proof & oracle layer", route: "/research" },
    { id: "gateway", name: "Gateway (Fusion & Sentinel)", type: "Middleware & access control", route: "/docs" },
    { id: "market", name: "Conxian Market Settlement & Fee-Model SDK", type: "Settlement and fee-model SDK (in development)", route: "/commercial" },
    { id: "sdk", name: "Conxius Enclave SDK", type: "Cross-platform enclave and key-management interfaces", route: "/sdk" },
    { id: "corelibs", name: "Corelibs Cryptographic Library", type: "Shared protocol cryptographic primitives", route: "/docs" },
  ];
  res.json({
    schemaVersion: STATUS_SCHEMA_VERSION,
    platform: "Conxian Business-as-a-Platform (BaaP)",
    status: "unverified",
    scope: "reference-catalog",
    productionSupported: false,
    routingStatus: "intended-unverified",
    domains: {
      protocol: "conxian.org",
      corporate: "conxian-labs.com"
    },
    routingMatrix: {
      "conxian-nexus": "nexus.conxian.org",
      "conxian-gateway": "gateway.conxian.org",
      "conxius-enclave-sdk": "sdk.conxian.org",
      "conxius-platform": "platform.conxian.org",
      "conxian_market": "market.conxian.org",
      "conxian-business": "bos.conxian-labs.com",
      "conxian-labs-site": "www.conxian-labs.com"
    },
    services: rows.map(row => {
      const isProbed = probed.has(row.id);
      const lifecycle = isProbed
        ? (production.has(row.id) ? "production" : "uncommissioned")
        : "catalogued";
      return {
        ...row,
        host: isProbed ? probed.get(row.id).host : ROUTE_REGISTRY.find(r => r.service === row.id)?.host ?? null,
        // `status` is kept for existing consumers but now carries the measured
        // lifecycle instead of the old unconditional "active".
        status: lifecycle,
        lifecycle,
        probed: isProbed,
        readiness: isProbed ? "runtime" : (catalogue.get(row.id)?.kind ?? "library"),
        productionSupported: false,
      };
    }),
    // Internal topology is summarised by ROLE only. Provider resource
    // identifiers (workspace ids, database project refs) are not published:
    // they are internal identifiers per
    // conxian-business docs/DATA_CLASSIFICATION_GUARDRAILS.md. See
    // conxian-business#1817.
    infrastructureTopology: {
      status: "historical-reference",
      verified: false,
      // The site is served by DigitalOcean App Platform. Render is retired for
      // this site (AGENTS.md), so it is named as retired rather than presented
      // as the current host.
      deployPlatform: "digitalocean-app-platform",
      retiredProviders: ["render"],
      neonDatabases: ["corelibs", "Software dev kit", "Business Operating System", "market", "Gateway", "Conxian Nexus"],
      supabaseProjects: ["Conxian BOS", "Conxian-platform"]
    }
  });
});

app.get("/api/site-map", (req, res) => {
  const routes = pageMetadata.map(p => ({
    route: `/${p.route}`,
    title: p.title,
    description: p.desc,
    priority: p.priority
  }));
  res.json({ routes, total: routes.length });
});

// Managed pricing stays a design reference until this deployment can both take
// payment and deliver the service. Per ADR-009 the gateway is the single
// monetization surface; Lightning is the live rail. Internal only: card checkout
// via Paystack is registered and awaiting verification, and a Strike business
// wallet is pending; do not advertise either on public pages. The tier is
// available only when the gateway's billing base URL is configured AND the
// delivery endpoint is configured; otherwise it remains unavailable. Values are
// read at request time so a redeploy that changes the configuration takes effect.
function configuredUrl(name) {
  const value = process.env[name];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function configuredPublicHttpsUrl(name) {
  const candidate = configuredUrl(name);
  if (candidate === null) return null;

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  const hostname = parsed.hostname.toLowerCase();
  const reservedHost = hostname === "localhost"
    || hostname.endsWith(".localhost")
    || hostname === "invalid"
    || hostname.endsWith(".invalid")
    || hostname === "test"
    || hostname.endsWith(".test")
    || hostname === "example"
    || hostname.endsWith(".example")
    || ["example.com", "example.net", "example.org"].includes(hostname);

  // Managed-tier values cross a browser redirect and a provisioning trust
  // boundary. Keep private intake configuration independent from this public
  // checkout constraint.
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || reservedHost) {
    return null;
  }
  return candidate;
}

const MANAGED_TIER = {
  id: "managed",
  name: "Managed SaaS Gateway",
  schemaVersion: 1,
  monthlyUsd: 200,
  perRelayMessageUsd: 0.01,
  perRwaVerificationUsd: 0.05,
  perSettlementOpUsd: 0.1,
};

// Plans the gateway's Lightning rail accepts (sats/month). Mirrors the gateway
// billing engine so the site cannot offer a plan the gateway rejects.
const MANAGED_PLANS = {
  starter: 0,
  indie: 37700,
  business: 128000,
  enterprise: 1000000,
};

// The gateway billing base, e.g. https://gateway.conxian.org. Validated as a
// public HTTPS URL (it crosses a provisioning trust boundary) so a typo cannot
// point the site at a non-TLS or placeholder host. Unset or invalid = no rail.
function billingBase() {
  return configuredPublicHttpsUrl("MANAGED_BILLING_BASE_URL");
}

// The host the customer's agent calls once entitled. The billing rail and the
// delivery endpoint are normally the same gateway host, so when only the billing
// base is configured the base is also the endpoint. A separate
// MANAGED_GATEWAY_ENDPOINT overrides it when the delivery host differs. Requiring
// both made the rail dark while it was already live (see #1591).
function managedEndpoint() {
  return configuredPublicHttpsUrl("MANAGED_GATEWAY_ENDPOINT") || billingBase();
}

// DigitalOcean App Platform's ingress replaces an upstream 503 with its own branded
// 504 HTML page, so a truthful "not available" answer never reaches the browser as
// JSON — it arrives as an HTML error page with the wrong status. Business-state
// answers therefore return 200 with availability: "unavailable", matching
// /api/pricing/managed. A 503 here is a hosting bug, not a client error.
function unavailable(res, payload) {
  return res.status(200).json({ availability: "unavailable", ...payload });
}

// The platform publishes its own derivation of what may be sold today at
// platform/derived-offers.json. This site must not re-derive that: two gates
// drift, and the one that drifts open sells something the platform cannot
// deliver. So the site reads the artifact and can only ever NARROW the answer —
// a configured billing rail is necessary and never sufficient.
const MANAGED_OFFER_ID = "managed-gateway";
const OFFER_EVIDENCE_TTL_MS = 60_000;
const offerEvidence = {
  status: "unverified",
  source: null,
  observedAt: null,
  offers: new Map(),
  error: "not yet read",
};

function offersArtifactUrl() {
  return configuredPublicHttpsUrl("OFFERS_ARTIFACT_URL") ||
    "https://raw.githubusercontent.com/Conxian/conxius-platform/main/platform/derived-offers.json";
}

function offerEvidenceStale() {
  return offerEvidence.observedAt === null ||
    Date.now() - offerEvidence.observedAt > OFFER_EVIDENCE_TTL_MS;
}

function offersArtifactPath() {
  const candidate = process.env.OFFERS_ARTIFACT_PATH;
  return candidate && candidate.trim() ? candidate.trim() : null;
}

async function readArtifact() {
  const localPath = offersArtifactPath();
  if (localPath) return JSON.parse(require("node:fs").readFileSync(localPath, "utf8"));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(offersArtifactUrl(), {
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!response.ok) throw new Error(`artifact answered ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function refreshOfferEvidence() {
  offerEvidence.source = offersArtifactPath() || offersArtifactUrl();
  try {
    const payload = await readArtifact();
    const offers = new Map();
    for (const offer of Array.isArray(payload?.offers) ? payload.offers : []) {
      if (typeof offer?.id === "string") offers.set(offer.id, offer);
    }
    if (offers.size === 0) throw new Error("artifact carried no offers");
    offerEvidence.offers = offers;
    offerEvidence.status = "verified";
    offerEvidence.error = null;
  } catch (error) {
    // Keep the last good map but mark it unusable: stale evidence is not evidence.
    offerEvidence.status = "unverified";
    offerEvidence.error = error?.message || String(error);
  }
  offerEvidence.observedAt = Date.now();
}

async function ensureOfferEvidence() {
  // A changed source invalidates the cache: reading a different artifact while
  // reporting the old one's answer is how a stale claim survives a fix.
  const current = offersArtifactPath() || offersArtifactUrl();
  if (offerEvidenceStale() || offerEvidence.source !== current) await refreshOfferEvidence();
}

function managedTierView() {
  const base = billingBase();
  const endpoint = managedEndpoint();
  // Two independent gates, both required for *production*: the billing rail
  // (without it no invoice can be issued and no key minted) and the platform's
  // published derivation (without it the platform cannot currently deliver the
  // offer as production-supported). The site can only narrow this answer.
  const railConfigured = base !== null;
  const platformOffer = offerEvidence.status === "verified"
    ? offerEvidence.offers.get(MANAGED_OFFER_ID) || null
    : null;
  const platformAllows = platformOffer !== null && platformOffer.availability === "available";
  const available = railConfigured && platformAllows;
  // Pilot / early-access (industry-standard startup path): an operator-enabled
  // controlled launch that is SELLABLE with just the billing rail configured,
  // before the platform attests full production support. It is clearly labelled
  // and is NEVER reported as production-supported — promotion to production
  // still requires the reviewed attestation (community review + independent pen
  // test). This stops gating all revenue on perfection while competitors ship.
  const pilot = process.env.PILOT_ENABLED === "true" && railConfigured;
  const sellable = available || pilot;
  // Lightning is a real rail only when the gateway reports a connected, funded
  // backend. The operator sets this flag after the invoice-create and
  // invoice-check endpoints pass a live 1-sat diagnostic. Keeping it separate
  // from `sellable` means the card rail can be live while Lightning is not.
  const lightningAvailable = sellable && process.env.LIGHTNING_BACKEND_AVAILABLE === "true";
  return {
    ...MANAGED_TIER,
    pricingStatus: available ? "live" : pilot ? "pilot" : "reference-only",
    availability: available ? "available" : pilot ? "pilot" : "unavailable",
    productionSupported: available,
    pilot,
    lightningAvailable,
    blockedBy: available ? null : pilot ? null : railConfigured ? "platform-offer-unavailable" : "billing-rail-unconfigured",
    platformOffer: {
      id: MANAGED_OFFER_ID,
      availability: platformAllows ? "available" : "unavailable",
      source: offerEvidence.source,
      evidenceStatus: offerEvidence.status,
      error: offerEvidence.status === "verified" ? null : offerEvidence.error,
    },
    endpoint: sellable ? endpoint : null,
    // Customer-reachable services only (dogfooded 2026-12-01). `rwa-verification`
    // is live (200 verified), `metered-relay` is mounted for customers but its
    // Lightning backend is still syncing (402 until bitcoinRooted), so relay
    // stays coming-soon.
    features: sellable ? ["managed-gateway-endpoint", "settlement-ops", "rwa-verification"] : [],
    comingSoon: ["metered-relay"],
    // Card checkout is hosted by Paystack and starts per request. The Lightning
    // invoice rail is a pilot that only works with a connected, funded backend.
    checkoutUrl: null,
    paymentRail: sellable ? "card" : null,
    paymentRails: sellable ? ["card", ...(lightningAvailable ? ["lightning-pilot"] : [])] : [],
    plans: sellable ? Object.keys(MANAGED_PLANS) : [],
    x402PaymentPointer: null,
    qualificationRequired: sellable ? ["payment", "entitlement"] : ["payment", "entitlement", "runtime-provisioning"],
  };
}

// Schema.org Service + Offer for the pricing page. The offer is derived from
// managedTierView() so the structured data always matches the API descriptor:
// availability maps to schema.org ItemAvailability. No BuyAction is emitted: the
// Lightning invoice is created per request, so there is no static checkout URL to
// advertise (and a purchase that is not available is never advertised).
function pricingJsonLd() {
  const tier = managedTierView();
  const offer = {
    "@type": "Offer",
    name: tier.name,
    price: String(tier.monthlyUsd),
    priceCurrency: "USD",
    availability: tier.productionSupported
      ? "https://schema.org/InStock"
      : "https://schema.org/PreOrder",
    url: "https://www.conxian-labs.com/pricing",
  };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "https://www.conxian-labs.com/#organization",
        name: "Conxian Labs",
        url: "https://www.conxian-labs.com/",
        logo: "https://www.conxian-labs.com/Conxian-Labs_Logo.jpg",
      },
      {
        "@type": "Service",
        name: "Conxian Labs managed infrastructure",
        serviceType: "Bitcoin-native cloud infrastructure",
        provider: { "@id": "https://www.conxian-labs.com/#organization" },
        areaServed: "Global",
        url: "https://www.conxian-labs.com/pricing",
        offers: offer,
      },
    ],
  };
}

const PRICING_JSONLD_MARKER = "<!-- service-jsonld -->";

function withPricingJsonLd(html) {
  if (html.includes(PRICING_JSONLD_MARKER)) return html;
  const script = `${PRICING_JSONLD_MARKER}\n    <script type="application/ld+json">\n${JSON.stringify(pricingJsonLd(), null, 2)}\n    </script>\n`;
  return html.replace("</head>", `${script}</head>`);
}

app.get("/api/pricing/managed", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  await ensureOfferEvidence();
  res.json(managedTierView());
});

app.post("/api/onboarding/subscribe", onboardingLimiter, async (req, res) => {
  const { tier, plan, email } = req.body || {};
  if (tier !== "managed") {
    return res.status(400).json({ error: "Unsupported tier", code: "unsupported_tier" });
  }
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }
  // Default to the entry paid plan; the gateway rejects unknown plans.
  const selected = typeof plan === "string" && plan.length > 0 ? plan : "indie";
  if (!Object.prototype.hasOwnProperty.call(MANAGED_PLANS, selected)) {
    return res.status(400).json({ error: "Unsupported plan", code: "unsupported_plan", plans: Object.keys(MANAGED_PLANS) });
  }

  res.setHeader("Cache-Control", "no-store");
  await ensureOfferEvidence();
  const view = managedTierView();
  if (!view.productionSupported && !view.pilot) {
    return unavailable(res, {
      error: "Managed subscriptions are not available",
      code: "subscription_unavailable",
      tier: MANAGED_TIER.id,
      availability: "unavailable",
      checkoutUrl: null,
      x402Demand: null,
      next: "Contact the commercial team for a scoped evaluation",
    });
  }

  // Create a Lightning invoice on the gateway (ADR-009: the gateway is the
  // single monetization surface). This returns an invoice to pay; it never
  // reports a completed purchase or a provisioned key — the entitlement is
  // minted by the gateway after settlement. The site never sees the buyer's
  // payment; it only relays the invoice request.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${billingBase()}/api/v1/billing/subscribe`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan: selected }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      return res.status(502).json({
        error: "The billing rail did not issue an invoice",
        code: "invoice_unavailable",
        plan: selected,
        next: "Try again shortly, or contact the commercial team",
      });
    }
    const invoice = await response.json();
    const amountSats = Number(invoice.amount_sats);
    if (
      typeof invoice.invoice_id !== "string" || invoice.invoice_id.length === 0 ||
      typeof invoice.payment_request !== "string" || invoice.payment_request.length < 10 ||
      !Number.isSafeInteger(amountSats) || amountSats <= 0
    ) {
      return res.status(502).json({
        error: "The billing rail returned an unusable invoice",
        code: "invoice_unavailable",
        plan: selected,
        next: "Try again shortly, or contact the commercial team",
      });
    }
    return res.status(200).json({
      tier: MANAGED_TIER.id,
      plan: selected,
      availability: view.pilot ? "pilot" : "available",
      pilot: view.pilot,
      paymentRail: "lightning",
      // The bolt11 invoice is the payable artifact; the buyer pays it in any
      // Lightning wallet. `invoice_id` is what the gateway verifies against.
      invoiceId: invoice.invoice_id,
      paymentRequest: invoice.payment_request,
      amountSats,
      expiresAt: invoice.expires_at,
      term: invoice.term,
      entitlement: "pending-payment",
      next: "Pay the invoice from a Lightning wallet; your managed API key is issued after settlement",
    });
  } catch (error) {
    return res.status(502).json({
      error: "The billing rail could not be reached",
      code: "billing_unreachable",
      plan: selected,
      next: "Try again shortly, or contact the commercial team",
    });
  }
});

// Server-side SVG QR for a BOLT11 invoice. The console renders the same payload
// client-side; this endpoint is the stable image for partners and the public
// acceptance test. It never creates or stores an invoice.
app.get("/api/onboarding/invoice-qr", onboardingLimiter, (req, res) => {
  const invoice = typeof req.query.invoice === "string" ? req.query.invoice.trim() : "";
  if (!/^ln[a-z0-9]{50,2000}$/i.test(invoice)) {
    return res.status(400).json({ error: "invalid_invoice", code: "invalid_invoice" });
  }
  try {
    const qr = qrcode(0, "M");
    qr.addData(invoice);
    qr.make();
    res.set("Cache-Control", "no-store");
    res.type("image/svg+xml").send(qr.createSvgTag(4, 8));
  } catch {
    res.status(400).json({ error: "invalid_invoice", code: "invalid_invoice" });
  }
});

function siteBaseUrl(req) {
  const configured = process.env.SITE_BASE_URL && process.env.SITE_BASE_URL.trim();
  if (configured) return configured.replace(/\/+$/, "");
  const host = req.get("host");
  // Behind DigitalOcean the TLS hop is terminated at the edge, so Express sees
  // http. The gateway only accepts https callback origins; local development
  // keeps whatever scheme the request used.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host || "");
  return `${local ? req.protocol : "https"}://${host}`;
}

// Card rail: relay a self-serve checkout to the gateway's Paystack card
// checkout (the "buy" half of the card rail). The gateway owns the price and
// mints the managed key from its signed webhook after the payment settles; the
// site never takes an amount from the request and never sees the payment. This
// is the card counterpart to /api/onboarding/subscribe (Lightning). It exists so
// the managed tier can be bought by card when the Lightning node is unavailable
// (e.g. still syncing) or a customer has no Lightning wallet.
app.post("/api/onboarding/card", onboardingLimiter, async (req, res) => {
  const { tier, email, tenant_id } = req.body || {};
  if (tier !== "managed") {
    return res.status(400).json({ error: "Unsupported tier", code: "unsupported_tier" });
  }
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }

  res.setHeader("Cache-Control", "no-store");
  await ensureOfferEvidence();
  const view = managedTierView();
  const base = billingBase();
  if ((!view.productionSupported && !view.pilot) || !base) {
    return unavailable(res, {
      error: "Card checkout is not available",
      code: "card_unavailable",
      next: "Contact the commercial team for a scoped evaluation",
    });
  }
  // A per-checkout tenant id keys the minted entitlement. The browser may pass
  // one it stored, otherwise a random one is issued and returned for lookup.
  const tenant = (typeof tenant_id === "string" && tenant_id.trim().length > 0)
    ? tenant_id.trim().slice(0, 128)
    : "web-" + Math.random().toString(36).slice(2, 10);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/billing/paystack/checkout`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenant_id: tenant,
          email,
          callback_url: `${siteBaseUrl(req)}/console/card-return/`,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      return res.status(502).json({
        error: "The card rail did not start a checkout",
        code: "checkout_unavailable",
        next: "Try again shortly, or contact the commercial team",
      });
    }
    const checkout = await response.json();
    if (!checkout.authorization_url) {
      return res.status(502).json({
        error: "The card rail returned no checkout url",
        code: "checkout_unavailable",
        next: "Try again shortly, or contact the commercial team",
      });
    }
    return res.status(200).json({
      tier: MANAGED_TIER.id,
      availability: view.pilot ? "pilot" : "available",
      pilot: view.pilot,
      paymentRail: "card",
      tenantId: tenant,
      authorizationUrl: checkout.authorization_url,
      reference: checkout.reference || null,
      claimToken: checkout.claim_token || null,
      entitlement: "pending-payment",
      next: "Complete the card payment, then return here to claim your managed API key",
    });
  } catch (error) {
    return res.status(502).json({
      error: "The card rail could not be reached",
      code: "billing_unreachable",
      next: "Try again shortly, or contact the commercial team",
    });
  }
});

// Claim the key for a completed card checkout. The gateway verifies the
// Paystack transaction and returns a freshly minted key once; the claim token
// is single-use and short-lived, so a copied callback URL cannot mint keys
// indefinitely.
app.post("/api/onboarding/card/claim", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const claimToken = boundedField((req.body || {}).claimToken, 128);
  const reference = boundedField((req.body || {}).reference, 128);
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(claimToken) || !/^[A-Za-z0-9_-]{4,128}$/.test(reference)) {
    return res.status(400).json({ error: "A valid claim token and reference are required", code: "invalid_claim" });
  }
  const base = billingBase();
  if (base === null) {
    return unavailable(res, { error: "Card claims are not available", code: "claim_unavailable" });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/billing/paystack/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ claim_token: claimToken, reference }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 404) {
      return res.status(404).json({ error: "That claim was not found or has expired", code: "claim_not_found" });
    }
    if (!response.ok) {
      return res.status(502).json({ error: "The key claim could not be completed", code: "claim_failed" });
    }
    const claim = await response.json();
    if (!claim.api_key) {
      return res.status(502).json({ error: "The gateway did not return a key", code: "claim_failed" });
    }
    return res.status(200).json({
      tenantId: claim.tenant_id || null,
      endpoint: claim.endpoint_url || null,
      apiKey: claim.api_key,
      next: "Store this key now — it is shown once.",
    });
  } catch (error) {
    return res.status(502).json({ error: "The key claim service could not be reached", code: "claim_unreachable" });
  }
});

// Recover a card key from the receipt. The receipt carries the Paystack
// reference; the customer supplies the email that received it. The gateway
// verifies both against the provider, then rotates the tenant's managed key.
// This does not depend on the browser session that started the checkout.
app.post("/api/onboarding/card/recover", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const reference = boundedField((req.body || {}).reference, 128);
  const email = boundedField((req.body || {}).email, 254);
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(reference) || !email.includes("@")) {
    return res.status(400).json({ error: "A valid reference and receipt email are required", code: "invalid_recovery" });
  }
  const base = billingBase();
  if (base === null) {
    return unavailable(res, { error: "Card recovery is not available", code: "recovery_unavailable" });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/billing/paystack/recover`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reference, email }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 402) {
      return res.status(402).json({ error: "That payment has not settled yet", code: "not_settled" });
    }
    if (response.status === 403) {
      return res.status(403).json({ error: "The receipt email does not match that payment", code: "recovery_email_mismatch" });
    }
    if (response.status === 400 || response.status === 404) {
      return res.status(404).json({ error: "No settled payment matches that reference and email", code: "recovery_not_found" });
    }
    if (!response.ok) {
      return res.status(502).json({ error: "The key recovery could not be completed", code: "recovery_failed" });
    }
    const recovered = await response.json();
    if (!recovered.api_key) {
      return res.status(502).json({ error: "The gateway did not return a key", code: "recovery_failed" });
    }
    return res.status(200).json({
      tenantId: recovered.tenant_id || null,
      endpoint: recovered.endpoint_url || null,
      apiKey: recovered.api_key,
      next: "Store this key now — it is shown once. It replaces the previous key.",
    });
  } catch (error) {
    return res.status(502).json({ error: "The key recovery service could not be reached", code: "recovery_unreachable" });
  }
});

// Payfast rail: the South African counterpart to the Paystack card checkout.
// The gateway returns a signed form; the site relays the fields to the browser
// and never sees the payment. The claim token is single-use and short-lived.
app.post("/api/onboarding/payfast", onboardingLimiter, async (req, res) => {
  const { tier, email, tenant_id, name_first, name_last } = req.body || {};
  if (tier !== "managed") {
    return res.status(400).json({ error: "Unsupported tier", code: "unsupported_tier" });
  }
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }

  res.setHeader("Cache-Control", "no-store");
  await ensureOfferEvidence();
  const view = managedTierView();
  const base = billingBase();
  if ((!view.productionSupported && !view.pilot) || !base) {
    return unavailable(res, {
      error: "Payfast checkout is not available",
      code: "payfast_unavailable",
      next: "Contact the commercial team for a scoped evaluation",
    });
  }
  const tenant = (typeof tenant_id === "string" && tenant_id.trim().length > 0)
    ? tenant_id.trim().slice(0, 128)
    : "web-" + Math.random().toString(36).slice(2, 10);
  const first = boundedField(name_first, 80);
  const last = boundedField(name_last, 80);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/billing/payfast/checkout`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          tenant_id: tenant,
          email,
          ...(first ? { name_first: first } : {}),
          ...(last ? { name_last: last } : {}),
          callback_url: `${siteBaseUrl(req)}/console/payfast-return/`,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      return res.status(502).json({
        error: "The Payfast rail did not start a checkout",
        code: "checkout_unavailable",
        next: "Try again shortly, or use the card checkout",
      });
    }
    const checkout = await response.json();
    const fields = Array.isArray(checkout.fields)
      ? checkout.fields
          .filter((field) => field && typeof field.name === "string" && typeof field.value === "string")
          .map((field) => ({ name: field.name, value: field.value }))
      : [];
    let actionUrl = null;
    try {
      actionUrl = new URL(checkout.action_url);
    } catch (error) {
      actionUrl = null;
    }
    if (!actionUrl || actionUrl.protocol !== "https:" || !/(^|\.)payfast\.co\.za$/i.test(actionUrl.hostname)) {
      return res.status(502).json({
        error: "The Payfast rail returned an untrusted checkout URL",
        code: "checkout_unavailable",
      });
    }
    if (!checkout.m_payment_id || fields.length === 0) {
      return res.status(502).json({
        error: "The Payfast rail returned an incomplete checkout",
        code: "checkout_unavailable",
      });
    }
    return res.status(200).json({
      tier: MANAGED_TIER.id,
      availability: view.pilot ? "pilot" : "available",
      pilot: view.pilot,
      paymentRail: "payfast",
      tenantId: tenant,
      actionUrl: actionUrl.toString(),
      fields,
      mPaymentId: checkout.m_payment_id,
      claimToken: checkout.claim_token || null,
      entitlement: "pending-payment",
      next: "Complete the Payfast payment, then return here to claim your managed API key",
    });
  } catch (error) {
    return res.status(502).json({
      error: "The Payfast rail could not be reached",
      code: "billing_unreachable",
      next: "Try again shortly, or use the card checkout",
    });
  }
});

// Claim the key for a completed Payfast checkout. The gateway checks that the
// ITN marked the claim paid, consumes it once, and returns a fresh key.
app.post("/api/onboarding/payfast/claim", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const claimToken = boundedField((req.body || {}).claimToken, 128);
  const mPaymentId = boundedField((req.body || {}).mPaymentId, 128);
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(claimToken) || !/^[A-Za-z0-9_-]{4,128}$/.test(mPaymentId)) {
    return res.status(400).json({ error: "A valid claim token and payment id are required", code: "invalid_claim" });
  }
  const base = billingBase();
  if (base === null) {
    return unavailable(res, { error: "Payfast claims are not available", code: "claim_unavailable" });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/billing/payfast/claim`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ claim_token: claimToken, m_payment_id: mPaymentId }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 404) {
      return res.status(404).json({ error: "That claim was not found, unpaid, or has expired", code: "claim_not_found" });
    }
    if (!response.ok) {
      return res.status(502).json({ error: "The key claim could not be completed", code: "claim_failed" });
    }
    const claim = await response.json();
    if (!claim.api_key) {
      return res.status(502).json({ error: "The gateway did not return a key", code: "claim_failed" });
    }
    return res.status(200).json({
      tenantId: claim.tenant_id || null,
      endpoint: claim.endpoint_url || null,
      apiKey: claim.api_key,
      next: "Store this key now — it is shown once.",
    });
  } catch (error) {
    return res.status(502).json({ error: "The key claim service could not be reached", code: "claim_unreachable" });
  }
});

// Claim a paid subscription: relay the invoice to the gateway's verify step,
// which mints the managed API key only after it confirms settlement on-chain.
// This is the missing half of the paid loop (#1591) — without it a customer who
// paid received nothing. The site holds no payment state; the gateway is the
// sole authority on settlement and entitlement. Fail-closed: a 402 from the
// gateway means "not settled yet", never a key.
app.post("/api/onboarding/verify", onboardingLimiter, async (req, res) => {
  const { plan, invoiceId, email } = req.body || {};
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }
  if (typeof invoiceId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(invoiceId)) {
    return res.status(400).json({ error: "A valid invoice is required", code: "invalid_invoice" });
  }
  const selected = typeof plan === "string" && plan.length > 0 ? plan : "indie";
  if (!Object.prototype.hasOwnProperty.call(MANAGED_PLANS, selected)) {
    return res.status(400).json({ error: "Unsupported plan", code: "unsupported_plan", plans: Object.keys(MANAGED_PLANS) });
  }

  res.setHeader("Cache-Control", "no-store");
  await ensureOfferEvidence();
  const view = managedTierView();
  if (!view.productionSupported && !view.pilot) {
    return unavailable(res, { error: "Managed subscriptions are not available", code: "subscription_unavailable" });
  }

  // The tenant is the invoice id: the gateway binds the minted key to it, so the
  // buyer needs only the invoice id they already hold — no secret is forwarded
  // from the browser.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${billingBase()}/api/v1/billing/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plan: selected, tenant_id: invoiceId, invoice_id: invoiceId }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 402) {
      return res.status(402).json({
        code: "not_settled",
        settled: false,
        next: "The payment is not settled yet. Pay the invoice, then check again.",
      });
    }
    if (response.status === 503) {
      return unavailable(res, {
        code: "activation_unavailable",
        settled: false,
        next: "Entitlement issuance is not available right now; try again shortly.",
      });
    }
    if (!response.ok) {
      return res.status(502).json({ code: "verify_failed", settled: false, next: "Try again shortly, or contact the commercial team." });
    }
    const activation = await response.json();
    return res.status(200).json({
      tier: MANAGED_TIER.id,
      plan: selected,
      entitlement: "active",
      apiKey: activation.api_key,
      jwt: activation.jwt,
      expiresAt: activation.expires_at,
      endpoint: managedEndpoint(),
      next: "Store this key now — it is shown once. Point your agent at the managed endpoint with it.",
    });
  } catch (error) {
    return res.status(502).json({ code: "billing_unreachable", settled: false, next: "Try again shortly, or contact the commercial team." });
  }
});

// Managed-key self-service: the key is the credential, so these relays never
// accept a tenant id from the browser and never store the key. They only forward
// it to the gateway, whose managed-auth middleware is the authority.
const MANAGED_KEY_RE = /^cxn_agent_[0-9a-f]{32}$/;

async function relayManagedKey(req, res, path, method) {
  res.setHeader("Cache-Control", "no-store");
  const apiKey = typeof (req.body || {}).apiKey === "string" ? req.body.apiKey.trim() : "";
  if (!MANAGED_KEY_RE.test(apiKey)) {
    return res.status(400).json({ error: "A valid managed key is required", code: "invalid_key" });
  }
  const base = billingBase();
  if (!base) {
    return unavailable(res, { error: "Managed key self-service is not available", code: "account_unavailable" });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers: { Authorization: `Bearer ${apiKey}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (response.status === 401 || response.status === 403) {
      return res.status(401).json({ error: "That key is not active", code: "invalid_key" });
    }
    if (!response.ok) {
      return res.status(502).json({ error: "The gateway did not answer", code: "account_unreachable" });
    }
    return res.status(200).json(await response.json());
  } catch (error) {
    return res.status(502).json({ error: "The gateway did not answer", code: "account_unreachable" });
  }
}

app.post("/api/account/key-status", onboardingLimiter, (req, res) =>
  relayManagedKey(req, res, "/api/v1/agent/account", "GET"),
);

app.post("/api/account/key-rotate", onboardingLimiter, (req, res) =>
  relayManagedKey(req, res, "/api/v1/agent/keys/rotate", "POST"),
);

// Usage is operator-scoped at the gateway. The site asks the gateway for the
// tenant bound to the presented key, then reads that tenant's counters. A key
// the gateway does not authorize gets `available:false`, so the page hides the
// section instead of showing a placeholder or another tenant's numbers.
app.post("/api/account/usage", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const apiKey = typeof (req.body || {}).apiKey === "string" ? req.body.apiKey.trim() : "";
  if (!MANAGED_KEY_RE.test(apiKey)) {
    return res.status(400).json({ error: "A valid managed key is required", code: "invalid_key" });
  }
  const base = billingBase();
  if (!base) return res.status(200).json({ available: false, code: "usage_unavailable" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const accountResponse = await fetch(`${base}/api/v1/agent/account`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!accountResponse.ok) {
      return res.status(200).json({ available: false, code: "usage_unavailable" });
    }
    const account = await accountResponse.json();
    const tenantId = typeof account.tenant_id === "string" ? account.tenant_id.trim() : "";
    if (!tenantId) {
      return res.status(200).json({ available: false, code: "usage_unavailable" });
    }
    const usageResponse = await fetch(`${base}/api/v1/billing/usage/${encodeURIComponent(tenantId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    if (!usageResponse.ok) {
      return res.status(200).json({ available: false, code: "usage_unavailable" });
    }
    const usage = await usageResponse.json();
    return res.status(200).json({ ...usage, available: true });
  } catch {
    return res.status(200).json({ available: false, code: "usage_unavailable" });
  } finally {
    clearTimeout(timer);
  }
});

// Look up the live state of a managed subscription by the invoice id the buyer
// already holds. Same-origin relay to the gateway: the site holds no state and
// decides nothing, it only reports what the gateway says. Fail-closed — a buyer
// who has not settled sees `entitlement: "pending-payment"`, never a key. The
// gateway's balance endpoint is the authority on credit.
app.get("/api/onboarding/status", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const invoiceId = typeof req.query.invoiceId === "string" ? req.query.invoiceId : "";
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(invoiceId)) {
    return res.status(400).json({ error: "A valid invoice is required", code: "invalid_invoice" });
  }
  await ensureOfferEvidence();
  const view = managedTierView();
  if (!view.productionSupported && !view.pilot) {
    return unavailable(res, { error: "Managed subscriptions are not available", code: "subscription_unavailable" });
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${billingBase()}/api/v1/billing/balance?tenant_id=${encodeURIComponent(invoiceId)}`, {
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      return res.status(502).json({ code: "status_unavailable", next: "Try again shortly, or contact the commercial team." });
    }
    const balance = await response.json();
    const balanceSats = Number(balance.balance_sats) || 0;
    return res.status(200).json({
      tier: MANAGED_TIER.id,
      invoiceId,
      endpoint: managedEndpoint(),
      balanceSats,
      // A non-zero credit ledger is the only thing the gateway reports as a
      // settled entitlement. Nothing else here implies activation.
      entitlement: balanceSats > 0 ? "active" : "pending-payment",
      next: balanceSats > 0
        ? "Your subscription is active. Call the managed endpoint with your key."
        : "No settled credit yet. Pay the invoice, then claim your key.",
    });
  } catch (error) {
    return res.status(502).json({ code: "billing_unreachable", next: "Try again shortly, or contact the commercial team." });
  }
});

// Self-serve sign-up front door. The gateway exposes an open, no-token
// `POST /api/v1/signup` that provisions a free `sandbox` tenant and mints a
// key; this relays to it so the browser calls same-origin (the site's CSP is
// connect-src 'self') and no credential lives in the client. The relay is a
// faithful pass-through: it reports success only when the gateway returns a
// real api_key, and never invents a key or an entitlement. The operator token
// is never involved — the gateway's signup lane is open by design, and is
// reachable here only once the gateway sets SELF_SERVE_SIGNUP_ENABLED.
function signupBase() {
  return billingBase();
}

app.post("/api/signup", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const body = req.body || {};
  const tenantId = boundedField(body.tenantId, 64);
  const email = boundedField(body.email, 254);

  // Mirror the gateway's tenant-id rule (1-64 chars of [A-Za-z0-9_-], starting
  // alphanumeric) so an invalid id is a 400 here, not a round-trip. An empty id
  // lets the gateway assign one.
  if (tenantId && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(tenantId)) {
    return res.status(400).json({
      error: "Use 1-64 letters, numbers, hyphens or underscores, starting with a letter or number.",
      code: "invalid_tenant_id",
    });
  }
  if (email && !email.includes("@")) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }

  const base = signupBase();
  if (base === null) {
    return unavailable(res, {
      error: "Self-serve sign-up is not available on this deployment",
      code: "signup_unavailable",
      next: "Request access and the team will provision an account.",
    });
  }

  // A stable idempotency key per (client, tenant) so a double-click or a retry
  // returns the same tenant instead of provisioning a second one.
  const idempotencyKey = `site-${req.ip}-${tenantId || email || "anon"}`.slice(0, 128);

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${base}/api/v1/signup`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotency_key: idempotencyKey, tenant_id: tenantId || undefined }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 404) {
      // The gateway has not enabled its open sign-up lane.
      return unavailable(res, {
        error: "Self-serve sign-up is not enabled yet",
        code: "signup_disabled",
        next: "Request access and the team will provision an account.",
      });
    }
    if (response.status === 409) {
      return res.status(409).json({
        error: "That name is taken or the free tier is at capacity.",
        code: "signup_conflict",
      });
    }
    if (!response.ok) {
      return res.status(502).json({ error: "Sign-up could not be completed", code: "signup_failed" });
    }

    const receipt = await response.json();
    if (!receipt || typeof receipt.api_key !== "string" || receipt.api_key.length === 0) {
      return res.status(502).json({ error: "Sign-up did not return a key", code: "signup_failed" });
    }
    return res.status(200).json({
      tenantId: receipt.tenant_id,
      tier: receipt.tier,
      plan: receipt.plan,
      state: receipt.state,
      endpoint: receipt.endpoint_url,
      apiKey: receipt.api_key,
      next: "Store this key now — it is shown once. Point your agent at the endpoint with it.",
    });
  } catch (error) {
    return res.status(502).json({ error: "Sign-up could not be completed", code: "signup_failed" });
  }
});

// Gated access-request intake. Public self-serve sign-up is not enabled, so the
// site captures a request and routes it to a restricted intake system (never
// Git). The endpoint fails closed: it reports `received: true` only after the
// configured intake accepts the record, and otherwise returns a mailto fallback
// rather than implying a request was stored. The payload is never persisted in
// this process and is not written to logs.
const ACCESS_REQUEST_FALLBACK = "mailto:labs@conxian-labs.com?subject=Console%20access%20request";

function boundedField(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

app.post("/api/onboarding/request-access", onboardingLimiter, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const email = boundedField((req.body || {}).email, 254);
  const organization = boundedField((req.body || {}).organization, 120);
  const need = boundedField((req.body || {}).need, 500);

  if (!email || !email.includes("@") || email.length > 254) {
    return res.status(400).json({ error: "A valid email is required", code: "invalid_email" });
  }

  const intakeUrl = configuredUrl("ACCESS_REQUEST_ENDPOINT");
  if (intakeUrl === null) {
    return unavailable(res, {
      received: false,
      code: "intake_not_configured",
      fallbackUrl: ACCESS_REQUEST_FALLBACK,
      next: "Email the team; online requests are not enabled yet",
    });
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let accepted = false;
    try {
      const response = await fetch(intakeUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, organization, need, source: "conxian-labs-site" }),
        redirect: "manual",
        signal: controller.signal,
      });
      accepted = response.status >= 200 && response.status < 300;
    } finally {
      clearTimeout(timer);
    }
    if (!accepted) {
      return res.status(502).json({
        received: false,
        code: "intake_failed",
        fallbackUrl: ACCESS_REQUEST_FALLBACK,
        next: "Email the team; your request could not be recorded online",
      });
    }
    return res.status(200).json({
      received: true,
      message: "Request received. The team will reply by email.",
    });
  } catch (error) {
    return res.status(502).json({
      received: false,
      code: "intake_failed",
      fallbackUrl: ACCESS_REQUEST_FALLBACK,
      next: "Email the team; the request service could not be reached",
    });
  }
});

// SPA-style fallback for 404
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, "404.html"));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Conxian-Labs dynamic server running on port ${PORT}`);
    console.log(`Health check: http://localhost:${PORT}/api/health`);
  });
}

module.exports = app;
// Test-only hook: drops the cached probe snapshot so consecutive regression
// cases can exercise fresh sweeps without waiting out PROBE_CACHE_MS.
app.resetStatusProbeCache = () => {
  probeCache = { at: 0, results: null, productionKey: "" };
  probeInFlight = null;
};
