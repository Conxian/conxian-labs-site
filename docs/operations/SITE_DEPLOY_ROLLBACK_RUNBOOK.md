# Labs site deploy and rollback runbook

**Service:** `labs-site` · **Owner:** `conxian-labs-operations` ·
**Last verified:** 2026-12-06 · **Review:** monthly and after a failed deploy or SEV1/SEV2.

Use this runbook to deploy, verify and roll back the public site. It records the
controls that already exist in `.github/workflows/deploy.yml` and
`.github/workflows/rollback.yml`; it does not replace them.

---

## 1. Scope

- Production host: DigitalOcean App Platform app `conxian-labs`, service `labs`,
  at `https://www.conxian-labs.com`.
- Source: `main` after the `dev -> staged -> main` promotion route.
- Deploy is triggered through the App Platform API, not by a platform
  `deploy_on_push` flag.
- Rollback is a manual workflow that rolls the app back and records the rolled-back
  commit as a deployment.

Out of scope: gateway, nexus and BOS runtime operations; those have their own
runbooks.

---

## 2. Preconditions

Before deploying:

1. The change is linked to an issue with measurable acceptance.
2. The PR records change type, service impact, risk, rollback and verification.
3. The promotion route is valid and the exact head passed the required checks.
4. The change is merged to `main`; do not deploy an unmerged branch.
5. No open SEV1/SEV2 incident makes a deploy unsafe.

A green PR check proves the candidate passed its checks; it does not prove the
deployed service is healthy.

---

## 3. Deploy

The Deploy workflow runs on every push to `main` and can also be started manually.

1. Open **Actions -> Deploy (post-merge) -> Run workflow** on `main`, or merge the
   promoted change.
2. Confirm the run:
   - triggers App Platform deployment for app `423578d1-b07c-4418-b2d2-3c5205274064`;
   - waits for phase `ACTIVE` (up to 6 minutes);
   - asserts `https://www.conxian-labs.com/api/health` returns
     `"liveness":"alive"`;
   - fails if the site claims `"status":"healthy"` while dependencies are
     unverified, or reports `"provider":"Render"`;
   - emits a deployment manifest and publishes it to the
     `deployment-manifests` branch.
3. Record the workflow run URL, deployment id and commit SHA on the change issue.

Do not declare success from the merge alone. The deploy job's live assertion is the
first read-back.

---

## 4. Verify

Run these checks after the deploy job succeeds:

```bash
curl -fsS https://www.conxian-labs.com/api/health
curl -fsS https://www.conxian-labs.com/api/status
curl -fsS https://www.conxian-labs.com/api/site-map
curl -fsS -o /dev/null -w '%{http_code}\n' https://www.conxian-labs.com/
curl -fsS -o /dev/null -w '%{http_code}\n' https://www.conxian-labs.com/console
```

Accept the deploy only when:

- `/api/health` is alive and does not overclaim readiness;
- `/api/status` reports the expected service state and host identity;
- `/api/site-map` still lists the expected surfaces;
- the home and console pages return `200`;
- the deployment manifest on `deployment-manifests` matches the deployed commit.

A probe is reachability, not entitlement or adoption.

---

## 5. Roll back

Use rollback when the deployed change causes a user-facing failure, a health
assertion failure, or an incident mitigation requires the previous deployment.

1. Open **Actions -> Rollback -> Run workflow**.
2. Leave `deployment-id` empty to target the deployment the active one replaced,
   or enter a specific deployment id.
3. Leave `pin` false unless the owner deliberately wants to block later deploys
   until the pin is committed or reverted.
4. Confirm the workflow:
   - rolls the app back through the App Platform API;
   - probes `https://www.conxian-labs.com/api/health`;
   - checks out the rolled-back commit and emits a deployment manifest;
   - publishes the manifest to `deployment-manifests`.
5. Re-run the verification commands in section 4.
6. Record the rollback deployment id, target deployment id, commit SHA, workflow
   run URL and health evidence on the incident or change issue.

If the rollback is pinned, record who will commit or revert the pin and by when.

---

## 6. Incident route

- **SEV1/SEV2:** open an `[incident]` issue, set the severity, name the Incident
  Commander, and update at the required cadence.
- **Security:** do not open a public issue; use `SECURITY.md` private reporting and
  treat it as SEV1.
- **Recurring cause:** open a `[problem]` issue and add a known-error entry after
  the review.
- **Status communication:** use the public status surface only for verified state;
  never publish unverified cause or customer impact.

Resolution requires the health, status and originating alert to clear. Closing the
issue without those is not resolution.

---

## 7. Evidence to retain

| Evidence | Where |
|---|---|
| Deploy/rollback workflow run | GitHub Actions run URL |
| Deployment id and phase | App Platform API response / workflow log |
| Source commit | Workflow log and `deployment-manifests` |
| Health and status read-back | Issue comment with the command output |
| Incident timeline and review | Incident issue; private review if restricted |

Do not paste secrets, tokens, customer data or provider credentials into the issue.

---

## 8. Failure modes

| Symptom | First check | Action |
|---|---|---|
| Deploy job cannot trigger App Platform | `DO_API_TOKEN` secret and app id | fix the secret/permission; do not bypass with a manual host edit |
| Deployment phase `ERROR`/`CANCELED` | App Platform build logs | fix the build; redeploy; do not declare success |
| `/api/health` not alive | App Platform runtime logs | roll back if the change caused it; open an incident |
| Health overclaims readiness | `/api/health` body | fix the claim; this is a truth regression, not a cosmetic issue |
| Rollback blocks later deploys | `pin` input | commit or revert the pin deliberately; record the owner |
| Status page disagrees with the API | `/api/status` vs rendered page | treat as a truth defect; fix the renderer, not the API |
