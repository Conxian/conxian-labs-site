const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const frameworkFiles = [
    "docs/operations/ITIL5_WORKING_FRAMEWORK.md",
    "docs/operations/SERVICE_CATALOGUE.md",
    "docs/operations/SITE_DEPLOY_ROLLBACK_RUNBOOK.md",
    ".github/ISSUE_TEMPLATE/incident.yml",
    ".github/ISSUE_TEMPLATE/problem.yml",
    ".github/ISSUE_TEMPLATE/change.yml",
    ".github/ISSUE_TEMPLATE/service_request.yml",
    ".github/ISSUE_TEMPLATE/improvement.yml",
    ".github/ISSUE_TEMPLATE/risk.yml",
];

test("the ITIL5 working layer exists", () => {
    for (const file of frameworkFiles) {
        assert.ok(read(file).trim().length > 100, `${file} must contain substantive content`);
    }
});

test("every ITIL issue template is a usable GitHub issue form", () => {
    for (const file of frameworkFiles.filter((f) => f.startsWith(".github/ISSUE_TEMPLATE/"))) {
        const yaml = read(file);
        for (const field of ["name:", "description:", "title:", "labels:", "body:"]) {
            assert.ok(yaml.includes(field), `${file} is missing ${field}`);
        }
    }
});

test("incident, change and service-request routes carry the required controls", () => {
    const incident = read(".github/ISSUE_TEMPLATE/incident.yml");
    assert.match(incident, /type:incident/);
    assert.match(incident, /SEV1/);
    assert.match(incident, /SECURITY\.md/);
    assert.match(incident, /privacy/i);

    const change = read(".github/ISSUE_TEMPLATE/change.yml");
    assert.match(change, /type:change/);
    assert.match(change, /change_type/);
    assert.match(change, /rollback/i);
    assert.match(change, /verification/i);

    const request = read(".github/ISSUE_TEMPLATE/service_request.yml");
    assert.match(request, /type:service-request/);
    assert.match(request, /secrets/i);
});

test("the PR template records the ITIL change fields", () => {
    const pr = read(".github/PULL_REQUEST_TEMPLATE.md");
    for (const field of ["ITIL change record", "Change type", "Service(s) affected", "Rollback", "Verification / evidence"]) {
        assert.ok(pr.includes(field), `PR template is missing ${field}`);
    }
});

test("the service catalogue names the supported services and SLO caveats", () => {
    const catalogue = read("docs/operations/SERVICE_CATALOGUE.md");
    for (const service of ["labs-site", "console", "gateway", "nexus", "bos", "org-site"]) {
        assert.ok(catalogue.includes(service), `service catalogue is missing ${service}`);
    }
    assert.match(catalogue, /99\.0%/);
    assert.match(catalogue, /99\.5%/);
    assert.match(catalogue, /not yet independently measured/i);
});

test("the runbook points at the real deploy and rollback controls", () => {
    const runbook = read("docs/operations/SITE_DEPLOY_ROLLBACK_RUNBOOK.md");
    assert.match(runbook, /deploy\.yml/);
    assert.match(runbook, /rollback\.yml/);
    assert.match(runbook, /api\/health/);
    assert.match(runbook, /deployment-manifests/);
});

test("the framework doc covers the phased practices and the evidence boundary", () => {
    const framework = read("docs/operations/ITIL5_WORKING_FRAMEWORK.md");
    for (const phrase of ["Phase", "Incident", "Problem", "Service request", "Change enablement", "Evidence boundary", "Definition of done"]) {
        assert.ok(framework.includes(phrase), `framework doc is missing ${phrase}`);
    }
});

test("the ITIL working layer contains no obvious secrets", () => {
    const secretPatterns = [
        /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/,
        /sk_live_[A-Za-z0-9]/,
        /ghp_[A-Za-z0-9]{20,}/,
        /AKIA[0-9A-Z]{16}/,
        /xox[baprs]-[A-Za-z0-9-]+/,
    ];
    for (const file of frameworkFiles) {
        const content = read(file);
        for (const pattern of secretPatterns) {
            assert.ok(!pattern.test(content), `${file} contains a secret-like string`);
        }
    }
});
