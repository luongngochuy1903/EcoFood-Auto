# Flow 02 · Built JS/CSS assets are reachable

- **Result:** PASSED
- **Started:** 2026-12-30T08:01:12.693Z
- **Duration:** 1.6s
- **Tests:** 1 (passed 1, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-02-assets.spec.ts --workers=1` with PLAYWRIGHT_BASE_URL=http://127.0.0.1:8080

## Environment

- API: http://localhost:8081
- Frontend (e2e): http://localhost:5173/ · smoke target: http://127.0.0.1:8080 (built bundle, `vite preview`)
- Keycloak: https://idp.ecofood.dpdns.org
- Mail inbox: https://tempmail.plus
- Mode: existing (data created by the run is deleted at the end)
- backend: main @ b3b7632
- frontend: SCR-44 @ b67dc93 (+ uncommitted changes)
- corebe: main @ 65d1da9
- corefe: main @ e4f89e9
- auto: main @ c5c3975 (+ uncommitted changes)

## Flow 02 - Built JavaScript and CSS assets are reachable

Status: **passed** (0.1s)
