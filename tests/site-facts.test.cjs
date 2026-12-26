const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// The public site is a proof-first surface: every claim must trace to a real
// artifact. This guards the drift that an org-wide audit found — a repo link
// that 404s, a wrong license, a retired product name, and stale deployment
// configuration — so the same mistakes cannot silently return.
const root = path.join(__dirname, "..");

function read(rel) {
    return fs.readFileSync(path.join(root, rel), "utf8");
}

function walkHtml(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkHtml(full, out);
        else if (entry.name.endsWith(".html")) out.push(full);
    }
    return out;
}

const markup = () => walkHtml(root).map(f => ({ file: path.relative(root, f), html: fs.readFileSync(f, "utf8") }));

test("no markup links to the non-existent conxian-market repository", () => {
    const offenders = markup().filter(({ html }) => html.includes("github.com/Conxian/conxian-market"));
    assert.deepEqual(offenders.map(o => o.file), [], "the market repo is Conxian/conxian_market (underscore); the hyphen path 404s");
});

test("Nexus is described as AGPL-3.0, not BUSL-1.1", () => {
    for (const file of ["about/index.html", "docs/index.html", "research/index.html"]) {
        const html = read(file);
        assert.ok(!/BUSL/i.test(html), `${file} still claims a BUSL license; the nexus LICENSE is AGPL-3.0`);
    }
    assert.match(read("about/index.html"), /AGPL-3\.0/);
});

test("the retired 'Conclave SDK' name is not used as a public product label", () => {
    const offenders = markup().filter(({ html }) => /Conclave SDK/.test(html));
    assert.deepEqual(offenders.map(o => o.file), [], "the canonical product name is Conxius Enclave SDK");
});

test("the homepage repository count matches the live public org repo count", () => {
    // 12 public repos in the Conxian org (GET /orgs/Conxian/repos?type=public, 2026-12-03).
    // The org total is 15: 12 public + 3 private. This count drifted once already:
    // it read 11 while the org had 12, because governance-provider was added after
    // the previous measurement. Re-measure the endpoint before changing this pin.
    assert.match(read("index.html"), /cx-trust-num">12<\/span><span class="cx-trust-label">Public repositories/);
});

test("README does not present Render as the production host or Market as an engine", () => {
    // The README still named Render as the authoritative production host and
    // described market/bos as "Engine"s after AGENTS.md had recorded Render as
    // retired and the page copy had dropped the engine framing.
    const readme = read("README.md");
    assert.ok(!/Authoritative production host\*\*:\s*Render/i.test(readme), "Render is retired; DigitalOcean App Platform is the host");
    assert.ok(!/Liquidity Engine/.test(readme), "README must not call Market a liquidity engine");
    assert.ok(!/Execution Engine/.test(readme), "README must not call BOS an execution engine");
    assert.ok(!/Live BaaP service pillar directory/.test(readme), "the catalogue reports unverified, not live");
});

test("render.yaml documents the Lightning rail, not a retired Merchant-of-Record key", () => {
    const yaml = read("render.yaml");
    assert.ok(!yaml.includes("MERCHANT_CHECKOUT_URL"), "render.yaml still declares the retired card-checkout key");
    assert.ok(yaml.includes("MANAGED_BILLING_BASE_URL"), "render.yaml must declare the managed billing base");
});

test("every page uses the lightweight SVG favicon", () => {
    const offenders = markup().filter(({ html }) => /rel="icon"[^>]*\.jpg/.test(html));
    assert.deepEqual(offenders.map(o => o.file), [], "favicons must be favicon.svg, not the multi-megabyte JPEG");
});

test("no public page links to the private conxian-business repository", () => {
    // conxian-business is private, so every link to it 404s for a real visitor.
    // The BOS page describes its artifacts instead of linking into the internal
    // control plane (see the conxian-evidence-claims skill).
    const offenders = markup().filter(({ html }) => html.includes("github.com/Conxian/conxian-business"));
    assert.deepEqual(offenders.map(o => o.file), [], "public pages must not link to the private conxian-business repo");
});

test("org facts in AGENTS.md match the live public org", () => {
    const agents = read("AGENTS.md");
    const publicLine = agents.split("\n").find((line) => line.includes("Public org repos"));
    assert.ok(publicLine, "AGENTS.md must document the public org repos");
    assert.ok(publicLine.includes("conxian-org-site"), "conxian-org-site is public and must be listed");
    assert.match(publicLine, /conxian-business` is \*\*private\*\*/, "conxian-business must be labelled private, not listed as public");
    assert.match(agents, /conxian-org-site`\s+\*\*Apache-2\.0\*\*/, "conxian-org-site is Apache-2.0, not MIT");
});

test("every marketing page uses a surface count that matches its own list", () => {
    // The homepage enumerates six cards; the commercial brief enumerates five
    // buyer surfaces. A neighbour page must not contradict either with a stale
    // third number (partners previously said "Four").
    assert.ok(!/Four public surfaces/.test(read("partners/index.html")), "partners must not state a stale surface count");
    assert.match(read("partners/index.html"), /Five public software surfaces/);
    assert.match(read("commercial/index.html"), /Five active surfaces/);
    assert.match(read("index.html"), /cx-trust-num">6<\/span><span class="cx-trust-label">Software surfaces/);
});

test("pricing shows no figure the service catalogue does not carry", () => {
    // $200 traces to MANAGED_TIER.monthlyUsd in server.js; $2,500 was an
    // invented figure with no backing configuration.
    const html = read("pricing/index.html");
    assert.ok(!html.includes("2,500"), "pricing must not print an unbacked $2,500 figure");
    assert.ok(read("server.js").includes("monthlyUsd: 200"), "the advertised managed price must trace to the catalogue");
});

test("security page does not assert a bug bounty or blanket audits", () => {
    const html = read("security/index.html");
    assert.ok(!/bug[- ]bounty program is (currently )?(offered|live)/i.test(html), "no paid bug-bounty program exists");
    assert.ok(!/audits are commissioned for all major/i.test(html), "not every component has been audited");
    // Figures may appear only as best-effort targets; they must not read as a
    // hard default commitment (e.g. "within 48 hours" with no qualifier).
    assert.ok(!/guaranteed (acknowledgment|response|fix)/i.test(html), "no guaranteed response figures");
    if (/\b48 hours\b/.test(html)) {
        assert.match(html, /best-effort/i, "any response figure must be framed as a best-effort target");
    }
});

test("discovery surfaces do not promise self-serve provisioning", () => {
    const server = read("server.js");
    assert.ok(!/Self-serve customer journey from sign-up to running service/.test(server), "site-map must not promise self-serve sign-up");
    const llms = read("llms.txt");
    assert.ok(!/infrastructure you can provision/.test(llms), "llms.txt must not promise provisionable infrastructure");
});

test("no page sends visitor data to a third-party host", () => {
    // The CSP is img-src 'self' data:, so a third-party QR/asset host both
    // breaks the asset and leaks the payload. Invoice QR codes are rendered
    // locally from the vendored qrcode.min.js instead.
    const offenders = markup().filter(({ html }) => /api\.qrserver\.com|quickchart\.io|chart\.googleapis\.com/.test(html));
    assert.deepEqual(offenders.map(o => o.file), [], "no third-party asset host may be referenced");
    assert.ok(fs.existsSync(path.join(root, "qrcode.min.js")), "the vendored QR encoder must be present");
});

test("market maturity copy does not claim live settlement or execution", () => {
    // The commercial brief states Market settlement/execution is "not yet live";
    // the homepage and README must not contradict that with an "engine" claim.
    assert.ok(!/Machine-to-machine settlement and agentic commerce/.test(read("index.html")), "homepage market card must not claim live M2M settlement");
    assert.ok(!/active market, liquidity, and asset execution engine/.test(read("README.md")), "README must not call Market an active execution engine");
    assert.match(read("index.html"), /liquidity routing, order matching, and metered billing are not yet live/);
});

test("SDK hardware copy matches the qualification-target boundary", () => {
    // The about page says hardware-provider integration is a qualification
    // target, not production-supported signing. The homepage must agree.
    const html = read("index.html");
    assert.ok(!/hardware signing across Nitro, StrongBox, and Secure Enclave/.test(html), "homepage must not imply production hardware signing");
    assert.match(html, /qualification target, not currently production-supported signing/);
});

test("no page carries an unbounded availability or SLA promise", () => {
    const banned = [/institutional-grade uptime/i, /guaranteed uptime/i, /\b99\.9%?\b/, /twenty-four seven support/i];
    const offenders = [];
    for (const { file, html } of markup()) {
        for (const re of banned) if (re.test(html)) offenders.push(`${file}: ${re}`);
    }
    assert.deepEqual(offenders, [], "availability/SLA claims must be engagement-defined, not printed");
});

test("no page prints a protocol take rate", () => {
    // Root RP-9: service revenue, not rent. The old ADR-007 take model is
    // superseded; public pages must describe service fees, not a settlement take.
    const banned = [/80\/10\/10/, /10% take/i, /matched-job take/i, /50\/30\/20 of the platform take/i, /ADR-007 fee model/i];
    const offenders = [];
    for (const { file, html } of markup()) {
        for (const re of banned) if (re.test(html)) offenders.push(`${file}: ${re}`);
    }
    assert.deepEqual(offenders, [], "public pages must not print a protocol take rate");
    assert.ok(read("pricing/index.html").includes("No protocol take rate"), "pricing must state the no-take boundary");
});

test("no machine-readable surface calls Market a live settlement engine", () => {
    // The markup and README checks below missed the API: /api/services shipped
    // "Conxian Market Settlement Engine" / "Nakamoto-Ready Liquidity Engine"
    // long after the page copy was corrected, because the ban only scanned
    // index.html and README.md. Any surface an agent can read is in scope.
    const server = read("server.js");
    assert.ok(!/Market Settlement Engine/.test(server), "server.js must not label Market a settlement engine");
    assert.ok(!/Liquidity Engine/.test(server), "server.js must not label Market a liquidity engine");
    assert.match(server, /Market Settlement & Fee-Model SDK/, "the catalogue must use the canonical Market name");
});

test("no endpoint asserts an active status for an uncommissioned runtime", () => {
    // /api/services reported status:"active" for bos/gateway/nexus while
    // /api/status reported the same three as uncommissioned. Commissioning is
    // the single source of truth and must not be restated as a literal.
    const server = read("server.js");
    assert.ok(!/status:\s*"active"/.test(server), "no endpoint may hardcode status:\"active\"");
});

test("the search index does not call Market a live settlement engine", () => {
    // The commercial brief states Market settlement/execution is "not yet live";
    // the search entry must not contradict that with an "engine" claim. Product
    // entries now live in surfaces.js, so scan both sources.
    const search = read("search.js") + read("surfaces.js");
    assert.ok(!/Conxian Market — Settlement Engine/.test(search), "search must not label Market a live settlement engine");
    assert.match(search, /Settlement & Fee-Model SDK/);
});

test("governance taxonomy is not claimed as published", () => {
    // The governance taxonomy lock is empty by design until a provider publishes a
    // version; the platform never invents one (GOVERNANCE_DEFAULTS_AND_DYNAMIC_PARAMETERS_2026_11_30.md §3).
    const html = read("research/index.html");
    assert.match(html, /taxonomy lock is/, "research must state the taxonomy lock is empty");
    assert.match(html, /empty by design/, "research must state the taxonomy lock is empty by design");
});

test("actor signatures are presence-only, not cryptographically verified", () => {
    // Signatures are shape-checked only today; cryptographic verification is #1710 (§6).
    const html = read("research/index.html");
    assert.match(html, /Presence-only today/, "research must state signatures are presence-only today");
    assert.ok(!/signatures are cryptographically verified/i.test(html), "research must not claim signatures are verified");
});

test("governance registry reports 0 production-supported rows", () => {
    const html = read("research/index.html");
    assert.match(html, /0 production-supported/, "research must report 0 production-supported governance rows");
});

test("anchoring uses the two-family stacks-burn/bitcoin-l1 model, not a single L1 label", () => {
    const html = read("research/index.html");
    assert.match(html, /stacks-burn/, "research must name the stacks-burn anchor family");
    assert.match(html, /bitcoin-l1/, "research must name the bitcoin-l1 anchor family");
    assert.ok(!/Bitcoin L1 Native/i.test(html), "research must not reduce anchoring to a single 'Bitcoin L1 Native' family");
});


test("public boundary copy states non-custodial software provider, not CASP/VASP", () => {
    const llms = read("llms.txt");
    assert.match(llms, /non-custodial software infrastructure provider/i);
    assert.match(llms, /does not custody funds/i);
    assert.match(llms, /CASP|VASP/);
    const terms = read("terms/index.html");
    assert.match(terms, /not a licensed crypto asset service provider/i);
    assert.match(terms, /does not custody fiat or crypto assets/i);
});

test("public payment copy states the card rail is registered and awaiting verification", () => {
    for (const file of ["console/index.html", "pricing/index.html"]) {
        const html = read(file);
        // Card checkout is registered but awaiting verification; it must be
        // described as such and never as a live rail. Strike stays unadvertised.
        assert.match(html, /awaiting verification/i, `${file} must state the card rail is awaiting verification`);
        assert.ok(!/Strike/i.test(html), `${file} must not name the pending Strike wallet`);
        assert.ok(!/card checkout is the live rail/i.test(html), `${file} must not call card checkout the live rail`);
    }
    assert.ok(!/Strike|awaiting verification/i.test(read("research/index.html")), "research must not advertise a payment rail");
});

test("no public page or search entry calls Market an engine", () => {
    // Market is a settlement and fee-model SDK under development, not a live
    // runtime. The homepage card said "Market engine" while the catalogue and
    // commercial brief said otherwise; the label must stay a library/SDK name.
    const offenders = markup().filter(({ html }) => /Market engine/i.test(html));
    assert.deepEqual(offenders.map(o => o.file), [], "Market must not be labelled an engine on a public page");
    assert.ok(!/Market engine/i.test(read("search.js")), "the search index must not label Market an engine");
});

test("no public page presents a 503 as a business-state answer", () => {
    // DigitalOcean App Platform rewrites an upstream 503 into its own HTML 504
    // page, so "unavailable" answers are HTTP 200 with availability:"unavailable".
    // The research page still documented the retired 503 contract.
    const offenders = markup().filter(({ html }) => /HTTP 503/.test(html));
    assert.deepEqual(offenders.map(o => o.file), [], "a business-state answer must not be documented as 503");
    const research = read("research/index.html");
    assert.match(research, /HTTP 200/, "research must document the 200 unavailable answer");
    assert.match(research, /subscription_unavailable/, "research must keep the machine-readable code");
});

test("self-serve plan ids match the server's managed plan catalogue", () => {
    // The gateway rejects a plan it does not list. The pages must not offer one
    // the server cannot relay, and the server must stay the single source.
    const server = read("server.js");
    const block = server.match(/const MANAGED_PLANS = \{([\s\S]*?)\};/);
    assert.ok(block, "server.js must declare MANAGED_PLANS");
    const planIds = new Set([...block[1].matchAll(/(\w+):\s*\d+/g)].map(m => m[1]));
    assert.deepEqual([...planIds].sort(), ["business", "enterprise", "indie", "starter"]);
    for (const file of ["get-started/index.html", "console/index.html", "pricing/index.html"]) {
        const html = read(file);
        const values = new Set(
            [...html.matchAll(/<option value="([a-z]+)"|<input[^>]*type="radio"[^>]*name="plan"[^>]*value="([a-z]+)"/g)]
                .map(m => m[1] || m[2])
        );
        for (const value of values) {
            assert.ok(planIds.has(value), `${file} offers plan "${value}" that the gateway does not list`);
        }
    }
});

test("commercial brief describes verified delivery without value-bearing language", () => {
    // The commercial proof pack is evidence, not an instrument. Keep the
    // public explanation narrow: reproducible work, independent reruns, and a
    // boundary that excludes tokens, bonds, custody, client PII, and offers.
    const html = read("commercial/index.html");
    assert.match(html, /id="verified-delivery"/, "commercial brief needs a verified-delivery anchor");
    assert.match(html, /at least three independent verifications per module/);
    assert.match(html, /no token, bond, transferable receipt, custody, client PII, or public offer/);
    assert.ok(
        !/guaranteed return|token sale|investment opportunity|profit share/i.test(html),
        "verified delivery must not drift into a value-bearing offer",
    );
});

test("docs explain verification with a resolvable anchor", () => {
    const docs = read("docs/index.html");
    assert.match(docs, /id="verification"/, "docs need a verification anchor");
    assert.match(docs, /independent verifier reruns it/);
});

test("AGENTS.md page inventory matches the shipped HTML surface count", () => {
    // The inventory drifted from 20 routes to the shipped 24 HTML files.
    // Count the real files so the next page addition cannot leave it stale.
    const count = walkHtml(root).length;
    const agents = read("AGENTS.md");
    assert.match(
        agents,
        new RegExp(`${count} HTML surfaces`),
        `AGENTS.md must state ${count} HTML surfaces`,
    );
});

test("no public surface may claim managed checkout is live", () => {
    // `GET /api/pricing/managed` answers `availability: "unavailable"`,
    // `blockedBy: "billing-rail-unconfigured"`, `checkoutUrl: null`, and
    // `POST /api/onboarding/card` answers `200 card_unavailable`. The copy on every page already
    // says so. The guard is the negative direction: the pricing spec asserts the honest sentence is
    // present, which an additional contradictory sentence would not fail. This fails on the claim
    // itself, so the wording cannot drift back ahead of the rail.
    for (const file of ["index.html", "get-started/index.html", "console/index.html"]) {
        const html = read(file);
        assert.ok(
            !/card checkout is live/i.test(html) && !/card checkout is the live rail/i.test(html),
            `${file} must not claim card checkout is live while the tier reports itself unavailable`,
        );
    }
    for (const file of ["index.html", "get-started/index.html"]) {
        assert.match(
            read(file),
            /card checkout (?:is )?registered and awaiting verification/i,
            `${file} must state that the card rail is registered and awaiting verification`,
        );
    }
    const pricing = read("pricing/index.html");
    assert.ok(
        !/is the live rail/i.test(pricing),
        "pricing must not describe a payment rail as the live rail",
    );
    assert.match(pricing, /not a live rate card/i, "pricing must keep its non-rate-card boundary");
});
