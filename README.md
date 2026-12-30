# EcoFood Automation Test

Ba smoke test kiểm tra frontend image (flow 01–03) và bốn flow nghiệp vụ (flow 04–07). Mỗi flow là một file độc lập trong `tests/e2e/`, chứa hầu hết helper nó cần. Chỉ có `actionLink` (đọc link xác minh/đặt mật khẩu trong hộp thư tạm) nằm ở `tests/e2e/helpers/action-link.ts` và được import chung. Khi sửa các helper khác (login, onboard, `pick`...), sửa ở cả các file có helper đó. `actionLink` đi theo redirect của link tracking Brevo (`*.sendibt*.com`) mà không mở link thật, nên không cần tắt click tracking. Mỗi flow chạy lại từ đầu với tenant mới. Session của ECO Admin, Enterprise và Partner nằm ở ba browser context riêng. Report đính kèm `run-resources` chứa các ID đã tạo.

| Flow | Bước |
|---|---|
| 04 | Onboard Enterprise (ECO Admin) → Verify Email → Enterprise Admin Login → onboard Ecosystem Partner → Partner Admin Login |
| 05 | Flow 04 → Create Product → Approve Product → Create Proposition → Create Plan (submit + approve) → Partner tạo Sale Orchestrator |
| 06 | Flow 05 → Submit Transaction (200) → Data Access Rules → Verify Dashboard (Enterprise và Ecosystem Partner) |
| 07 | Flow 05 (Sale Orchestrator bật Create Customer) → Partner đọc QR customer portal (`GET /api/v1/external/customer`) → Partner bán với `invoiceHolder.email` (tạo Customer, Keycloak gửi email mời) → Customer kích hoạt và đăng nhập → thấy hóa đơn → khiếu nại → Partner xử lý → Customer thấy kết quả |

Chi tiết theo source hiện tại:

- **Product:** wizard 5 bước (Type → Definition → Ingredients → Recipe → Submit). "Submit for review" tạo và gửi duyệt. Approve ở bước cuối của trang chi tiết (`POST /products/{id}/processes/{version}/approve`).
- **Proposition:** tạo từ nút "Create Proposition" của Product, không còn submit/approve.
  - Chỉ tiêu chung: doanh thu quý hiện tại = 1000.
  - Chỉ tiêu riêng của partner ("+ Indicators"): doanh thu quý hiện tại = 400.
- **Plan:** wizard 4 bước. Chi phí và giá bán nằm ở bước Costing (5 chi phí = 1, giá bán = 100). Sau khi lưu thì "Submit Plan for Review", rồi Enterprise "Approve Plan".
- **Sale Orchestrator:** Partner Admin tạo ở tab "Sale Orchestrator" của Proposition (Name + Plans → Save). Không còn bước validate/activate.
- **Customer:** Customer không còn được tạo bằng API riêng. Giao dịch bán trên Sale Orchestrator bật `createCustomer` có `invoiceHolder.email` sẽ tự tạo Customer (trong tenant customer portal `CUSTOMER_ONBOARDING_TENANT_ID`), gắn hóa đơn và xếp email mời; backend tạo user Keycloak bất đồng bộ rồi Keycloak gửi email. `GET /api/v1/external/customer` chỉ trả `{loginUrl, qrPngBase64}` (không body, không tạo gì).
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
2. Tạo `.env` (repo không có `.env.example`). Biến bắt buộc: `E2E_ADMIN_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_API_URL`, `E2E_KEYCLOAK_URL`, `E2E_TEMPMAIL_URL`, `E2E_MAIL_DOMAIN`, `E2E_ENV_MODE`. `E2E_ADMIN_EMAIL` và `E2E_ADMIN_PASSWORD` là tài khoản EcoFood Admin (ECO). Các flow nghiệp vụ cần thêm `E2E_BUSINESS=1`.
3. Chọn môi trường:
   - `E2E_ENV_MODE=existing`: dùng backend/frontend đang chạy. Khi flow kết thúc (dù pass hay fail), test tự xóa dữ liệu do chính run đó tạo ra. Cần điền `E2E_MONGO_URI`, `E2E_MONGO_DATABASE` (giống `MONGODB_URI` / `MONGODB_DATABASE` của backend) và `E2E_KEYCLOAK_ADMIN_USERNAME`, `E2E_KEYCLOAK_ADMIN_PASSWORD` (admin realm `master`). Nếu thiếu, flow dừng ngay từ đầu. Đặt `E2E_KEEP_DATA=1` để giữ dữ liệu khi cần debug.
     - Mongo: bắt đầu từ các ID trong `run-resources`, xóa mọi document trỏ tới các ID đó (tenant, enterprise, user, role, Data Access Rule, product, proposition/plan, orchestrator, invoice, submission, notification, audit...). Lặp lại với ID của các document vừa xóa cho tới khi không còn gì khớp. Tenant chỉ bị xóa khi tên bắt đầu bằng run ID. User chỉ bị xóa khi mọi tenant của user đều thuộc run. Collection dùng chung (role, permission, sequence) không bị đụng tới.
     - Audit log: flow ghi lại `X-Request-Id` của mọi request nó gửi tới backend, rồi xóa các dòng `audit_events` có `requestId` trùng. Cách này xóa cả log nằm dưới tenant ECO (ví dụ lúc ECO admin onboard Enterprise) mà không đụng log khác của ECO.
     - Keycloak: xóa realm của run (realm của Enterprise, Partner dùng chung realm này), kéo theo user và client trong realm. Chỉ xóa realm có tên bắt đầu bằng run ID, không đụng realm `master` hay realm của ECO.
     - Mongo và Keycloak được dọn độc lập: bên này lỗi thì bên kia vẫn chạy, rồi test mới báo lỗi.
     - Report đính kèm `cleanup` ghi số document đã xóa ở từng collection.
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

## Contract test API (`tests/contract/`)

Một bộ contract test duy nhất cho backend (provider). Bộ này không test luồng nghiệp vụ hay dữ liệu thật như e2e, mà kiểm tra backend có giữ đúng giao ước đã công bố hay không: cấu trúc response, kiểu dữ liệu, trường bắt buộc, định dạng, status code, format lỗi và quy ước chung. Chỉ gọi HTTP tới `E2E_API_URL`, không mở trình duyệt, không dùng FE.

- **Contract** là tài liệu OpenAPI của backend, chụp lại ở `tests/contract/openapi.json` (`GET /v3/api-docs`). Test `CONV openapi-snapshot` báo khi backend đổi tài liệu (xóa operation/trường/enum, thêm trường bắt buộc = breaking).
- **Phạm vi**: chỉ các API backend mà FE (`EcoFood-FE`) gọi, cộng 2 API cho partner `POST /api/v1/sales/transactions` và `GET /api/v1/external/customer`. Danh sách nằm ở `tests/contract/lib/scope.ts`; test `CONV coverage` báo lỗi khi thiếu khai báo cho một API trong danh sách hoặc khai báo API ngoài danh sách. FE gọi `dashboard/activities`, `dashboard/layout`, `news` nhưng backend chưa có (FE dùng mock) nên không test. Các API catalog publication (`/api/v1/catalog-publications/**`) được loại khỏi phạm vi theo yêu cầu.
- **Mỗi endpoint khai báo một lần** bằng `contract({...})` trong `*.contract.spec.ts`. Bộ sinh (`lib/contract.ts`) tạo case:
  - happy: request hợp lệ → đúng status, JSON, có `X-Request-Id`, body khớp schema (đủ trường, không thừa, đúng kiểu/enum/ngày giờ);
  - unhappy, mỗi case sai đúng một chỗ: thiếu, null, sai kiểu, rỗng, quá dài, ngoài min/max, sai pattern/email/ngày giờ, mảng rỗng/quá nhiều, enum lạ, body rỗng, JSON hỏng, query sai, ID sai định dạng/không tồn tại, sai vai trò, cùng các quy tắc nghiệp vụ (`rule.*`). Không kiểm tra 401 và 415;
  - mọi lỗi phải đúng status, đúng format `{"message": "..."}`, và message phải nói rõ lỗi. Message thiếu, chung chung ("Invalid request content.", "An unexpected error occurred"), lộ lỗi kỹ thuật, hoặc không nêu tên trường bị sai thì case đó sai.
  Các ràng buộc lấy từ request schema trong OpenAPI (springdoc sinh từ `@NotBlank`, `@Size`, `@Min`, `@Email`...). Không cần viết tay từng case.
- **Trạng thái provider**: `contract.setup.ts` tạo qua API một Enterprise mới (ECO Admin onboard), Ecosystem Partner của nó, product đã duyệt, proposition, plan đã duyệt, sale orchestrator, một hóa đơn và Data Access Rule. Keycloak Admin API kích hoạt admin mới (chỉ trên realm của run). Sau đó tạo một khách hàng như đối tác phân phối làm: bán một hóa đơn có `invoiceHolder.email` bắt đầu bằng run ID qua Sale Orchestrator bật `createCustomer` (backend tạo Customer trong tenant customer portal `CUSTOMER_ONBOARDING_TENANT_ID`, xếp email mời và tạo user Keycloak bất đồng bộ), đợi user xuất hiện rồi dùng Keycloak Admin API bỏ bước xác minh email/đổi mật khẩu chỉ cho user này, đăng nhập customer portal, tạo một khiếu nại `TENANT` (đi về tenant Partner, không về ECO) và chờ thông báo của rule `COMPLAINT_CREATED`. Teardown xóa user khách hàng này (Mongo và Keycloak) theo email, không đụng khách khác trong realm customer portal. Case cần trạng thái riêng (submit, approve, update...) tự tạo trong `prepare` của nó. Request bị từ chối luôn dùng ID không tồn tại hoặc actor không có quyền, nên nếu backend nhận nhầm thì cũng không sửa dữ liệu thật.
- **Lỗi backend đã biết** nằm ở `lib/known-issues.json` (mã, mô tả, danh sách case). File này chỉ để gắn nhãn trong báo cáo: case trả sai vẫn là case sai (❌), suite đỏ cho tới khi backend sửa. Sửa xong thì xóa case khỏi danh sách.
- **Danh sách case và thông báo cần thêm**: `tests/contract/CASES.md`, sinh từ kết quả chạy (`npm run test:contract:cases`). Mỗi case có status kỳ vọng, câu trả lời hiện tại của backend, mã lỗi đã biết và câu thông báo gợi ý cho người dùng.

Dọn dữ liệu (`contract-teardown`, cần `E2E_ENV_MODE=existing`, `E2E_MONGO_URI`, `E2E_MONGO_DATABASE`, `E2E_KEYCLOAK_ADMIN_USERNAME`, `E2E_KEYCLOAK_ADMIN_PASSWORD`; bỏ qua khi `E2E_KEEP_DATA=1`). Teardown xóa:

- mọi document Mongo trỏ tới tenant/enterprise/user của run;
- tenant con đặt tên theo run ID;
- role/permission/group có tên hoặc mã bắt đầu bằng run ID;
- các dòng `audit_events` có `X-Request-Id` của run;
- realm Keycloak của run.

Logic giống flow 04–06: chỉ xóa tenant/realm đặt tên theo run ID.

Lưu ý:

- `POST /auth/logout` chỉ được gọi với token rác: logout thật vô hiệu hóa **mọi** token của user đó.
- Khi backend đổi API, chạy lại suite. Nếu tài liệu đổi có chủ đích, cập nhật snapshot bằng `GET {E2E_API_URL}/v3/api-docs` vào `tests/contract/openapi.json`, rồi sửa khai báo `contract({...})` tương ứng.

```powershell
node --env-file=.env ./node_modules/@playwright/test/cli.js test --project=contract
npm run test:contract:cases
```

Đổi tên file spec để chạy flow 04 hoặc 05. Thêm `--headed` để xem trình duyệt. Trace và ảnh lỗi có thể chứa dữ liệu của phiên test, nên chỉ cấp quyền xem artifact cho nhóm test.
