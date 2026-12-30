# Flow 01 · Tenant onboarding, email verification and admin login

- **Result:** PASSED
- **Started:** 2026-12-30T08:21:39.544Z
- **Duration:** 41.8s
- **Tests:** 1 (passed 1, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-01-tenant-admin.spec.ts --workers=1` with E2E_BUSINESS=1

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

## Flow 01 · Tenant onboarding, email verification and admin login

Status: **passed** (39.5s)

| Step | Result | Time |
|---|---|---|
| 01 · Onboard Enterprise → Verify Email → Admin Login | passed | 21.9s |
| 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | passed | 14.4s |
