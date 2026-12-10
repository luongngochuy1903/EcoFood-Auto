# EcoFood Automation Test

Ba smoke test kiểm tra frontend image (flow 01–03) và ba flow nghiệp vụ (flow 04–06). Mỗi flow là một file độc lập trong `tests/e2e/`, chứa đủ helper nó cần, không import file nào khác. Khi sửa một helper dùng chung (login, onboard, `pick`...), sửa ở cả các file có helper đó. Mỗi flow chạy lại từ đầu với tenant mới. Session của ECO Admin, Enterprise và Partner nằm ở ba browser context riêng. Report đính kèm `run-resources` chứa các ID đã tạo.

| Flow | Bước |
|---|---|
| 04 | Onboard Enterprise (ECO Admin) → Verify Email → Enterprise Admin Login → onboard Ecosystem Partner → Partner Admin Login |
| 05 | Flow 04 → Create Product → Approve Product → Create Proposition → Create Plan (submit + approve) → Partner tạo Sale Orchestrator |
| 06 | Flow 05 → Submit Transaction (200) → Data Access Rules → Verify Dashboard (Enterprise và Ecosystem Partner) |

Chi tiết theo source hiện tại:

- **Product:** wizard 5 bước (Type → Definition → Ingredients → Recipe → Submit). "Submit for review" tạo và gửi duyệt. Approve ở bước cuối của trang chi tiết (`POST /products/{id}/processes/{version}/approve`).
- **Proposition:** tạo từ nút "Create Proposition" của Product, không còn submit/approve.
  - Chỉ tiêu chung: doanh thu quý hiện tại = 1000.
  - Chỉ tiêu riêng của partner ("+ Indicators"): doanh thu quý hiện tại = 400.
- **Plan:** wizard 4 bước. Chi phí và giá bán nằm ở bước Costing (5 chi phí = 1, giá bán = 100). Sau khi lưu thì "Submit Plan for Review", rồi Enterprise "Approve Plan".
- **Sale Orchestrator:** Partner Admin tạo ở tab "Sale Orchestrator" của Proposition (Name + Plans → Save). Không còn bước validate/activate.
- **Transaction:** Partner Admin gọi `POST /api/v1/sales/transactions` với 1 đơn vị Plan. Kỳ vọng HTTP 200 và invoice `ACCEPTED`. Không còn dùng HashCore.
- **Data Access Rules:** Enterprise Admin tạo 2 rule Business Dashboard (Full Access):
  - rule trên tenant Enterprise, gán cho Enterprise Admin;
  - rule trên tenant Partner, gán cho Enterprise Admin và Partner Admin.
- **Dashboard** (`/manager`), kiểm tra cả qua API lẫn UI:
  - Enterprise chọn chính mình: Expected = chỉ tiêu chung (1000).
  - Enterprise chọn Partner: Expected = chỉ tiêu của Partner (400).
  - Partner Admin xem dashboard của mình: Expected = 400.

  Actual revenue = số tiền hóa đơn, sales volume = 1.

Mọi dropdown của form (Partner type, Country, Distribution partners, Country of Sale, Business Entity, Entity Type, Users) là `CoreSelect` / `CoreMultiSelect` của `@thinh-17/fe-core`, gồm nút trigger và listbox. Không dùng `selectOption` cho các dropdown này. Hãy dùng helper `pick` / `multiPick`.

## Chạy

1. Cài dependency: `npm ci`, sau đó `npx playwright install chromium`.
2. Điền `.env` theo `.env.example`. `E2E_ADMIN_EMAIL` và `E2E_ADMIN_PASSWORD` là tài khoản EcoFood Admin (ECO).
3. Chọn môi trường:
   - `E2E_ENV_MODE=existing`: dùng backend/frontend đang chạy. Dữ liệu tạo ra được giữ lại.
   - Mặc định là stack Compose riêng theo run ID (`E2E_COMPOSE_FILE`). Adapter kiểm tra Enterprise và Invoice trong Mongo bằng mongosh rồi dọn project.
   - Với staging quản lý riêng, đặt `E2E_LIFECYCLE_SCRIPT`. Script nhận action (`verify-environment`, `verify-enterprise`, `verify-invoice`, `cleanup`) và run ID qua argv, ID tài nguyên qua JSON trên stdin.
4. Backend cần bản có Business Dashboard tính Expected từ Proposition. Expected chọn theo loại tenant được chọn: Enterprise/Regional dùng chỉ tiêu chung, Brand/Ecosystem Partner dùng chỉ tiêu riêng.

```powershell
$env:E2E_BUSINESS = "1"
try {
    node --env-file=.env ./node_modules/@playwright/test/cli.js test flow-06-sale-dashboard.spec.ts --workers=1
} finally {
    Remove-Item Env:E2E_BUSINESS
}
npm run test:report
```

Đổi tên file spec để chạy flow 04 hoặc 05. Thêm `--headed` để xem trình duyệt. Trace và ảnh lỗi có thể chứa dữ liệu của phiên test, nên chỉ cấp quyền xem artifact cho nhóm test.
