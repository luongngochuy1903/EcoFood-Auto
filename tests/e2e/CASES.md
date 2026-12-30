# E2E test — kết quả các flow

> File sinh tự động bởi `node tests/e2e/cases.mjs` (`npm run test:e2e:cases`) từ `test-results/report.json`, gộp với kết quả trước đó trong `tests/e2e/results.json`. Mỗi flow giữ kết quả lần chạy gần nhất của nó. Đừng sửa tay: chạy lại flow rồi sinh lại file.

E2E chạy trên giao diện thật (project `chromium`, `tests/e2e/flow-*.spec.ts`) với FE + backend + Keycloak đang chạy. Các flow chỉ chạy khi `E2E_BUSINESS=1`; trên backend có sẵn (`E2E_ENV_MODE=existing`) mỗi flow tự xóa dữ liệu Mongo và realm Keycloak của chính nó sau khi chạy.

Tổng: **4** flow — ✅ 4 đạt · ❌ 0 không đạt · ⚠️ 0 flaky · ⏭ 0 bỏ qua · ⚪ 0 chưa chạy.

## Tổng quan

| | Flow | Kết quả | Bước đạt | Thời gian | Lần chạy |
|---|---|---|---|---|---|
| ✅ | [Flow 01 · Tenant onboarding, email verification and admin login](#flow-01-tenant-admin) | đạt | 2/2 | 38.4s | 2026-12-30 06:41 UTC |
| ✅ | [Flow 02 · Product, Proposition, Plan and Sale Orchestrator](#flow-02-partner-catalog) | đạt | 7/7 | 53.9s | 2026-12-30 06:41 UTC |
| ✅ | [Flow 03 · Sale transaction, data access rules and Business Dashboard](#flow-03-sale-dashboard) | đạt | 11/11 | 1m18s | 2026-12-30 06:42 UTC |
| ✅ | [Flow 04 · Customer registration, purchase and complaint](#flow-04-customer) | đạt | 14/14 | 1m29s | 2026-12-30 06:44 UTC |

<a id="flow-01-tenant-admin"></a>
## ✅ Flow 01 · Tenant onboarding, email verification and admin login

- File: `tests/e2e/flow-01-tenant-admin.spec.ts`
- Kết quả: đạt · 38.4s · 2026-12-30 06:41 UTC
- Run ID: `e2e328c31e6`
- Dọn dữ liệu: mongo: đã xóa 9 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, audit_events 2)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e328c31e6-6b34a792 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 21.3s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 13.6s |  |

<a id="flow-02-partner-catalog"></a>
## ✅ Flow 02 · Product, Proposition, Plan and Sale Orchestrator

- File: `tests/e2e/flow-02-partner-catalog.spec.ts`
- Kết quả: đạt · 53.9s · 2026-12-30 06:41 UTC
- Run ID: `e2e9b6331e9`
- Dọn dữ liệu: mongo: đã xóa 34 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, product 1, product_process 2, product_audit 3, proposition 1, orchestrator 1, audit_events 10, product_costing_attribute 1, product_definition_attribute 4, product_overview_attribute 4)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e9b6331e9-6b34a7b8 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 15.2s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 12.4s |  |
| ✅ | 02 · Create Product and submit it for review | 2.2s |  |
| ✅ | 03 · Approve Product | 2.9s |  |
| ✅ | 04 · Create Proposition with general and partner revenue targets | 2.7s |  |
| ✅ | 05 · Create Plan, submit and approve it | 11.5s |  |
| ✅ | 06 · Partner creates the Sale Orchestrator | 2.5s |  |

<a id="flow-03-sale-dashboard"></a>
## ✅ Flow 03 · Sale transaction, data access rules and Business Dashboard

- File: `tests/e2e/flow-03-sale-dashboard.spec.ts`
- Kết quả: đạt · 1m18s · 2026-12-30 06:42 UTC
- Run ID: `e2e0dceb232`
- Dọn dữ liệu: mongo: đã xóa 46 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, group 2, group_entity 2, product 1, product_process 2, product_audit 3, proposition 1, orchestrator 1, invoice 1, submission 1, notification 1, audit_events 13, user_group_entity 2, product_costing_attribute 1, product_definition_attribute 4, product_overview_attribute 4)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e0dceb232-6b34a7f2 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 15.9s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 10.6s |  |
| ✅ | 02 · Create Product and submit it for review | 2.2s |  |
| ✅ | 03 · Approve Product | 3.0s |  |
| ✅ | 04 · Create Proposition with general and partner revenue targets | 2.6s |  |
| ✅ | 05 · Create Plan, submit and approve it | 11.2s |  |
| ✅ | 06 · Partner creates the Sale Orchestrator | 2.4s |  |
| ✅ | 07 · Submit Transaction (200) | 1.7s |  |
| ✅ | 08 · Data Access Rules for the Business Dashboard | 5.7s |  |
| ✅ | 09 · Verify Dashboard as Enterprise (Proposition target) | 13.2s |  |
| ✅ | 10 · Verify Dashboard as Ecosystem Partner (partner target) | 5.2s |  |

<a id="flow-04-customer"></a>
## ✅ Flow 04 · Customer registration, purchase and complaint

- File: `tests/e2e/flow-04-customer.spec.ts`
- Kết quả: đạt · 1m29s · 2026-12-30 06:44 UTC
- Run ID: `e2e81a623c9`
- Dọn dữ liệu: mongo: đã xóa 54 bản ghi (tenant 2, enterprise 1, app_user 3, user_role 3, product 1, product_process 2, product_audit 3, proposition 1, orchestrator 1, invoice 1, submission 5, notification 6, complaint 1, audit_events 15, product_costing_attribute 1, product_definition_attribute 4, product_overview_attribute 4)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e81a623c9-6b34a843 1)<br>customer: đã xóa 1 bản ghi (keycloak customer customer-portal-6b1d2100 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 15.1s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 13.4s |  |
| ✅ | 02 · Create Product and submit it for review | 2.0s |  |
| ✅ | 03 · Approve Product | 2.8s |  |
| ✅ | 04 · Create Proposition with general and partner revenue targets | 2.6s |  |
| ✅ | 05 · Create Plan, submit and approve it | 11.1s |  |
| ✅ | 06 · Partner creates the Sale Orchestrator | 2.6s |  |
| ✅ | 07 · Partner submits a sale, which creates the Customer | 1.9s |  |
| ✅ | 08 · Customer verifies the email, sets a password and logs in | 17.8s |  |
| ✅ | 09 · Customer views the invoice | 2.6s |  |
| ✅ | 10 · Customer files a complaint about the invoice | 0.5s |  |
| ✅ | 11 · Partner Admin sees the notification on the Home page | 4.0s |  |
| ✅ | 12 · Partner Admin accepts, answers and resolves the complaint | 5.8s |  |
| ✅ | 13 · Customer sees the resolution and the update notification | 2.1s |  |
