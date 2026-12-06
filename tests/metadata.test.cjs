const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Sub-pages previously shipped Open Graph tags only. Search engines and social
// previews had no breadcrumb trail and no Twitter card. These guards keep the
// metadata present and keep every breadcrumb item pointing at a real page.
const root = path.join(__dirname, "..");

const SUBPAGES = [
    "about/index.html",
    "bos/index.html",
    "changelog/index.html",
    "commercial/index.html",
    "commercial/pilot/index.html",
    "account/index.html",
    "console/index.html",
    "docs/index.html",
    "enterprise/index.html",
    "get-started/index.html",
    "get-started/signup/index.html",
    "operators/index.html",
    "partners/index.html",
    "pricing/index.html",
    "privacy/index.html",
    "research/index.html",
    "sdk/index.html",
    "security/index.html",
    "status/index.html",
    "terms/index.html",
];

function read(rel) {
    return fs.readFileSync(path.join(root, rel), "utf8");
}

function breadcrumb(html) {
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    for (const [, body] of blocks) {
        let parsed;
        try {
            parsed = JSON.parse(body);
        } catch {
            continue;
        }
        if (parsed["@type"] === "BreadcrumbList") return parsed;
    }
    return null;
}

function fileFor(url) {
    const pathname = new URL(url).pathname.replace(/\/$/, "");
    return pathname === "" ? "index.html" : path.join(pathname.slice(1), "index.html");
}

test("every sub-page ships a Twitter card", () => {
    for (const page of SUBPAGES) {
        assert.match(read(page), /<meta name="twitter:card" content="summary_large_image">/, `${page} needs a Twitter card`);
    }
});

test("every sub-page ships a resolvable BreadcrumbList", () => {
    for (const page of SUBPAGES) {
        const data = breadcrumb(read(page));
        assert.ok(data, `${page} needs a BreadcrumbList`);
        assert.ok(Array.isArray(data.itemListElement) && data.itemListElement.length >= 2, `${page} breadcrumb is too short`);
        const positions = data.itemListElement.map(item => item.position);
        assert.deepEqual(positions, positions.map((_, i) => i + 1), `${page} breadcrumb positions must be sequential`);
        for (const item of data.itemListElement) {
            assert.ok(item.name, `${page} breadcrumb item needs a name`);
            const url = new URL(item.item);
            assert.equal(url.origin, "https://www.conxian-labs.com", `${page} breadcrumb must stay on the production origin`);
            assert.ok(fs.existsSync(path.join(root, fileFor(item.item))), `${page} breadcrumb target missing: ${item.item}`);
        }
    }
});

test("the redirect page stays out of the index", () => {
    assert.match(read("privacy.html"), /name="robots" content="noindex/i);
});
