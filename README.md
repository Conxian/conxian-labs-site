# Conxian Labs Site

Official website repository for Conxian-Labs.

## About Conxian-Labs

Conxian-Labs is the builder and operator layer around the broader Conxian ecosystem. It maintains the public portfolio, supporting infrastructure, research surfaces, and ecosystem directory that help users, developers, partners, and operators navigate the stack.

Conxian itself is the protocol and DAO-facing layer. Conxian-Labs does not replace protocol ownership; it builds, operates, and supports the surrounding public surfaces that make the ecosystem usable, understandable, and easier to adopt.

## Purpose

Host the Conxian-Labs public site and serve as the portfolio, trust, and discovery surface for the wider Conxian ecosystem.

## Status

**Active public surface.** This repository is maintained as a public information and navigation layer for Conxian-Labs and linked ecosystem repositories.

The latest published GitHub release is `v1.1.0` (2026-07-10). This repository remains a deployment-tracked public site rather than a versioned application release surface; the release is a point-in-time site snapshot, not an application support commitment.

## Audience

Use this repository if you need:

- Conxian-Labs portfolio and public-facing site content
- links to current ecosystem repositories
- governance, contribution, and security policy references
- public trust and discovery material

For protocol implementation, wallet behavior, or service-side engineering, use the owning repository directly.

## Scope

This repository contains the Labs public website, related public content, and trust-policy references. It does not define protocol governance authority, product implementation logic, or private internal operations.

## Governance relation

This repository is maintained by Conxian-Labs as the builder and operator surface around the public Conxian ecosystem. It does not act as the governance authority for the Conxian protocol or DAO.

## Strategic Boundary & Zero-Token Mandate

The Conxian ecosystem is rooted in **Bitcoin L1** and introduces no native Conxian token, native staking incentive or speculative tokenomics. External assets, bridges and independently evidenced staking adapters remain in scope; their availability requires operation-specific evidence.

The ecosystem enforces a strict two-tier domain posture:
- **`conxian.org` (Protocol & Developer Surface)**: Technical references, public governance identity, reusable primitives and independently evidenced verification. Each repository's license is authoritative; Nexus is AGPL-3.0 licensed, so the ecosystem is not uniformly MIT licensed.
- **`conxian-labs.com` (Corporate & B2B Operations Surface)**: Builder/operator information, managed-service discovery and scoped enterprise evaluation. Actual managed availability, entitlement and SLA commitments require separate operational acceptance.

## Verified delivery

Commercial claims are backed by reproducible evidence. A verification records a narrow claim, a
public artefact, the exact command, the expected result, and the observed result; an independent
verifier reruns it and publishes their transcript. A commercial proof pack requires at least three
independent verifications per module, at least one independent expert, a 14-day challenge window,
and no open disputes. Verified delivery is evidence, not an instrument: it creates no token, bond,
transferable receipt, custody, client PII, or public offer.

- Buyer view: [`/commercial#verified-delivery`](https://www.conxian-labs.com/commercial#verified-delivery)
- Technical notes: [`/docs#verification`](https://www.conxian-labs.com/docs#verification)
- Machine-readable boundary: [`/llms.txt`](https://www.conxian-labs.com/llms.txt)

## 2026 Core Execution Targets

- **`conxian-nexus` (Verification Engine)**: State observation/proof and administrative workflow interfaces. SP1/RISC Zero are research directions; this site does not establish a deployed universal zkVM verifier.
- **`conxian-gateway` (Commercial Bridge)**: Enterprise middleware translating ISO 20022 messaging (XML/JSON) to tokenless routing with rate limiting, API key middleware, and audit logging.
- **`conxius-enclave-sdk` (Hardware Security)**: Non-custodial key-management, signing and attestation interfaces; actual device/provider/trust/replay and independent security evidence qualify each operation.
- **`conxius-platform` (Enterprise Orchestration)**: Platform scaffolding, telemetry and lifecycle contracts. A dashboard build does not establish multi-cloud availability or an accepted SLA.

The domain declarations below are intended placement, not proof of live routing.
The current map contains conflicting Labs/control ownership declarations tracked
under Platform #1167 and Business #1349; qualified source, auth/state and rollback
read-back are required before any cutover.

## Relationship to the Conxian stack

- [`conxian_market`](https://github.com/Conxian/conxian_market) is the settlement and fee-model SDK under active development (liquidity routing, order matching, and asset settlement are not yet live).
- [`conxian-gateway`](https://github.com/Conxian/conxian-gateway) is the middleware and integration surface.
- [`conxian-nexus`](https://github.com/Conxian/conxian-nexus) is the synchronization and proof layer.
- [`conxius-wallet`](https://github.com/Conxian/conxius-wallet) is the non-custodial reference client.
- [`conxius-platform`](https://github.com/Conxian/conxius-platform) is the platform and environment scaffolding layer.
- [`conxius-enclave-sdk`](https://github.com/Conxian/conxius-enclave-sdk) and [`lib-conxian-core`](https://github.com/Conxian/lib-conxian-core) provide shared primitives and reusable libraries.

## Naming and branding conventions

- **Conxian** = protocol, DeFi, DAO-facing, and public ecosystem identity.
- **Conxian-Labs** = builder, operator, company, and portfolio identity.
- **Conxius** = product naming used by some application, platform, and wallet repositories.

## Maintenance expectations

- `main` hosts the active public site and policy documents.
- Non-security issues and pull requests are triaged on a best-effort weekly cadence.
- Security reports are acknowledged according to [SECURITY.md](./SECURITY.md).
- Historical branches are not guaranteed ongoing maintenance.

## Deployment posture

- **Authoritative production host**: DigitalOcean App Platform (app `conxian-labs`, service `labs`), built from `main` at `https://www.conxian-labs.com`. Deploys are triggered through the App Platform API, not by push. Render is retired for this site.
- **GitHub Pages**: Retired for this repository. The org-level Pages surface (`conxian.github.io` → `pages.conxian-labs.com`) is a separate concern and does not carry production authority for this site.
- Treat Gateway, Vault/KMS, and Nexus endpoint hostnames mentioned in this repository as planned or non-public unless explicitly marked active. The routing table below is declared intent: `sdk`, `platform` and `market.conxian.org` did not resolve in DNS when last measured, and `GET /api/status` reports the measured state of every host under `routes[]`.
- If formal GitHub releases are later adopted for the site, keep release notes aligned with deployment guidance so public readers can distinguish code changes from live-site changes.

## Service Endpoints & Strict Domain Routing

Conxian maintains a strict legal and architectural firewall separating the open-source protocol distribution surface (`conxian.org`) from the corporate B2B entity (`conxian-labs.com`):

### Protocol & Developer Surface (`conxian.org`)
- `nexus.conxian.org`: `conxian-nexus` (Decentralized Proof & Price Oracle & Proof Synchronization)
- `gateway.conxian.org`: `conxian-gateway` (Middleware, Fusion Auth & Sentinel Secret Filter)
- `sdk.conxian.org`: `conxius-enclave-sdk` (Hardware Enclave Key Management & Signing SDK)
- `platform.conxian.org`: `conxius-platform` (Platform Environment & Container Orchestration)
- `market.conxian.org`: `conxian_market` (settlement and fee-model SDK, in development — execution and settlement are not yet live)

### Corporate & Operations Surface (`conxian-labs.com`)
- `bos.conxian-labs.com`: `conxian-business` (Business Operating System — state orchestration and governance)
- `www.conxian-labs.com`: `conxian-labs-site` (authoritative builder and operator surface, DigitalOcean App Platform)


## Business-as-a-Platform (BaaP) Architecture

Conxian operates as an integrated **Business-as-a-Platform (BaaP)** ecosystem powering sovereign autonomous business execution, risk management, asset settlement, and cryptographic trust boundaries.

### Domain Posture Alignment
- **`conxian.org`**: Open-Source Protocol, Public Governance, & Developer Distribution Surface.
- **`conxian-labs.com`**: Builder, Operator, Enterprise Solutions, & B2B Infrastructure Support Surface.

### 6 Core Platform Service Pillars
1. **Business Operating System (BOS)**: Sovereign Autonomous Business (SAB) operating model, state orchestration, and enterprise workflow governance (access-gated control plane).
2. **Conxian Nexus**: Proof and price-oracle surface with state-observation and verification interfaces; SP1/RISC Zero remain research directions.
3. **Gateway (Fusion & Sentinel)**: High-throughput API middleware, unified JWT/Enclave authentication (`Fusion`), and secret filtering (`Sentinel`).
4. **Conxian Market**: Settlement and fee-model SDK under active development; liquidity routing, order matching, and asset settlement are not yet live.
5. **Conxius Enclave SDK**: Cross-platform enclave key management and hardware attestation interface (MuSig2, Schnorr, Taproot, BitVM, Android TEE, Apple Secure Enclave, WASM).
6. **Corelibs**: Shared cryptographic primitives, security specifications, and core protocol libraries (`lib-conxian-core`).

### Dynamic API Discovery Endpoints
- `GET /api/health`: Platform runtime health, Node version, and deployment status.
- `GET /api/site-map`: Programmatic route directory across all public surfaces.
- `GET /api/services`: BaaP service catalogue. Each row states whether it is `probed` and its measured `lifecycle` (`uncommissioned` or `production`), never a blanket "active".
- `GET /api/status`: probed runtime reachability, plus `catalogue[]` for surfaces with no runtime to probe (`probed: false` with a reason), plus `routes[]` with a measured DNS resolution per advertised host, plus `ageMs`.

## Technical architecture

- Express.js (Node.js) web service with static HTML5 / CSS3 / Vanilla JavaScript
- "Ivory Foundation" visual standard
- `JetBrains Mono` typography
- SVG-based repository relationship schematic

## Security

Do not disclose vulnerabilities publicly. Use [SECURITY.md](./SECURITY.md) or `security@conxian-labs.com`.

## Policies

- [CONTRIBUTING.md](./CONTRIBUTING.md)
- [SECURITY.md](./SECURITY.md)
- [CODEOWNERS](./CODEOWNERS)
- [GOVERNANCE.md](./GOVERNANCE.md)
- [LICENSE](./LICENSE)
- [REPO_OWNERSHIP.md](./REPO_OWNERSHIP.md)

## Contact

- General: [info@conxian-labs.com](mailto:info@conxian-labs.com)
- Support: [support@conxian-labs.com](mailto:support@conxian-labs.com)
- Security: [security@conxian-labs.com](mailto:security@conxian-labs.com)

## License

MIT
