# Flow 06 · Sale transaction, data access rules and Business Dashboard

- **Result:** PASSED
- **Started:** 2026-12-30T08:22:23.322Z
- **Duration:** 1m 54s
- **Tests:** 1 (passed 1, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-06-sale-dashboard.spec.ts --workers=1` with E2E_BUSINESS=1

## Environment

- API: http://localhost:8081
- Frontend (e2e): http://localhost:5173/
- Keycloak: https://idp.ecofood.dpdns.org
- Mail inbox: https://tempmail.plus
- Mode: existing (data created by the run is deleted at the end)
- backend: main @ b3b7632
- frontend: SCR-44 @ b67dc93 (+ uncommitted changes)
- corebe: main @ 65d1da9
- corefe: main @ e4f89e9
- auto: main @ c5c3975 (+ uncommitted changes)

## Flow 06 · Sale transaction, data access rules and Business Dashboard

Status: **passed** (1m 51s)

| Step | Result | Time |
|---|---|---|
| 01 · Onboard Enterprise → Verify Email → Admin Login | passed | 20.8s |
| 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | passed | 14.4s |
| 02 · Create Product and submit it for review | passed | 4.0s |
| 03 · Approve Product | passed | 3.8s |
| 04 · Create Proposition with general and partner revenue targets | passed | 3.3s |
| 05 · Create Plan, submit and approve it | passed | 22.8s |
| 06 · Partner creates the Sale Orchestrator | passed | 4.0s |
| 07 · Submit Transaction (200) | passed | 2.3s |
| 08 · Data Access Rules for the Business Dashboard | passed | 8.3s |
| 09 · Verify Dashboard as Enterprise (Proposition target) | passed | 16.5s |
| 10 · Verify Dashboard as Ecosystem Partner (partner target) | passed | 7.9s |
