# Public service catalogue — conxian-labs-site

Public-safe view of the `labs-site` service record. The canonical registry is
`ops/service-registry.json` in the access-gated business repository; this table
does not replace it and does not create a second source of truth.

---

## 1. Services

| Service | Role | Owner repository | Criticality | Public health | SLO target | Runbook |
|---|---|---|---|---|---|---|
| `labs-site` | Commercial surface, public status, console | `Conxian/conxian-labs-site` | high | <https://www.conxian-labs.com/api/health> | 99.0% availability (declared target; not yet independently measured) | [`SITE_DEPLOY_ROLLBACK_RUNBOOK.md`](SITE_DEPLOY_ROLLBACK_RUNBOOK.md) |
| `console` | Self-serve Lightning checkout, key claim, subscription lookup | `Conxian/conxian-labs-site` | high | <https://www.conxian-labs.com/api/pricing/managed> plus the onboarding APIs | inherits `labs-site` | [`SITE_DEPLOY_ROLLBACK_RUNBOOK.md`](SITE_DEPLOY_ROLLBACK_RUNBOOK.md) |
| `gateway` | Managed billing, x402, provider routing | `Conxian/conxian-gateway` | critical | <https://gateway.conxian.org/api/v1/health> | 99.5% (measured since 2026-12-03; insufficient history) | `conxian-gateway/docs/` |
| `nexus` | Chain observation, proof verification, price oracle | `Conxian/conxian-nexus` | critical | <https://nexus.conxian.org/health> | see canonical registry | `conxian-nexus/docs/` |
| `bos` | Business operating system | `Conxian/conxian-business` | high | <https://bos.conxian-labs.com/api/health> | see canonical registry | `conxian-business/docs/operations/` |
| `org-site` | Protocol information surface | `Conxian/conxian-org-site` | medium | <https://conxian.org/> | see canonical registry | `conxian-org-site/README.md` |

A target is not a measurement. The SLO becomes a claim only when the measurement
window, exclusions and missing-data rate are recorded and independently readable.

---

## 2. `labs-site` capabilities

| Capability | State | Public evidence |
|---|---|---|
| `public-status` | live | `/api/status` |
| `commercial-offers` | live | `/pricing` |
| `agent-discovery` | live | `/.well-known/api-catalog`, `/llms.txt` |
| `self-serve-onboarding` | implemented in this repo | `/console`, `/api/onboarding/*` |
| `lightning-subscription` | implemented in this repo; live only when the gateway offer reports available | `/api/pricing/managed` |

The canonical registry currently records `public-status`, `commercial-offers` and
`agent-discovery`. The console capabilities are implemented here; the registry
update is tracked separately so this public view does not overstate the canonical
record.

---

## 3. Service boundary

`labs-site` is a non-custodial software and information surface. It does not:

- hold customer funds, private keys or signing authority;
- custody fiat or crypto assets;
- act as a crypto asset service provider (CASP) or virtual asset service provider
  (VASP);
- provide a staffed support desk or a contractual SLA by publishing this page.

Fiat conversion and settlement, where offered, are performed by external licensed
payment providers. The site relays a gateway invoice and never decides settlement.

---

## 4. Evidence sources

| Question | Source |
|---|---|
| Is the process alive? | `GET /api/health` |
| Are the advertised hosts reachable? | `GET /api/status` (`routes[]`) |
| What surfaces exist? | `GET /api/site-map` |
| Is the managed tier purchasable? | `GET /api/pricing/managed` |
| What was deployed? | `deployment-manifests` branch and the Deploy workflow run |
| What is the canonical service record? | `ops/service-registry.json` in the access-gated business repository |

---

## 5. Change and incident routes

- Change: open a `[change]` issue and link the PR; record type, risk, rollback and
  verification in the PR.
- Incident: open an `[incident]` issue and follow the runbook.
- Problem: open a `[problem]` issue after a recurring or SEV1/SEV2 cause.
- Service request: open a `[request]` issue; never include secrets or customer data.
- Security: use `SECURITY.md` private reporting, not a public issue.
