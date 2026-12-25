# Conxian Labs Site — Development Context

## Non-negotiable remote workflow

This workspace is ephemeral. Local commits, files and memory do not survive the
session; GitHub is the only durable record. Every change must be pushed to
`origin` and covered by a pull request in the same turn.

1. **Start from the remote.** `git fetch origin`, then branch from the latest
   `origin/dev`. Never start from a stale local branch.
2. **Push every commit immediately.** After committing, `git push` the branch to
   `origin`. Do not leave local-only work.
3. **Open or update the PR now.** A branch without a PR is unfinished work.
   Feature/fix/docs PRs target `dev` and include the
   `<!-- PROMOTION:FEATURE->DEV -->` marker. The required checks are
   `ci/circleci: verify`, `ci/circleci: tests`, `ci/circleci: promotion-policy`,
   `GitGuardian Security Checks` and `Socket Security: Pull Request Alerts`.
4. **Re-sync before pushing.** The owner merges PRs concurrently. Fetch
   `origin/dev` and rebase or merge it into your branch before pushing again.
5. **Re-sync after the owner merges.** Fetch `origin/dev` and fast-forward local
   `dev` before starting the next task.
6. **If the integration token or session expires,** use
   `PERSONAL_ACCESS_TOKEN` for git push and REST calls. Do not stop at a local
   commit.
7. **Report only what you observed.** Link the PR, the exact head SHA, and the
   checks you actually saw. Never claim a merge, deploy or test you did not
   observe.

## Read first (before changing anything)

1. This file and the repo skills in `.agents/skills/` (`conxian-design-system`,
   `conxian-nav-and-search`, `conxian-status-truth`, `conxian-evidence-claims`).
2. `CONTRIBUTING.md` — Ivory Foundation, JetBrains Mono, WCAG AAA, and the
   feature → `dev` → `staged` → `main` promotion rules.
3. `README.md` — deployment posture and the `conxian.org` / `conxian-labs.com`
   domain boundary.
4. `docs/operations/ITIL5_WORKING_FRAMEWORK.md` — service scope, change types,
   incident/problem/service-request routes, and the evidence boundary. Use the
   ITIL issue templates and record change type, risk, rollback and verification
   in the PR.
5. The page inventory below, then the tests that cover the surface you touch.
6. `onboarding.js` is the single implementation of the Lightning invoice →
   verify → lookup flow used by `/console`, `/get-started` and `/pricing`.
   Change it there, not in the page scripts; `tests/self-serve.test.cjs` fails
   if a page re-implements the flow.

Do not infer a page's state from a green homepage: run `npm run test:api` and the
targeted Playwright specs.

## Operating model (ITIL5)

- Use `.github/ISSUE_TEMPLATE/{incident,problem,change,service_request,improvement,risk}.yml`
  for the matching work type.
- Every PR records change type, service impact, risk, rollback and verification.
- The canonical model and restricted records live in the access-gated business
  repository. Do not paste restricted material into a public issue; security
  issues use `SECURITY.md`.

## Build & Test
- **Install:** `npm install`
- **Dev server:** `npm start` (Express on port 3000)
- **Test:** `npx playwright test` (or `npm test`) — Playwright suite
- **Test (API/Node):** `npm run test:api` — Node API suite (onboarding, discovery, status truth, icon map, search index, page CSS hygiene, managed-tier gate, rate limit, site facts)
- **Test (single file):** `npx playwright test tests/nav-dropdown.spec.ts`
- **Debug tests:** `npx playwright test --headed`
- **Browser install:** `npx playwright install --with-deps chromium`
- **Node:** v26 (matches `actions/setup-node`, `package.json` engines, and the App Platform `NODE_VERSION` build env)

## Promotion and release controls

- Ordinary feature/fix/docs work targets `dev`; only `dev` promotes to `staged`; only `staged` promotes to `main`.
- `.github/workflows/branch-promotion-policy.yml` evaluates pull requests to `dev`, `staged`, and `main` using the trusted default-branch policy with read-only permissions. It never checks out or executes PR-controlled code.
- `scripts/branch_promotion_policy.py` validates the route, immutable promotion source/target/window, and the machine-checkable Mainnet Acceptance Evidence Pack. No bootstrap exception is configured for this repository.
- `ci.yml` runs `python3 -m unittest scripts.tests.test_branch_promotion_policy`.
- A staged-to-main candidate must have a completed evidence pack, exact-head required checks, genuine independent review, and the configured required status check. Do not infer acceptance from a green homepage or deployment signal.
- **Promotion gate is enforced by CircleCI, not by the Actions job (verified by read-back 2026-12-25).** Rulesets `29454253` (`dev`), `29454254` (`staged`) and `29666829` (`main-required-checks`) all require the same five contexts: `ci/circleci: verify`, `ci/circleci: tests`, `ci/circleci: promotion-policy`, `GitGuardian Security Checks`, `Socket Security: Pull Request Alerts`. The `main` ruleset (`23017156`) only requires a pull request (0 approvals, no status checks). `Enforce branch promotion rules` is **not** a required context anywhere — it was moved onto CircleCI by #518 because the Actions lane cannot run while the org is billing-locked. Issue #233 is closed; the policy is fail-closed with no bootstrap exception. Each status ruleset carries one bypass actor: RepositoryRole Admin, `bypass_mode: pull_request` — treat a bypass merge as an incident, not a route.

## Deployment Environments

| Environment | Target | URL | Branch |
|---|---|---|---|
| `production` | DigitalOcean App Platform | `www.conxian-labs.com` | `main` (gated by promotion policy) |

- **Production (DigitalOcean App Platform)**: **Authoritative host.** App `conxian-labs`, service `labs`,
  built from `main` with `node server.js`. Deploys are triggered through the App Platform API, not by
  push: the service has no `deploy_on_push` flag, so a merge to `main` does not itself deploy.
  `HOSTING_PROVIDER=digitalocean-app-platform` is set in the app spec so `/api/health` can report the
  host truthfully instead of guessing. Render is no longer used for this site.
- **GitHub Pages (legacy)**: **Disabled 2026-08-02.** The org-level Pages surface (`conxian.github.io` → `pages.conxian-labs.com`) is a separate concern and does not duplicate production authority.

## Architecture
- **Server:** Express.js (Node.js) — dynamic web service with static file serving
- **Templates:** HTML5/CSS3/Vanilla JS — server-side routing, client-side interactivity
- **Homepage** (`index.html`): `css/home-base.css` (small reset + `cx-home-*` utilities, no Tailwind, no CDN)
- **Sub-pages** (21 pages under route directories): shared `package-page.css`
- **Standalone pages** (`404.html`, `privacy.html`): own design with shared tokens from `css/common.css`
- **Shared logging:** `logger.js` (IIFE singleton)
- **Fonts:** Self-hosted JetBrains Mono in `fonts/` (660K, 6 weights) — no Google Fonts CDN
- **Shared CSS:** `css/common.css` — design tokens, body reset, logo, utility classes
- **Icons:** `icons.js` — inline SVG replacements (no Material Symbols CDN). Any icon used in markup MUST be defined here or it renders as literal text. `tests/icon-map.test.cjs` enforces this.
- **Navigation** (`nav.js`): renders the header, footer, and mobile menu at runtime on every page. Desktop dropdowns use hover intent — a ~60ms open delay, a ~220ms close grace, and a CSS bridge (`.cx-menu-panel::before`) spanning the trigger-to-panel gap, so the menu stays open while the pointer travels into it. A hover-opened menu is pinned by a click (the click does not toggle it shut); a second click closes it. `ArrowDown`/`ArrowUp`/`Escape`/`Tab` are handled. `tests/nav-dropdown.spec.ts` covers all of this.
- **Search** (`search.js`): hand-maintained client-side index. Every `url` must resolve to a real file and every `#anchor` to a real `id`; `tests/search-index.test.cjs` enforces both.
- **Status probes** (`server.js` → `/api/status`): probed services may cold-start, so each is probed up to `PROBE_ATTEMPTS` (3) times within `PROBE_TOTAL_BUDGET_MS` (60s). Only transport failures/timeouts are retried; an HTTP error status is an honest answer. `unreachable` means every attempt failed. HTTP **429** is classified `rate-limited`, not `unreachable`: the edge answered, so DNS/TLS/edge are proven alive, but identity cannot be confirmed while throttled, so it is never `verified` and never raises `major-outage`. Reported as `rateLimited`. The snapshot also reports `cacheTtlMs` (`PROBE_CACHE_MS`, 30s) so the status page times its refresh to the real cache boundary. Do not poll `/api/status` faster than the 30s cache; tight loops throttle the origin and produce a self-inflicted 429 sweep. Override via `STATUS_PROBE_ATTEMPTS`, `STATUS_PROBE_ATTEMPT_TIMEOUT_MS`, `STATUS_PROBE_BACKOFF_MS`, `STATUS_PROBE_TOTAL_BUDGET_MS`. Do not "fix" cold starts by adding a keep-alive: always-on instances cost money on every host this estate uses, and the retry budget already covers a cold start.
- **Dynamic API:** `GET /api/health`, `GET /api/site-map`, `GET /api/status`, `GET /api/services`, `GET /api/pricing/managed`
- **`/api/status` payload (`schemaVersion` 1.2):** the three probed runtimes, plus `catalogue[]` for every surface that has no runtime to probe (`probed: false` and a stated `reason` — market, sdk, corelibs, platform, site), plus `routes[]` for every advertised host with a **measured** DNS resolution (`resolves`, `address`, `error`), plus `ageMs` so a cached reading is not mistaken for a fresh one. `probeStatus`/`probeSummary` report reachability across every probed runtime; `overall` remains the production-commissioning answer and only commissioned runtimes drive it. The catalogue and routes never drive either status.
- **`/api/services` must agree with `/api/status`.** Both derive lifecycle from the single `STATUS_PRODUCTION_SERVICES` rule. It previously hardcoded the three runtimes as active while `/api/status` called them uncommissioned; `tests/status-estate.test.cjs` fails if they drift apart again. The catalogue never names Market an "engine" and never reports Render as the host — `tests/site-facts.test.cjs` scans `server.js` for both.
- **Deploy:** DigitalOcean App Platform app `conxian-labs`, service `labs`, Node.js (`node server.js`); deploys via API, not on push
- **Repo skills** (`.agents/skills/`): repo-scoped guidance for agents — `conxian-design-system`, `conxian-nav-and-search`, `conxian-status-truth`, `conxian-evidence-claims`

## Design System ("Ivory Foundation")

**Token ownership (single source of truth):** the palette literals live once, in
`css/site.css` under `:root` (`--cx-*`). `css/common.css` and `package-page.css`
alias their legacy short names (`--bg`, `--accent`, `--text-main`, …) to those
values rather than restating hex codes, and the homepage-only
`css/sovereign-synergy.css` uses `--cx-home-*` for its warm variants so a page
theme never redefines a canonical token. Custom properties resolve at
computed-value time, so the aliases hold regardless of stylesheet load order.
Every page loads `css/site.css`; add a new colour there, never inline.
The homepage also loads `css/home-base.css` (a small reset plus `cx-home-*`
helpers) and `css/sovereign-synergy.css`; neither is a second token source.
- **Background:** `#FDFBF7` (Ivory)
- **Surface:** `#FFFFFF` (White panels)
- **Primary accent:** `#C25E00` (Earthy Orange)
- **Brand secondary:** `#2E403B` (Deep Forest Green)
- **Text main:** `#121212` | **Text dim:** `#555555`
- **Font:** JetBrains Mono (all typography)
- **Border radius:** 4px (sharp institutional)
- **Logos:** black background, grayscale + brightness filter

## Page Inventory (24 routes, 26 HTML surfaces)
Every page renders the shared header (`#cx-nav`) and footer (`#cx-footer`) via
`nav.js`; the "Nav?" column marks whether the page also appears in the primary
desktop menus.

| Route | File | In nav? |
|-------|------|---------|
| `/` | `index.html` | ✅ |
| `/sdk` | `sdk/index.html` | ✅ |
| `/docs` | `docs/index.html` | ✅ |
| `/changelog` | `changelog/index.html` | ✅ (via Developers) |
| `/pricing` | `pricing/index.html` | ✅ (direct link) |
| `/partners` | `partners/index.html` | ✅ |
| `/operators` | `operators/index.html` | ✅ |
| `/enterprise` | `enterprise/index.html` | ✅ |
| `/research` | `research/index.html` | ✅ |
| `/terms` | `terms/index.html` | ✅ |
| `/about` | `about/index.html` | ✅ |
| `/security` | `security/index.html` | ✅ |
| `/privacy` | `privacy/index.html` | ✅ |
| `/commercial` | `commercial/index.html` | ✅ |
| `/commercial/pilot` | `commercial/pilot/index.html` | ✅ (via Commercial) |
| `/bos` | `bos/index.html` | ✅ |
| `/status` | `status/index.html` | ✅ (via Developers) |
| `/get-started` | `get-started/index.html` | ✅ (via Developers) |
| `/get-started/signup` | `get-started/signup/index.html` | — (linked from Get Started) |
| `/console` | `console/index.html` | ✅ (direct link) |
| `/account` | `account/index.html` | — (linked from Console) |
| `/console/card-return` | `console/card-return/index.html` | — (card return handler) |
| `/console/payfast-return` | `console/payfast-return/index.html` | — (Payfast return handler) |
| `/404.html` | `404.html` | — |

- **26 HTML surfaces = 24 routes + 2 standalone pages.** `privacy.html` is a standalone redirect; `404.html` is the error page. Neither is a primary route.
- **Verified delivery (public-safe):** `/commercial#verified-delivery` and `/docs#verification` describe reproducible evidence: claim, artefact, command, expected/observed result, independent rerun, 14-day challenge window, and a commercial proof pack with at least three independent verifications per module. It is evidence, not an instrument: no token, bond, transferable receipt, custody, client PII, or public offer.

- **Buyer-page split (decided 2026-12-06):** `/commercial` is the buyer and executive brief (surface readiness, evidence, pilot path). `/enterprise` is the deployment and capabilities page (procurement, governance, written scope). Both stay canonical and cross-link; neither redirects to the other. Do not merge them to reduce the route count.

## Ecosystem Facts (verified against the org, do not drift)

- **Public org repos (12, non-archived; measured 2026-12-03 via `GET /orgs/Conxian/repos?type=public`):** `lib-conxian-core`, `conxian-nexus`, `conxian-gateway`, `conxian_market` (**underscore**, not a hyphen), `conxius-wallet`, `conxius-platform`, `conxius-enclave-sdk`, `conxian-labs-site`, `conxian-org-site`, `conxian.github.io`, `governance-provider`, `.github`. Org total 15 = 12 public + 3 private. (`conxian-business` is **private** — it backs the BOS control plane and must not be linked from a public page.) `governance-provider` has **no LICENSE file** yet and is a placeholder pending issue #1167, so do not describe it as licensed or as a shipped surface.
- **Do not link `conxian-market`, `conxian_ui`, `conxius-docs`, or `conxian-infrastructure`** — those paths 404. `conxian_ui` / `conxius-docs` / `conxian-infrastructure` are retired or renamed.
- **Licenses (repo `LICENSE` is authoritative):** nexus **AGPL-3.0**; `conxian-org-site` **Apache-2.0**; core, gateway, wallet, enclave-sdk, platform, market, site, `.github` = MIT. The stack is **not** uniformly MIT. `tests/site-facts.test.cjs` pins the Nexus license so it cannot silently revert to the retired BUSL-1.1 label.
- **Product name:** the canonical label is **Conxius Enclave SDK**; "Conclave SDK" is retired and must not appear as a public label.
- **Status probes are runtime-scoped:** only **BOS, Gateway, Nexus** are commissioned runtimes in `/api/status`. Market/SDK/Corelibs/Platform are catalogued libraries, not probed services — do not claim they are probed.
- **Managed checkout rail:** ADR-009 makes the gateway the single monetization surface; Lightning subscription is the live rail. Internal only: card checkout via Paystack is registered and awaiting verification, and a Strike business wallet is pending. Do not advertise either on public pages; only the live rail is published. The gate is `MANAGED_BILLING_BASE_URL` (absence ⇒ managed tier unavailable). `MERCHANT_CHECKOUT_URL` is retired.
- **Crypto-only / zero-fiat-custody boundary:** Conxian Labs is a non-custodial software infrastructure provider, not a CASP/VASP. Do not add fiat handling, PII storage, or custodial key control to `conxian-nexus`, `conxian-gateway`, `conxius-enclave-sdk`, or `conxius-wallet`. Fiat conversion/settlement is an external licensed PSP/CASP adapter. Public pages, `llms.txt`, and terms must state this boundary and advertise only live rails.

## Known Issues
- **CI billing lock: RECURRED (observed 2026-12-24T23:21Z).** Every Actions job on `dev` head `73ec8ba` (`CI`, `Push on dev`, `Auto-Promotion`) failed with zero steps and the annotation *"The job was not started because your account is locked due to a billing issue."* It was clear on 2026-12-03 (`CI`, `Deploy (post-merge)`, `Code Quality: Push on main` all `completed/success`), so this is a recurrence, not a new condition. While it holds: the Actions lane is noise, `Auto-Promotion` cannot open a `dev→staged` candidate, CodeQL and `dependency-review` cannot run, and a `staged→main` evidence pack **cannot** be honestly produced because it requires a green `https://github.com/.../actions/runs/<id>` URL. Do not debug code against these runs, and do not fill the evidence pack from a failing run.
- **Promotion gate is enforced by CircleCI:** see the Promotion and release controls section. The required contexts are the five listed there; the gate is fail-closed from first install.
- **Required check vs. branch config (deadlock, fixed 2026-12-25):** `ci/circleci: promotion-policy` is required on `dev`, `staged` and `main`, but the job exists only in the `.circleci/config.yml` on `dev` (#518). A PR into `staged` or `main` whose head derives from those branches cannot produce the context, so it can never satisfy its own ruleset — this blocked the `main→staged` backmerge (#524). Resolution: promote `dev→staged` first (#525, the candidate carries the config), then backmerge (#526, #527). If the CircleCI config is ever changed again, land it on `dev` and promote before relying on the check on another branch.
- **No CSS build step** — all styles are hand-authored `css/*.css` files; no Tailwind, no generated CSS
- **Custom domain ownership split** — `www.conxian-labs.com` (proxied CNAME) and the apex (proxied CNAME, redirects to `www`) both resolve to `conxian-labs-yiu6o.ondigitalocean.app` (DigitalOcean App Platform; the earlier `conxian-labs-site.onrender.com` target is retired); `control.conxian-labs.com` is now a Cloudflare 301 redirect to `bos.conxian-labs.com` (Vercel removed 2026-11-03).

## CI/CD
- `.github/workflows/ci.yml` — build-and-test + security-scan (gitleaks) on push/PR to main, staged, and dev; also runs the branch-promotion policy unit tests.
- `.github/workflows/branch-promotion-policy.yml` — read-only, trusted-default-branch promotion enforcement for PRs targeting main/staged/dev.
- `.github/workflows/auto-promotion.yml` — opens immutable promotion candidates: on push to `dev`/`staged` (`dev`→`staged`, `staged`→`main`) and an hourly soak re-check that promotes `staged`→`main` once `MIN_MAINNET_DWELL_HOURS` (default 12) is met.
- `.github/workflows/deploy.yml` — post-merge smoke check: asserts the live site answers `/api/health` after a `main` push. It does not deploy; deployment is out-of-band via the App Platform API.
- `.github/workflows/dependency-review.yml` — on PR when lockfiles change
- **DigitalOcean App Platform**: app `conxian-labs` → service `labs` from `main`; deployed via API, verified by `deploy.yml`
- **GitHub Pages**: org-level (`conxian.github.io` → `pages.conxian-labs.com`), separate from this repo's pipeline; repo-level Pages retired

## Integration Landscape

| Service | Projects / Resources | Status |
|---|---|---|
| **DigitalOcean App Platform** | `conxian-labs` — service `labs`, Node.js, `conxian-labs-yiu6o.ondigitalocean.app` | ✅ Deployed |
| **Supabase** | `Conxian BOS` (supabase-ref-redacted) — PG 17.6, eu-central-1 | ✅ ACTIVE_HEALTHY |
| **Supabase** | `Conxian-platform` (supabase-ref-redacted) — PG 17.6, eu-central-1 | ✅ ACTIVE_HEALTHY |
| **NEON** | `Gateway` (neon-ref-redacted) — PG 18, aws-ap-southeast-1 | ✅ Active |
| **NEON** | `Conxian Nexus` (neon-ref-redacted) — PG 17, aws-eu-central-1 | ✅ Active |

- **Custom domain**: `www.conxian-labs.com` and `conxian-labs.com` are proxied CNAMEs to `conxian-labs-yiu6o.ondigitalocean.app`, served through the `conxian-proxy` Worker; the apex redirects to `www`. `control.conxian-labs.com` is a Cloudflare 301 redirect to `bos.conxian-labs.com` (Vercel removed 2026-11-03).
- **NEON org**: `neon-org-ref-redacted` (personal API key) — inventory retained privately in `.github-private/restricted/2026-11-14/`
- **Supabase org**: `supabase-org-ref-redacted` (PAT `sbp_...`)

---
*CONXIAN-LABS // 2026 // SOVEREIGN AUTONOMOUS BUSINESS (SAB)*

## Hosting constraints (verified 2026-11-30)

The site runs on DigitalOcean App Platform behind Cloudflare. **The App Platform ingress
replaces an upstream `503` with its own branded `504` HTML page.** Measured in production:
`POST /api/onboarding/subscribe` and `POST /api/onboarding/verify` returned `504 text/html`
while the same code returned `503` JSON locally, and the response body was DO's error page.

So a business-state answer ("this offer is not available") must never use `503`. It returns
`200` with `availability: "unavailable"` and a `code`, matching `/api/pricing/managed`. Use
`unavailable(res, payload)` in `server.js`; `tests/unavailable-status.test.cjs` fails the
build if `res.status(503)` returns.

`502`/`504` remain reserved for genuine upstream failures. `503` from the Cloudflare Worker
intake receiver is unaffected — Workers do not rewrite it.
