# Contract suite (API, tests/contract)

- **Result:** PASSED
- **Started:** 2026-12-30T08:07:04.879Z
- **Duration:** 6m 28s
- **Tests:** 898 (passed 898, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test --project=contract --workers=1`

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

## Results by file

| File | Passed | Failed | Skipped |
|---|---|---|---|
| contract.setup.ts | 1 | 0 | 0 |
| contract.teardown.ts | 1 | 0 | 0 |
| contract.ts | 891 | 0 | 0 |
| conventions.contract.spec.ts | 5 | 0 | 0 |

Per-case expectations and backend answers: `tests/contract/CASES.md` (regenerate with `npm run test:contract:cases` after a run with the default reporters).
