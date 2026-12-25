# Contributing to Conxian Labs Site

We welcome community contributions that improve the public Conxian Labs site and documentation.

This repository contains the dynamic Node.js/Express web service and public policy documents for Conxian Labs.

## Issue Workflow

1. Find or open a GitHub issue describing the proposed change.
2. Comment on the issue if you plan to work on it to reduce duplicate effort.
3. Submit a pull request with a clear description and linked issue.

## Standards

- Maintain the "Ivory Foundation" aesthetic.
- Ensure WCAG AAA compliance.
- Use 'JetBrains Mono' for all typography.

## Pull Request Process

1. Create a descriptive branch for your change.
2. Link your pull request to the relevant GitHub issue.
3. Request review from the appropriate owners (see `CODEOWNERS`).
4. Ensure the change does not introduce secrets, private keys, or privileged operational details.


## Agent contributors

Agent workspaces are ephemeral. Push every commit to `origin` and open or update
a pull request in the same turn; do not leave local-only work. Start from the
latest `origin/dev`, rebase before pushing, and re-sync after merges. Use
`PERSONAL_ACCESS_TOKEN` if the integration token or session expires.

## Promotion and release controls

- Feature, fix, documentation, and maintenance PRs target `dev`.
- Only `dev` may promote to `staged`; only `staged` may promote to `main`. Do not retarget or update immutable promotion branches.
- The Branch Promotion Policy check runs from the trusted default branch on PRs to `dev`, `staged`, and `main`. It validates branch route and exact promotion metadata; staged-to-main requires a complete Mainnet Acceptance Evidence Pack.
- Before any staged-to-main merge, confirm the five required status contexts are green on the exact head — `ci/circleci: verify`, `ci/circleci: tests`, `ci/circleci: promotion-policy`, `GitGuardian Security Checks` and `Socket Security: Pull Request Alerts` — a genuine independent review is recorded, and the Mainnet Acceptance Evidence Pack is complete. Those five are configured in rulesets `29454253` (`dev`), `29454254` (`staged`) and `29666829` (`main-required-checks`). The `main` ruleset (`23017156`) adds deletion and force-push protection plus a pull request requirement, but requires no status checks of its own. `Enforce branch promotion rules` is **not** a required context in this repository; it is required only in `.github` and `conxian-org-site`. A green local test run is not a substitute for the required checks.
- A deployment signal, HTTP 200, draft conversion, or green build does not constitute production acceptance. Record the exact source, artifact, deployment, health, runtime journey, and independent acceptance evidence.
