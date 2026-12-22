# Stale-claim audit — conxian-labs-site (session 9 of 16)

> **Date:** 2026-12-20 | **Commit:** `ff0a167` | **Method:** current-facing site/docs vs code
> **Scope:** `README.md`, `package.json`, `docs/index.html`, `sdk/index.html`
> **Excluded by design:** changelog/archive pages, generated assets.

## Verdicts

| # | Claim | Source | Evidence | Verdict | Action |
|:--|:---|:---|:---|:---|:---|
| 1 | "2.1.0 is the latest crates.io release; the repository's 2.2.0 line is not tagged or published yet" | `sdk/index.html` | SDK `v2.2.1` is tagged (2026-12-17) | **Stale** | Text corrected; `cargo add @2.1.0` kept as the confirmed crates.io pin |
| 2 | `cargo add lib-conxian-core@0.3.3` | `docs/index.html` | Core is 0.4.1 | **Stale** | Fixed to 0.4.1 |
| 3 | "latest published GitHub release v1.1.0 (2026-07-10)" | README | GitHub releases: v1.1.0, 2026-07-10 | Accurate | — |
| 4 | `package.json` version 1.1.0 | `package.json` | Matches README | Accurate | — |

## Fixed in this PR

- `docs/index.html`: Core install pin → 0.4.1.
- `sdk/index.html`: removed the false "2.2.0 line is not tagged" claim and pointed at the
  v2.2.1 tag while keeping the confirmed crates.io pin.

## Registry verification (2026-12-20)

crates.io (public index): `lib-conxian-core` **0.4.0**, `conxius-enclave-sdk` **2.1.0**.
The Core install command was corrected from 0.4.1 to 0.4.0; 0.4.1 is the repository's
unreleased line. The SDK page already keeps 2.1.0 as the confirmed pin and points at the
v2.2.1 tag.

## Next session

`conxian-org-site` (L2 corporate site). Then `conxian.github.io`, `.github`,
`.github-private`, `conxian-tenant0-access`, `dual-spiral-research-extension`,
`governance-provider`.
