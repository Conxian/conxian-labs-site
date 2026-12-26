const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// The console is the self-serve provisioning surface. An earlier design for it
// shipped a hardcoded BOLT11, a plausible fake API key, raw card fields, and a
// third-party Tailwind/fonts CDN. This pins the page to the real onboarding
// endpoints and the repo design system so that design cannot return.
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "console", "index.html"), "utf8");
const shared = fs.readFileSync(path.join(root, "onboarding.js"), "utf8");

test("console checkout is wired to the real onboarding endpoints", () => {
    assert.ok(html.includes("onboarding.js"), "console must load the shared onboarding client");
    assert.ok(html.includes("/api/pricing/managed"), "console must read managed-tier availability");
    for (const endpoint of [
        "/api/onboarding/subscribe",
        "/api/onboarding/verify",
        "/api/onboarding/status",
    ]) {
        assert.ok(shared.includes(endpoint), `the shared onboarding client must call ${endpoint}`);
    }
    assert.ok(/onboarding\/card/i.test(shared), "the shared client must call the card rail");
});

test("console never fabricates a key, invoice, or raw card form", () => {
    assert.ok(!/cx_live_[0-9a-f]/i.test(html), "console must not hardcode a fake API key");
    assert.ok(!/Math\.random\(\)/.test(html), "console must not invent a key client-side");
    assert.ok(!/4242/.test(html), "console must not show a fake card number");
    assert.ok(!/\bCVC\b/i.test(html), "console must not collect card CVC in-page");
    assert.ok(!/\bExpiry\b/i.test(html), "console must not collect a card expiry in-page");
    assert.ok(!/lnbc[0-9a-z]+1p/i.test(html), "console must not hardcode a BOLT11 invoice");
    // Card checkout is allowed only as a redirect to the provider's hosted page;
    // the site must never render its own card fields.
    assert.ok(/data-rail="card"/.test(html), "console must show the registered card rail");
    assert.ok(/\/api\/onboarding\/card/.test(html), "console must keep the registered card checkout relay");
    assert.ok(/Paystack/.test(html), "console must name the card provider");
    assert.match(html, /awaiting verification/i, "console must state the card rail is awaiting verification");
    assert.ok(!/Strike/i.test(html), "console must not name the pending Strike wallet");
    assert.match(html, /data-rail="card"[^>]*aria-disabled="true"/, "the card rail must be disabled while awaiting verification");
});

test("the self-serve pages share the onboarding client", () => {
    for (const page of ["console/index.html", "get-started/index.html", "pricing/index.html"]) {
        const pageHtml = fs.readFileSync(path.join(root, page), "utf8");
        assert.ok(pageHtml.includes("onboarding.js"), `${page} must load the shared onboarding client`);
        assert.ok(!/function setState\s*\(/.test(pageHtml), `${page} must not duplicate the onboarding client`);
    }
    assert.ok(fs.existsSync(path.join(root, "onboarding.js")), "onboarding.js must exist");
});

test("console keeps card checkout server-priced and the Lightning pilot unavailable", () => {
    // #423: the card rail prices one configured Paystack plan. The console must
    // not present a tier amount as the card charge until the gateway returns it.
    assert.ok(html.includes("Reference tiers"), "tier cards must be labelled as reference, not a card selection");
    assert.match(html, /card checkout is registered and awaiting verification/i);
    assert.ok(!/\$29|\$99|\$790/.test(html), "console must not invent USD tier prices");
    assert.ok(!/Unlimited endpoints/i.test(html), "console must not promise an uncatalogued entitlement");
    // #422 / #407: the Lightning backend is not connected. Keep the pilot
    // visible and honest, but not selectable or able to render a fake invoice.
    assert.match(html, /data-rail="lightning"[\s\S]{0,240}?<input[^>]*disabled/, "Lightning must be disabled while its backend is unavailable");
    assert.match(html, /name="plan"[^>]*disabled/, "reference tiers must not be selectable for card checkout");
    assert.ok(!/Active · Business Tier|Next renewal:/i.test(html), "console must not preload subscription state");
});

test("console uses the repo design system and no third-party CDNs", () => {
    assert.ok(html.includes('href="../css/site.css"'), "console must load the shared site stylesheet");
    assert.ok(html.includes('id="cx-nav"') && html.includes('id="cx-footer"'), "console must use the shared nav/footer");
    assert.ok(html.includes("nav.js"), "console must load nav.js");
    assert.ok(html.includes("qrcode.min.js"), "console must render the invoice QR locally");
    assert.ok(
        !/cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|material-symbols/i.test(html),
        "console must not use third-party CDNs",
    );
});
