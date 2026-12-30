# Flow 02 · Product, Proposition, Plan and Sale Orchestrator

- **Result:** PASSED
- **Started:** 2026-12-30T08:14:00.583Z
- **Duration:** 1m 6s
- **Tests:** 1 (passed 1, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-02-partner-catalog.spec.ts --workers=1` with E2E_BUSINESS=1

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

## Flow 02 · Product, Proposition, Plan and Sale Orchestrator

Status: **passed** (1m 3s)

| Step | Result | Time |
|---|---|---|
| 01 · Onboard Enterprise → Verify Email → Admin Login | passed | 18.8s |
| 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | passed | 13.1s |
| 02 · Create Product and submit it for review | passed | 2.9s |
| 03 · Approve Product | passed | 3.5s |
| 04 · Create Proposition with general and partner revenue targets | passed | 3.5s |
| 05 · Create Plan, submit and approve it | passed | 15.2s |
| 06 · Partner creates the Sale Orchestrator | passed | 3.5s |

## Note: first attempt of this session failed

The first run of the full set (about 8 minutes earlier) failed at step 01 with `apiRequestContext.get: Timeout 30000ms exceeded`
on a Brevo open-tracking link (`.../tr/op/...`). Cause: `tests/e2e/helpers/action-link.ts` requested every `sendibt` link of the mail,
including the open-tracking pixel link, and a hanging request failed the whole step. The helper now only follows click-tracking
links (`/tr/cl/`), with a 10 s limit per link, and skips a link that does not answer. The result above is the re-run of this flow
alone after that fix. Flows 01, 03 and 04 first passed with the old helper and were then re-run with the fixed helper; all three passed again (see their result files).
