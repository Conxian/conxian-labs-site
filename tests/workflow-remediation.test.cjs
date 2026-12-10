const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Guard the CI failure remediations so a later edit cannot silently restore the
// behaviour that produced red runs: a superseded deploy reported as a failure,
// and an expired org PAT surfacing as a raw 401 instead of an actionable error.
const root = path.join(__dirname, "..");

function workflow(name) {
    return fs.readFileSync(path.join(root, ".github", "workflows", name), "utf8");
}

test("deploy treats a superseded deployment as success only when a newer one is active", () => {
    const yml = workflow("deploy.yml");
    assert.match(yml, /CANCELED\|SUPERSEDED/, "the wait loop must handle cancellation by a newer deployment");
    assert.match(yml, /deployments\?per_page=1/, "it must read the newest deployment instead of guessing");
    assert.match(yml, /latest_phase.*ACTIVE|ACTIVE.*latest_phase/, "it must require the newer deployment to be active");
    assert.ok(
        !/ERROR\|CANCELED\|SUPERSEDED\)\s*echo "deployment ended: \$\{phase\}"; exit 1/.test(yml),
        "a superseding deployment must not be reported as a failure of this commit"
    );
});

test("dependabot auto-merge never depends on a single org PAT", () => {
    const yml = workflow("dependabot-auto-merge.yml");
    assert.match(yml, /secrets\.GITHUB_TOKEN/, "the job token must be available as a fallback");
    assert.match(yml, /gh auth status/, "the PAT must be validated before it is trusted");
    assert.ok(
        !/GH_TOKEN: \$\{\{ secrets\.ORG_RECONCILE_PAT \}\}/.test(yml),
        "the PAT must not be the only token; an expired secret must not fail the run"
    );
});

test("auto-promotion validates the token and fails with an actionable message", () => {
    const yml = workflow("auto-promotion.yml");
    assert.match(yml, /id: token/, "there must be a token preflight step");
    assert.match(yml, /gh auth status/, "the preflight must check the token");
    assert.match(yml, /Rotate the org secret|rotate the org secret/, "the failure must name the owner action");
    assert.match(yml, /#388/, "the failure must reference the tracked risk issue");
    // The read-only PR detection must work even when the PAT is dead.
    assert.match(
        yml,
        /name: Detect exact existing candidate PR[\s\S]*?GH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/,
        "detecting an existing candidate PR must use the job token"
    );
});

test("auto-promotion falls back to PERSONAL_ACCESS_TOKEN when the org PAT is dead", () => {
    const yml = workflow("auto-promotion.yml");
    assert.match(
        yml,
        /secrets\.ORG_RECONCILE_PAT \|\| secrets\.PERSONAL_ACCESS_TOKEN/,
        "the workflow must use the documented fallback token"
    );
    assert.match(
        yml,
        /name: Validate the promotion token[\s\S]*?PERSONAL_ACCESS_TOKEN/,
        "the token preflight must validate the effective token"
    );
    assert.match(
        yml,
        /name: Open promotion PR[\s\S]*?PERSONAL_ACCESS_TOKEN/,
        "PR creation must use the effective token"
    );
});
