# E2E test — kết quả các flow

> File sinh tự động bởi `node tests/e2e/cases.mjs` (`npm run test:e2e:cases`) từ `test-results/report.json`, gộp với kết quả trước đó trong `tests/e2e/results.json`. Mỗi flow giữ kết quả lần chạy gần nhất của nó. Đừng sửa tay: chạy lại flow rồi sinh lại file.

E2E chạy trên giao diện thật (project `chromium`, `tests/e2e/flow-*.spec.ts`) với FE + backend + Keycloak đang chạy. Các flow chỉ chạy khi `E2E_BUSINESS=1`; trên backend có sẵn (`E2E_ENV_MODE=existing`) mỗi flow tự xóa dữ liệu Mongo và realm Keycloak của chính nó sau khi chạy.

Tổng: **3** flow — ✅ 3 đạt · ❌ 0 không đạt · ⚠️ 0 flaky · ⏭ 0 bỏ qua · ⚪ 0 chưa chạy.

## Tổng quan

| | Flow | Kết quả | Bước đạt | Thời gian | Lần chạy |
|---|---|---|---|---|---|
| ✅ | [Flow 01 · Tenant onboarding, email verification and admin login](#flow-01-tenant-admin) | đạt | 2/2 | 36.2s | 2026-12-30 04:58 UTC |
| ✅ | [Flow 02 · Product, Proposition, Plan and Sale Orchestrator](#flow-02-partner-catalog) | đạt | 7/7 | 1m5s | 2026-12-30 04:59 UTC |
| ✅ | [Flow 03 · Sale transaction, data access rules and Business Dashboard](#flow-03-sale-dashboard) | đạt | 11/11 | 1m32s | 2026-12-30 05:00 UTC |

<a id="flow-01-tenant-admin"></a>
## ✅ Flow 01 · Tenant onboarding, email verification and admin login

- File: `tests/e2e/flow-01-tenant-admin.spec.ts`
- Kết quả: đạt · 36.2s · 2026-12-30 04:58 UTC
- Run ID: `e2eb4ec4cae`
- Dọn dữ liệu: mongo: đã xóa 9 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, audit_events 2)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2eb4ec4cae-6b348f8b 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 17.3s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 15.7s |  |

<a id="flow-02-partner-catalog"></a>
## ✅ Flow 02 · Product, Proposition, Plan and Sale Orchestrator

- File: `tests/e2e/flow-02-partner-catalog.spec.ts`
- Kết quả: đạt · 1m5s · 2026-12-30 04:59 UTC
- Run ID: `e2e6edfc8a5`
- Dọn dữ liệu: mongo: đã xóa 34 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, product 1, product_process 2, product_audit 3, proposition 1, orchestrator 1, audit_events 10, product_costing_attribute 1, product_definition_attribute 4, product_overview_attribute 4)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e6edfc8a5-6b348fb6 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 19.7s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 15.3s |  |
| ✅ | 02 · Create Product and submit it for review | 2.7s |  |
| ✅ | 03 · Approve Product | 3.5s |  |
| ✅ | 04 · Create Proposition with general and partner revenue targets | 3.1s |  |
| ✅ | 05 · Create Plan, submit and approve it | 13.2s |  |
| ✅ | 06 · Partner creates the Sale Orchestrator | 3.4s |  |

<a id="flow-03-sale-dashboard"></a>
## ✅ Flow 03 · Sale transaction, data access rules and Business Dashboard

- File: `tests/e2e/flow-03-sale-dashboard.spec.ts`
- Kết quả: đạt · 1m32s · 2026-12-30 05:00 UTC
- Run ID: `e2e9497437a`
- Dọn dữ liệu: mongo: đã xóa 46 bản ghi (tenant 2, enterprise 1, app_user 2, user_role 2, group 2, group_entity 2, product 1, product_process 2, product_audit 3, proposition 1, orchestrator 1, invoice 1, submission 1, notification 1, audit_events 13, user_group_entity 2, product_costing_attribute 1, product_definition_attribute 4, product_overview_attribute 4)<br>keycloak: đã xóa 1 bản ghi (keycloak realm e2e9497437a-6b348ffe 1)

| | Bước | Thời gian | Ghi chú |
|---|---|---|---|
| ✅ | 01 · Onboard Enterprise → Verify Email → Admin Login | 19.1s |  |
| ✅ | 01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login | 14.4s |  |
| ✅ | 02 · Create Product and submit it for review | 2.7s |  |
| ✅ | 03 · Approve Product | 3.5s |  |
| ✅ | 04 · Create Proposition with general and partner revenue targets | 3.2s |  |
| ✅ | 05 · Create Plan, submit and approve it | 12.9s |  |
| ✅ | 06 · Partner creates the Sale Orchestrator | 2.9s |  |
| ✅ | 07 · Submit Transaction (200) | 1.6s |  |
| ✅ | 08 · Data Access Rules for the Business Dashboard | 5.9s |  |
| ✅ | 09 · Verify Dashboard as Enterprise (Proposition target) | 14.1s |  |
| ✅ | 10 · Verify Dashboard as Ecosystem Partner (partner target) | 6.0s |  |
