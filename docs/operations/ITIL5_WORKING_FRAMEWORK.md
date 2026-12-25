# ITIL5 working framework — conxian-labs-site

**Adopted:** 2026-12-06 · **Owner:** `conxian-labs-operations` ·
**Canonical model:** `conxian-business/docs/ITIL_OPERATING_MODEL.md` (access-gated) ·
**Scope:** the public service surface owned by this repository.

This file records how the organization's ITIL (Version 5) aligned operating model
applies in `conxian-labs-site`. It is a local implementation note, not a second
canonical policy and not a claim of ITIL certification or conformity. The full
model, incident policy, SOP register and service registry live in the access-gated
business repository. Public artifacts here are sanitized: no customer data,
secrets, contracts, payment records or exploit detail.

---

## 1. Service scope

`labs-site` is the public commercial and status surface. The canonical service
record is `ops/service-registry.json` in the business repository. The public-safe
view is [`SERVICE_CATALOGUE.md`](SERVICE_CATALOGUE.md).

| Service | Role | Criticality | Public health | SLO target | Runbook |
|---|---|---|---|---|---|
| `labs-site` | Commercial surface, status, console | high | `/api/health` | 99.0% availability | [`SITE_DEPLOY_ROLLBACK_RUNBOOK.md`](SITE_DEPLOY_ROLLBACK_RUNBOOK.md) |
| `console` | Self-serve Lightning checkout, key claim, lookup | high | `/api/pricing/managed` + onboarding APIs | inherits `labs-site` | [`SITE_DEPLOY_ROLLBACK_RUNBOOK.md`](SITE_DEPLOY_ROLLBACK_RUNBOOK.md) |
| `gateway` | Managed billing, x402, routing | critical | `gateway.conxian.org/api/v1/health` | 99.5% | `conxian-gateway/docs/` |
| `nexus` | Proof and price oracle | critical | `nexus.conxian.org/health` | see registry | `conxian-nexus/docs/` |
| `bos` | Business operating system | high | `bos.conxian-labs.com/api/health` | see registry | `conxian-business/docs/operations/` |
| `org-site` | Protocol information | medium | `conxian.org` | see registry | `conxian-org-site/README.md` |

The SLO is a declared target until an independent measurement window exists. A
healthy endpoint is not a measured SLO.

---

## 2. Phased adoption

| Phase | Outcome | Artifact in this repo | State |
|---|---|---|---|
| 0. Baseline | Service record, owner, SLO, dependencies | `SERVICE_CATALOGUE.md` + private registry | done |
| 1. Intake | Every work item has an outcome, owner, priority and evidence | `.github/ISSUE_TEMPLATE/*` | this PR |
| 2. Change | Every material change has type, risk, rollback and verification | `PULL_REQUEST_TEMPLATE.md`, `change.yml` | this PR |
| 3. Operate | Incident, problem and service-request routes plus a runbook | `incident.yml`, `problem.yml`, `service_request.yml`, runbook | this PR |
| 4. Improve | Improvement and risk records; measurement definitions | `improvement.yml`, `risk.yml`, §6 | this PR |
| 5. Assure | Guards that fail if the working layer drifts | `tests/itil-framework.test.cjs` | this PR |
| 6. Org rollout | Reuse the same templates and guards in the other repositories | next | planned |

"Implemented" means the artifact exists and its guard passes. It does not mean the
practice has been exercised in production; record that separately as evidence.

---

## 3. Work intake

Use the issue templates:

| Template | Prefix | Labels |
|---|---|---|
| Incident | `[incident] ...` | `type:incident`, `state:intake`, `evidence:required` |
| Problem | `[problem] ...` | `type:problem`, `state:intake` |
| Change | `[change] ...` | `type:change`, `state:intake` |
| Service request | `[request] ...` | `type:service-request`, `state:intake` |
| Improvement | `[improvement] ...` | `type:improvement`, `state:intake` |
| Risk | `[risk] ...` | `type:risk`, `state:intake` |

Every issue states: outcome and measurable acceptance; priority `P0`–`P3`;
accountable owner (role or handle); current verified state; dependencies; bounded
next action; privacy class; evidence link or opaque restricted reference.

---

## 4. Change enablement

| Type | Examples | Route | Approval |
|---|---|---|---|
| Standard | docs, tests, dependency bumps, copy fixes | feature -> `dev` -> `staged` -> `main` | required checks + CODEOWNERS |
| Normal | feature, behaviour, config, schema, workflow | feature -> `dev` -> `staged` -> `main` | required checks + independent review |
| Emergency | incident mitigation, rollback, security fix | hotfix -> `main`, or fast-track through `dev` | incident commander + owner; retrospective |

Every PR records: change type, service(s) affected, risk and blast radius,
rollback, verification evidence, and the linked issue. The promotion gate is the
required status contexts on `dev`, `staged` and `main` — `ci/circleci: verify`,
`ci/circleci: tests`, `ci/circleci: promotion-policy`, `GitGuardian Security Checks`
and `Socket Security: Pull Request Alerts` — and the PR record is the
human-readable change record.

State distinctions are mandatory: merged is not deployed; deployed is not healthy;
healthy is not useful; a payment event is not an entitlement; source presence is
not a capability.

---

## 5. Operate

- **Incident:** declare, triage against a live probe, set severity, mitigate,
  communicate, resolve only when health, status and the originating alert clear,
  then review SEV1/SEV2.
- **Problem:** root cause, corrective action, regression test, known-error entry.
- **Service request:** requester, authorization, fulfilment, verification, closure.
- **Security:** do not open a public issue; use `SECURITY.md` private reporting.
- **Runbook:** [`SITE_DEPLOY_ROLLBACK_RUNBOOK.md`](SITE_DEPLOY_ROLLBACK_RUNBOOK.md).

Severity summary (the full table is in the canonical incident policy):

| Severity | Impact | Acknowledgement | Review |
|---|---|---|---|
| SEV1 | critical service down or unsafe; payment/entitlement integrity; data loss; suspected breach | 1 business hour | required, <=10 business days |
| SEV2 | critical/high service materially degraded, no workaround | 4 business hours | required, <=10 business days |
| SEV3 | single capability degraded, workaround exists | 1 business day | optional |
| SEV4 | cosmetic or operational noise | next business day | no |

When in doubt, start one level higher.

---

## 6. Measure and improve

Establish a baseline per service before setting targets. Use the definitions in
the canonical model: change lead time, deployment frequency, failed-deployment
recovery time, change fail rate, deployment rework rate, availability/SLI,
real-use conversion, payment-to-entitlement correctness, recovery objective
attainment, and security remediation age.

| Rhythm | What |
|---|---|
| Per change | issue -> PR -> exact-head evidence -> review -> promotion -> deploy/read-back |
| Daily | triage open issues/PRs, security advisories and failed checks |
| Weekly per repo | dependency-ordered PR/issue review, KB and deployment follow-through |
| Monthly | service metric review, SOP drift, improvement outcomes |
| Per SEV1/SEV2 | post-incident review within 10 business days |

A green check is not acceptance. Record actual run time, coverage, skipped checks
and the resulting actions.

---

## 7. Roles (RACI-lite)

| Role | Accountable for |
|---|---|
| Service Owner | service boundary, SLO, acceptance |
| Incident Commander | severity, mitigation, all-clear |
| Problem Owner | root cause, corrective action, known error |
| Change Owner | change record, risk, rollback, verification |
| Communications Lead | incident and status wording |
| Agent Operator | bounded automation within standing authorization |

One person may hold several roles. An agent may inspect, draft, implement, test and
open PRs within standing authorization, but cannot self-approve, fabricate
independent review or acceptance, or perform value-bearing signing, custody or
production recovery without operation-specific authority.

---

## 8. Evidence boundary

**Public-safe:** service names, public health URLs, SLO targets, severity, status,
sanitized timelines, opaque references.

**Restricted (private systems only):** customer data, contracts, negotiated
pricing, payment records, secrets, exploit detail, personal data, internal
host/resource identifiers.

If a public issue would reveal restricted material, use the private business repo
or the security channel. Do not paste restricted evidence into a public issue.

---

## 9. Definition of done

A change is done only to the state actually evidenced:

1. The owning issue has measurable acceptance and a clear evidence boundary.
2. The PR is focused, with the complete diff, exact head, required checks and
   independent review where required.
3. The intended artifact is deployed to the intended environment, with provider
   read-back where applicable.
4. The permitted user/operator journey and telemetry are verified where applicable.
5. Acceptance is recorded; residual risk and follow-ups are tracked as issues.
