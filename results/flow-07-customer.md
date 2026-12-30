# Flow 07 · Customer registration, purchase and complaint

- **Result:** PASSED
- **Started:** 2026-12-30T08:24:19.588Z
- **Duration:** 1m 50s
- **Tests:** 1 (passed 1, failed 0, flaky 0, skipped 0)
- **Command:** `node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-07-customer.spec.ts --workers=1` with E2E_BUSINESS=1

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

## Flow 07 · Customer registration, purchase and complaint

Status: **passed** (1m 47s)

| Step | Result | Time |
|---|---|---|
| 01 · Onboard Enterprise → Verify Email → Admin Login | passed | 20.6s |
| 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | passed | 15.5s |
| 02 · Create Product and submit it for review | passed | 3.5s |
| 03 · Approve Product | passed | 4.1s |
| 04 · Create Proposition with general and partner revenue targets | passed | 3.8s |
| 05 · Create Plan, submit and approve it | passed | 16.2s |
| 06 · Partner creates the Sale Orchestrator | passed | 3.6s |
| 07 · Partner reads the customer-portal QR | passed | 0.2s |
| 08 · Partner submits a sale with the Customer's email (creates the Customer) | passed | 2.2s |
| 09 · Customer verifies the email, sets a password and logs in | passed | 16.4s |
| 10 · The invoice of the sale is linked to the Customer | passed | 0.3s |
| 11 · Customer views the invoice | passed | 2.3s |
| 12 · Customer files a complaint about the invoice | passed | 0.7s |
| 13 · Partner Admin sees the notification on the Home page | passed | 5.0s |
| 14 · Partner Admin accepts, answers and resolves the complaint | passed | 7.4s |
| 15 · Customer sees the resolution and the update notification | passed | 1.9s |
