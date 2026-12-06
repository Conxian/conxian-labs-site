const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const registry = require("../surfaces.js");

// The site described the same surfaces on the homepage, commercial brief,
// docs, pricing, research, and about pages. The labels drifted (Beta /
// conditional vs Beta/conditional, Market engine vs Market SDK) because each
// page was edited independently. surfaces.js is the canonical registry; these
// guards fail when a page, the header, or the search index stops agreeing.
const root = path.join(__dirname, "..");

function read(rel) {
    return fs.readFileSync(path.join(root, rel), "utf8");
}

function fileFor(page) {
    return page === "/" ? "index.html" : path.join(page.replace(/^\//, ""), "index.html");
}

function htmlFiles() {
    const out = [];
    const walk = dir => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".openhands") continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith(".html")) out.push(path.relative(root, full));
        }
    };
    walk(root);
    return out;
}

test("registry entries are unique and resolve to real pages and anchors", () => {
    assert.equal(registry.schemaVersion, 1);
    assert.ok(registry.surfaces.length >= 5, "registry should cover the product surfaces");
    const keys = new Set();
    const routes = new Set();
    for (const surface of registry.surfaces) {
        assert.ok(surface.key && surface.name && surface.shortName, `${surface.key || "?"} is incomplete`);
        assert.ok(!keys.has(surface.key), `duplicate registry key: ${surface.key}`);
        assert.ok(!routes.has(surface.route), `duplicate registry route: ${surface.route}`);
        keys.add(surface.key);
        routes.add(surface.route);
        assert.ok(surface.route.startsWith("/"), `${surface.key} route must be site-absolute`);
        assert.ok(Array.isArray(surface.aliases) && surface.aliases.length, `${surface.key} needs aliases`);
        assert.ok(surface.maturity, `${surface.key} needs a maturity label`);
        const [page, fragment] = surface.route.split("#");
        const file = fileFor(page);
        assert.ok(fs.existsSync(path.join(root, file)), `${surface.key} page missing: ${file}`);
        if (fragment) {
            assert.ok(read(file).includes(`id="${fragment}"`), `${surface.key} anchor missing: ${surface.route}`);
        }
        if (surface.scope === "portfolio") {
            assert.match(surface.proof || "", /^https:\/\/github\.com\/Conxian\//, `${surface.key} needs a public proof link`);
        }
    }
});

test("portfolio surfaces agree on the commercial brief and docs", () => {
    const commercial = read("commercial/index.html");
    const docs = read("docs/index.html");
    for (const surface of registry.surfaces.filter(s => s.scope === "portfolio")) {
        assert.ok(
            surface.aliases.some(alias => commercial.includes(alias)),
            `commercial brief does not name ${surface.key}`,
        );
        assert.ok(
            commercial.includes(surface.maturity),
            `commercial brief does not carry ${surface.key} maturity "${surface.maturity}"`,
        );
        assert.ok(
            surface.aliases.some(alias => docs.includes(alias)),
            `docs do not name ${surface.key}`,
        );
    }
});

test("every page that renders the nav loads the registry first", () => {
    for (const file of htmlFiles()) {
        const html = read(file);
        if (!html.includes("nav.js")) continue;
        const registryAt = html.indexOf("surfaces.js");
        const navAt = html.indexOf("nav.js");
        assert.notEqual(registryAt, -1, `${file} must load surfaces.js`);
        assert.ok(registryAt < navAt, `${file} must load surfaces.js before nav.js`);
    }
});

test("nav and search consume the registry instead of restating it", () => {
    assert.match(read("nav.js"), /CX_SURFACES/, "nav.js must read the surface registry");
    assert.match(read("search.js"), /CX_SURFACES/, "search.js must read the surface registry");
});
