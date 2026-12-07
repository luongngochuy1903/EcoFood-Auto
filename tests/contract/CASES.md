# Contract test API backend — danh sách case

> File sinh tự động bởi `node tests/contract/cases.mjs` từ kết quả chạy gần nhất (2026-12-07 09:43 UTC). Đừng sửa tay: sửa khai báo trong `*.contract.spec.ts` rồi chạy lại.

Contract = tài liệu OpenAPI của backend (`tests/contract/openapi.json`). Mỗi endpoint được kiểm tra:

- **Happy**: request hợp lệ → đúng status, `Content-Type: application/json`, có `X-Request-Id`, body khớp schema (đủ trường đã khai báo, không thừa trường, đúng kiểu/enum/định dạng ngày giờ).
- **Unhappy** (mỗi case chỉ sai đúng 1 chỗ, còn lại hợp lệ): thiếu trường bắt buộc, null, sai kiểu, chuỗi rỗng, quá dài, nhỏ/lớn hơn giới hạn, sai pattern, sai email, sai ngày giờ, mảng rỗng/quá nhiều phần tử, enum lạ, body rỗng, JSON hỏng, sai Content-Type, query thiếu/sai kiểu/enum lạ, ID sai định dạng, ID không tồn tại, không token, token giả, sai vai trò, và các quy tắc nghiệp vụ (`rule.*`).
- Mọi lỗi phải đúng format `{"message": "<chuỗi khác rỗng>"}` (không thêm trường khác).

Tổng: **1519** case trên **146** endpoint — ✅ 1175 đúng contract · ⚠️ 320 lệch contract (lỗi backend đã biết, chạy dạng `test.fail`) · ⏭ 24 bỏ qua · ❌ 0 lỗi mới.

Cột **Thông báo cần thêm** là gợi ý câu hiển thị cho người dùng; nhóm FE/BE quyết định câu cuối cùng.

## Lỗi backend đã biết

| Mã | Lỗi | Chi tiết | Số case |
|---|---|---|---|
| SEC-01 | Endpoint ghi/đọc dữ liệu không cần đăng nhập | SecurityConfig permitAll cho /users/**, /permissions/**, /groups/** và một số route tenant: không token vẫn tạo user, permission, group, onboard tenant, đọc danh sách tenant/enterprise. | 12 |
| SEC-02 | Partner admin sửa được catalog dùng chung (role, permission, group) | Role/permission/group là dữ liệu toàn hệ thống nhưng TENANT_ADMIN của Ecosystem Partner tạo/sửa được. | 7 |
| SEC-03 | Partner onboard được tenant con dưới Enterprise (nghi vấn) | Ecosystem Partner gọi POST /tenants với master là Enterprise vẫn 201. Cần nhóm xác nhận quyền này. | 1 |
| AUTH-01 | switch-tenant không token → 404 "Decode argument cannot be null." | /api/v1/auth/** là permitAll nên controller đọc user id null thay vì trả 401. | 1 |
| AUTH-02 | switch-tenant sang tenant không thuộc về → 401 thay vì 403 | User đã đăng nhập hợp lệ nhưng không có quyền: nên là 403 để client không đăng xuất người dùng. | 1 |
| BE-01 | Body JSON hỏng / sai kiểu / giá trị enum lạ → 500 thay vì 400 | HttpMessageNotReadableException không được GlobalExceptionHandler map (rơi vào nhánh 500 "An unexpected error occurred"). Riêng Catalog có CatalogApiErrors nên trả 400. | 153 |
| BE-02 | ID trên path sai định dạng ObjectId → 404 "... not found" thay vì 400 | Backend tra cứu thẳng chuỗi không phải ObjectId và báo không tìm thấy; client không phân biệt được "ID sai" với "đã bị xóa". | 72 |
| BE-03 | Query/path param sai kiểu hoặc enum lạ → 500 thay vì 400 | MethodArgumentTypeMismatchException không được map (ví dụ ?type=ABC, ?page=abc ở endpoint dùng @RequestParam enum/int, version=abc). | 21 |
| BE-04 | Content-Type không hỗ trợ trên DELETE có body → 500 thay vì 415 | HttpMediaTypeNotSupportedException không được map ở endpoint DELETE plan. | 1 |
| BE-05 | API catalog ngoài luôn trả 403 "Catalog access changed; request denied" | Grant lưu id ở trường _id (Spring map field id → _id trong sub-document) nhưng CatalogExternalAccess truy vấn grants.<partnerId>.id nên điều kiện fence không bao giờ khớp. | 1 |
| BE-06 | API catalog ngoài (/api/external/**) không trả header X-Request-Id | Các API khác đều có X-Request-Id; lỗi 401 của catalog ngoài thì không, nên không trace được. | 4 |
| DATA-01 | Mỗi tenant chỉ tạo được 1 catalog publication (index Mongo cũ) | Collection api_publication còn unique index uq_catalog_endpoint (tenantId, apiCode, apiVersion) của code cũ; code hiện tại không ghi apiCode/apiVersion nên publication thứ hai luôn 409. Cần drop index này. | 10 |
| DOC-01 | OpenAPI ghi 200 cho endpoint thực tế trả 201/204 | Thiếu @ResponseStatus/@ApiResponse trong tài liệu: client sinh từ OpenAPI sẽ hiểu sai status. | 16 |
| DOC-02 | Proposition: số thập phân trả về dạng chuỗi, metrics thiếu trường đã khai báo | BigDecimal được serialize thành string ("1000") trong khi OpenAPI khai báo number; expectMetrics[].tenantId/currency khai báo nhưng không có trong response. | 13 |
| DOC-03 | Schema OpenAPI bị trùng tên → mô tả sai response | springdoc gộp các record cùng tên: Dashboard Selection bị thay bằng Catalog Selection (planId), Catalog capabilities dùng schema Capabilities của Complaint, partner-options entries dùng schema Item của giao dịch. Dashboard còn trả số dạng chuỗi. | 6 |
| DOC-04 | GET /notifications/options trả trường chưa khai báo | users, placeholders, approvedEmails có trong response nhưng không có trong OpenAPI (response khai báo kiểu object trống). | 1 |

## Quy ước chung

| Case | Kết quả |
|---|---|
| CONV unknown-route → 404 error contract | ✅ |
| CONV method-not-allowed → 405 error contract | ✅ |
| CONV request-id → every response carries an X-Request-Id | ✅ |
| CONV openapi-snapshot → live /v3/api-docs matches the snapshot | ✅ |
| CONV coverage → every documented operation has a contract declaration | ✅ |

## USR-CREATE — `POST /api/v1/users`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 201 {"userId":"6b167fd2e6a89b492cd3fa7d","username":"490d877a81704c5dbf165176ed574ef5@mailto.plus","email":"490d877a81704c5dbf165176ed574ef5@mailto.plus","userCategoryCode":"CUSTOMER","tenantAssignments":[{"tenantId":"6b167fc0e6a89b492cd3fa4d","relationshipTypeCode":"TENANT","externalLoginId":"ff6fbc6a- | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.username.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `username`. |
| ✅ | `body.username.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `username`. |
| ⚠️ | `body.username.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `username` không đúng kiểu dữ liệu. |
| ✅ | `body.username.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `username` không được để trống. |
| ✅ | `body.username.pattern` | pattern \S+ | 400 | 400 {"message":"Invalid request content."} |  | `username` không đúng định dạng (không chứa khoảng trắng/ký tự đặc biệt). |
| ✅ | `body.email.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `email`. |
| ✅ | `body.email.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `email`. |
| ⚠️ | `body.email.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `email` không đúng kiểu dữ liệu. |
| ✅ | `body.email.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `email` không được để trống. |
| ✅ | `body.email.email` | format email | 400 | 400 {"message":"Invalid request content."} |  | Email không hợp lệ. |
| ⚠️ | `body.firstName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `firstName` không đúng kiểu dữ liệu. |
| ⚠️ | `body.lastName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `lastName` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments`. |
| ✅ | `body.tenantAssignments.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments`. |
| ⚠️ | `body.tenantAssignments.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantAssignments` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `tenantAssignments`. |
| ✅ | `body.tenantAssignments[0].tenantId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].tenantId`. |
| ✅ | `body.tenantAssignments[0].tenantId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].tenantId`. |
| ⚠️ | `body.tenantAssignments[0].tenantId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantAssignments[0].tenantId` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments[0].tenantId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `tenantAssignments[0].tenantId` không được để trống. |

## USR-GET — `GET /api/v1/users/{userId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.userId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `userId` không hợp lệ. |
| ✅ | `path.userId.not-found` | resource exists | 404 | 404 {"message":"User not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## USR-ELIGIBLE-TENANTS — `GET /api/v1/users/eligible-tenants`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## USR-DIRECTORY — `GET /api/v1/users/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |

## USR-ASSIGN — `POST /api/v1/users/{userId}/tenant-assignments`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 404 {"message":"User not found: 000000000000000000000000"} | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.userId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `userId` không hợp lệ. |
| ✅ | `path.userId.not-found` | resource exists | 404 | 404 {"message":"User not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.tenantAssignments.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments`. |
| ✅ | `body.tenantAssignments.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments`. |
| ⚠️ | `body.tenantAssignments.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantAssignments` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `tenantAssignments`. |
| ✅ | `body.tenantAssignments[0].tenantId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].tenantId`. |
| ✅ | `body.tenantAssignments[0].tenantId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].tenantId`. |
| ⚠️ | `body.tenantAssignments[0].tenantId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantAssignments[0].tenantId` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments[0].tenantId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `tenantAssignments[0].tenantId` không được để trống. |
| ✅ | `body.tenantAssignments[0].roleIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].roleIds`. |
| ✅ | `body.tenantAssignments[0].roleIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantAssignments[0].roleIds`. |
| ⚠️ | `body.tenantAssignments[0].roleIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantAssignments[0].roleIds` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantAssignments[0].roleIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `tenantAssignments[0].roleIds`. |

## ROLE-LIST — `GET /api/v1/roles`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.actor.missing` | required | 400 | 400 {"message":"Required parameter 'actor' is not present."} |  | Thiếu tham số `actor`. |
| ✅ | `rule.unknown-actor` | actor is a known role actor | 400 | 400 {"message":"Unsupported role actor: NOT_AN_ACTOR"} |  | Loại vai trò không hợp lệ. |

## ROLE-DIRECTORY — `GET /api/v1/roles/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## ROLE-CREATE — `POST /api/v1/roles`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 201 {"id":"6b167fd3e6a89b492cd3faa9","name":"e2e1518f5e8-role-20-4f21","code":"E2E1518F5E8_ROLE_21_ECE2","roleType":"Functional","statusCode":null,"statusDescription":null} | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ⚠️ | `body.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `code` không đúng kiểu dữ liệu. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `code` không được để trống. |
| ✅ | `body.roleType.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleType`. |
| ✅ | `body.roleType.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleType`. |
| ⚠️ | `body.roleType.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roleType` không đúng kiểu dữ liệu. |
| ⚠️ | `body.roleType.enum` | enum [Functional, Administrative] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roleType` không hợp lệ (chọn trong danh sách). |

## ROLE-GET — `GET /api/v1/roles/{roleId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `roleId` không hợp lệ. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Role not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## ROLE-UPDATE — `PUT /api/v1/roles/{roleId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 200 {"id":"6b167fd4e6a89b492cd3fabf","name":"e2e1518f5e8-role-24-5e3e","code":"E2E1518F5E8_ROLE_25_1CF0","roleType":"Functional","statusCode":null,"statusDescription":null} | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `roleId` không hợp lệ. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Role not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ⚠️ | `body.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `code` không đúng kiểu dữ liệu. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `code` không được để trống. |
| ✅ | `body.roleType.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleType`. |
| ✅ | `body.roleType.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleType`. |
| ⚠️ | `body.roleType.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roleType` không đúng kiểu dữ liệu. |
| ⚠️ | `body.roleType.enum` | enum [Functional, Administrative] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roleType` không hợp lệ (chọn trong danh sách). |

## ROLE-PERMISSIONS — `GET /api/v1/roles/{roleId}/permissions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `roleId` không hợp lệ. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Role not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## ROLE-ADD-PERMISSIONS — `POST /api/v1/roles/{roleId}/permissions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 200 {"roleId":"6b167fd4e6a89b492cd3fad5","permissions":[{"id":"6b167fd4e6a89b492cd3fada","code":"E2E1518F5E8_PERM_35_C29E","name":"e2e1518f5e8-perm-34-0d77"}]} | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `roleId` không hợp lệ. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Role not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.permissionIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissionIds`. |
| ✅ | `body.permissionIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissionIds`. |
| ⚠️ | `body.permissionIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `permissionIds` không đúng kiểu dữ liệu. |
| ✅ | `body.permissionIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `permissionIds`. |
| ✅ | `rule.unknown-permission` | permissions exist | 404 | 404 {"message":"Permission not found: 000000000000000000000000"} |  | Quyền không tồn tại. |

## PERM-CREATE-FOR-ROLE — `POST /api/v1/permissions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 404 {"message":"Role not found: 000000000000000000000000"} | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 201 {"permissions":[{"id":"6b167fd5e6a89b492cd3faf8","name":"e2e1518f5e8-perm-32-c8d9","code":"E2E1518F5E8_PERM_33_EBCB","description":"contract","statusCode":null,"statusDescription":null}],"rolePermission":{"roleId":"6b167fd5e6a89b492cd3faf0","permissions":[{"id":"6b167fd5e6a89b492cd3faf8","code":"E2E | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.roleId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleId`. |
| ✅ | `body.roleId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roleId`. |
| ⚠️ | `body.roleId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roleId` không đúng kiểu dữ liệu. |
| ✅ | `body.roleId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `roleId` không được để trống. |
| ✅ | `body.permissions.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions`. |
| ✅ | `body.permissions.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions`. |
| ⚠️ | `body.permissions.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `permissions` không đúng kiểu dữ liệu. |
| ✅ | `body.permissions.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `permissions`. |
| ✅ | `body.permissions[0].name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions[0].name`. |
| ✅ | `body.permissions[0].name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions[0].name`. |
| ⚠️ | `body.permissions[0].name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `permissions[0].name` không đúng kiểu dữ liệu. |
| ✅ | `body.permissions[0].name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `permissions[0].name` không được để trống. |
| ✅ | `body.permissions[0].code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions[0].code`. |
| ✅ | `body.permissions[0].code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `permissions[0].code`. |
| ⚠️ | `body.permissions[0].code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `permissions[0].code` không đúng kiểu dữ liệu. |
| ✅ | `body.permissions[0].code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `permissions[0].code` không được để trống. |

## PERM-CREATE — `POST /api/v1/permissions/standalone`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 201 {"id":"6b167fd5e6a89b492cd3fb0e","name":"e2e1518f5e8-perm-26-021d","code":"E2E1518F5E8_PERM_27_7498","description":"contract","statusCode":null,"statusDescription":null} | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 201 {"id":"6b167fd5e6a89b492cd3fb12","name":"e2e1518f5e8-perm-44-b61f","code":"E2E1518F5E8_PERM_45_A3C4","description":"contract","statusCode":null,"statusDescription":null} | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ⚠️ | `body.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `code` không đúng kiểu dữ liệu. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `code` không được để trống. |
| ⚠️ | `body.description.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `description` không đúng kiểu dữ liệu. |

## PERM-GET — `GET /api/v1/permissions/{permissionId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 200 {"id":"6af73dc740276664b6f79f24","name":"Issue Receipt","code":"RECEIPT_ISSUE","description":null,"statusCode":null,"statusDescription":null} | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.permissionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `permissionId` không hợp lệ. |
| ✅ | `path.permissionId.not-found` | resource exists | 404 | 404 {"message":"Permission not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PERM-UPDATE — `PUT /api/v1/permissions/{permissionId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 404 {"message":"Permission not found: 000000000000000000000000"} | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 200 {"id":"6b167fd6e6a89b492cd3fb21","name":"e2e1518f5e8-perm-34-f79a","code":"E2E1518F5E8_PERM_35_AE3B","description":"contract","statusCode":null,"statusDescription":null} | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.permissionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `permissionId` không hợp lệ. |
| ✅ | `path.permissionId.not-found` | resource exists | 404 | 404 {"message":"Permission not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ⚠️ | `body.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `code` không đúng kiểu dữ liệu. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `code` không được để trống. |
| ⚠️ | `body.description.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `description` không đúng kiểu dữ liệu. |

## PERM-DIRECTORY — `GET /api/v1/permissions/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 200 [{"id":"6af73f3740276664b6f79f26","code":"RECEIPT_ISSUE","name":"Issue Receipt"},{"id":"6af73dc740276664b6f79f24","code":"RECEIPT_ISSUE","name":"Issue Receipt"},{"id":"6af740c740276664b6f79f28","code":"RECEIPT_ISSUE","name":"Issue Receipt"},{"id":"6b0096916b6ac3831431a223","code":"NOTIFICATION_RULE_ | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## GRP-CREATE — `POST /api/v1/groups`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 201 {"group":{"id":"6b167fd6e6a89b492cd3fb36","name":"e2e1518f5e8-grp-60-9a2a","code":"E2E1518F5E8_GRP_61_1D83","groupType":"ROLE_GROUP","groupDescription":null,"statusCode":null,"statusDescription":null},"groupRole":{"groupId":"6b167fd6e6a89b492cd3fb36","name":"e2e1518f5e8-grp-60-9a2a","code":"E2E1518F | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 201 {"group":{"id":"6b167fd6e6a89b492cd3fb38","name":"e2e1518f5e8-grp-48-9e74","code":"E2E1518F5E8_GRP_49_D4AB","groupType":"ROLE_GROUP","groupDescription":null,"statusCode":null,"statusDescription":null},"groupRole":{"groupId":"6b167fd6e6a89b492cd3fb38","name":"e2e1518f5e8-grp-48-9e74","code":"E2E1518F | SEC-02 | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.group.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group`. |
| ✅ | `body.group.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group`. |
| ⚠️ | `body.group.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `group` không đúng kiểu dữ liệu. |
| ✅ | `body.group.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group.name`. |
| ✅ | `body.group.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group.name`. |
| ⚠️ | `body.group.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `group.name` không đúng kiểu dữ liệu. |
| ✅ | `body.group.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `group.name` không được để trống. |
| ✅ | `body.group.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group.code`. |
| ✅ | `body.group.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `group.code`. |
| ⚠️ | `body.group.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `group.code` không đúng kiểu dữ liệu. |
| ✅ | `body.group.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `group.code` không được để trống. |
| ✅ | `body.roles.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles`. |
| ✅ | `body.roles.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles`. |
| ⚠️ | `body.roles.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roles` không đúng kiểu dữ liệu. |
| ✅ | `body.roles.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `roles`. |
| ✅ | `body.roles[0].name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].name`. |
| ✅ | `body.roles[0].name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].name`. |
| ⚠️ | `body.roles[0].name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roles[0].name` không đúng kiểu dữ liệu. |
| ✅ | `body.roles[0].name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `roles[0].name` không được để trống. |
| ✅ | `body.roles[0].code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].code`. |
| ✅ | `body.roles[0].code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].code`. |
| ⚠️ | `body.roles[0].code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roles[0].code` không đúng kiểu dữ liệu. |
| ✅ | `body.roles[0].code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `roles[0].code` không được để trống. |
| ✅ | `body.roles[0].roleType.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].roleType`. |
| ✅ | `body.roles[0].roleType.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `roles[0].roleType`. |
| ⚠️ | `body.roles[0].roleType.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roles[0].roleType` không đúng kiểu dữ liệu. |
| ⚠️ | `body.roles[0].roleType.enum` | enum [Functional, Administrative] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `roles[0].roleType` không hợp lệ (chọn trong danh sách). |

## GRP-DIRECTORY — `GET /api/v1/groups/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 200 [{"id":"6b0807828b917cbb781e8d6a","code":"DAR0003","name":"All Dashboard"},{"id":"6adc48a1ffa10f9f0c5957c0","code":"OWNER","name":"CUSTOMER"},{"id":"6adc4833ffa10f9f0c5957af","code":"ENTERPRISE","name":"ENTERPRISE"},{"id":"6adc4870ffa10f9f0c5957b5","code":"MASTER","name":"MASTER_TENANT"},{"id":"6adc | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## DAR-CREATE — `POST /api/v1/data-access-rules`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.businessEntityId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `businessEntityId`. |
| ✅ | `body.businessEntityId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `businessEntityId`. |
| ⚠️ | `body.businessEntityId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `businessEntityId` không đúng kiểu dữ liệu. |
| ✅ | `body.businessEntityId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `businessEntityId` không được để trống. |
| ✅ | `body.ruleName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `ruleName`. |
| ✅ | `body.ruleName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `ruleName`. |
| ⚠️ | `body.ruleName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `ruleName` không đúng kiểu dữ liệu. |
| ✅ | `body.ruleName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `ruleName` không được để trống. |
| ✅ | `body.description.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `description`. |
| ✅ | `body.description.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `description`. |
| ⚠️ | `body.description.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `description` không đúng kiểu dữ liệu. |
| ✅ | `body.description.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `description` không được để trống. |
| ⚠️ | `body.accessEntityTypes.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessEntityTypes` không đúng kiểu dữ liệu. |
| ✅ | `body.accessLevel.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessLevel`. |
| ✅ | `body.accessLevel.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessLevel`. |
| ⚠️ | `body.accessLevel.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessLevel` không đúng kiểu dữ liệu. |
| ⚠️ | `body.accessLevel.enum` | enum [FULL_ACCESS, LIMITED_ACCESS] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessLevel` không hợp lệ (chọn trong danh sách). |
| ⚠️ | `body.userIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `userIds` không đúng kiểu dữ liệu. |
| ✅ | `rule.entity-out-of-scope` | business entity inside the caller's scope | 403 | 403 {"message":"Tenant is outside caller scope"} |  | Đơn vị kinh doanh nằm ngoài phạm vi quản lý của bạn. |
| ✅ | `rule.user-not-in-tenant` | users belong to the tenant (or its parent) | 400 | 400 {"message":"Users must belong to the selected Tenant or its direct parent"} |  | Người dùng phải thuộc tenant đã chọn (hoặc tenant cha). |
| ✅ | `rule.limited-dashboard` | dashboards are Full Access only | 400 | 400 {"message":"Dashboard selections currently support Full Access only"} |  | Dashboard chỉ hỗ trợ quyền Full Access. |

## DAR-GET — `GET /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Data access rule not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## DAR-UPDATE — `PUT /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only the creator of this rule can edit it"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Data access rule not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.ruleName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `ruleName`. |
| ✅ | `body.ruleName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `ruleName`. |
| ⚠️ | `body.ruleName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `ruleName` không đúng kiểu dữ liệu. |
| ✅ | `body.ruleName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `ruleName` không được để trống. |
| ✅ | `body.description.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `description`. |
| ✅ | `body.description.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `description`. |
| ⚠️ | `body.description.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `description` không đúng kiểu dữ liệu. |
| ✅ | `body.description.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `description` không được để trống. |
| ⚠️ | `body.accessEntityTypes.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessEntityTypes` không đúng kiểu dữ liệu. |
| ✅ | `body.accessLevel.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessLevel`. |
| ✅ | `body.accessLevel.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessLevel`. |
| ⚠️ | `body.accessLevel.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessLevel` không đúng kiểu dữ liệu. |
| ⚠️ | `body.accessLevel.enum` | enum [FULL_ACCESS, LIMITED_ACCESS] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessLevel` không hợp lệ (chọn trong danh sách). |
| ⚠️ | `body.userIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `userIds` không đúng kiểu dữ liệu. |

## DAR-DELETE — `DELETE /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 204 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 204 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only the creator of this rule can delete it"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Data access rule not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## DAR-DIRECTORY — `GET /api/v1/data-access-rules/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |

## DAR-TENANTS — `GET /api/v1/data-access-rules/tenants`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## DAR-USERS — `GET /api/v1/data-access-rules/users`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.tenantId.missing` | required | 400 | 400 {"message":"Required parameter 'tenantId' is not present."} |  | Thiếu tham số `tenantId`. |
| ✅ | `rule.tenant-out-of-scope` | tenant inside the caller's scope (unknown tenants too) | 403 | 403 {"message":"Tenant is outside caller scope"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DAR-ENTITIES — `GET /api/v1/data-access-rules/entities`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.tenantId.missing` | required | 400 | 400 {"message":"Required parameter 'tenantId' is not present."} |  | Thiếu tham số `tenantId`. |
| ✅ | `query.type.missing` | required | 400 | 400 {"message":"Required parameter 'type' is not present."} |  | Thiếu tham số `type`. |
| ⚠️ | `query.type.enum` | enum [ALL_DASHBOARDS, BUSINESS_DASHBOARD, INVOICE_DASHBOARD, CUSTOMER_DASHBOARD, Dashboard_bills, Dashboard_Customer, Product] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `type` không hợp lệ. |
| ✅ | `rule.tenant-out-of-scope` | tenant inside the caller's scope (unknown tenants too) | 403 | 403 {"message":"Tenant is outside caller scope"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## AUTH-EXCHANGE — `POST /api/v1/auth/exchange`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.accessToken.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessToken`. |
| ✅ | `body.accessToken.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `accessToken`. |
| ⚠️ | `body.accessToken.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessToken` không đúng kiểu dữ liệu. |
| ✅ | `body.accessToken.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `accessToken` không được để trống. |
| ✅ | `rule.not-a-keycloak-token` | token issued by Keycloak | 401 | 401 {"message":"Unauthorized"} |  | Đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## AUTH-REFRESH — `POST /api/v1/auth/refresh-token`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.refreshToken.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `refreshToken`. |
| ✅ | `body.refreshToken.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `refreshToken`. |
| ⚠️ | `body.refreshToken.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `refreshToken` không đúng kiểu dữ liệu. |
| ✅ | `body.refreshToken.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `refreshToken` không được để trống. |
| ✅ | `rule.invalid-token` | refresh token issued by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `rule.access-token-as-refresh` | token type is refresh | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |

## AUTH-SWITCH — `POST /api/v1/auth/switch-tenant`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 404 {"message":"Decode argument cannot be null."} | AUTH-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.tenantId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantId`. |
| ✅ | `body.tenantId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantId`. |
| ⚠️ | `body.tenantId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantId` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `tenantId` không được để trống. |
| ⚠️ | `rule.not-a-member` | user belongs to the tenant | 403 | 401 {"message":"Unauthorized"} | AUTH-02 | Bạn không thuộc tenant này. |

## AUTH-LOGOUT — `POST /api/v1/auth/logout`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ⚠️ | `body.accessToken.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `accessToken` không đúng kiểu dữ liệu. |
| ⚠️ | `body.refreshToken.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `refreshToken` không đúng kiểu dữ liệu. |

## AUTH-CUSTOMER-BOOTSTRAP — `POST /api/v1/auth/customers/bootstrap`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a Keycloak token of a customer account (customer realm) |  | — |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.accessToken.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `accessToken` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantId.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `tenantId` không đúng kiểu dữ liệu. |
| ✅ | `body.register.type` | type boolean | 400 | 400 {"message":"Invalid Customer request"} |  | `register` không đúng kiểu dữ liệu. |
| ✅ | `rule.accessToken-required` | accessToken required (not marked required in OpenAPI) | 400 | 400 {"message":"Invalid Customer request"} |  | Đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## AUTH-CUSTOMER-TENANT — `GET /api/v1/auth/customers/default-tenant`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## AUTH-CUSTOMER-CONFIG — `GET /api/v1/auth/customers/config`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.tenantId.missing` | required | 400 | 400 {"message":"Required parameter 'tenantId' is not present."} |  | Thiếu tham số `tenantId`. |
| ✅ | `rule.unknown-tenant` | tenant exists | 404 | 404 {"message":"Tenant not found"} |  | Tenant không tồn tại. |

## AUTH-RECEIPT-VIEW — `POST /api/v1/auth/customer-receipts/view`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 + schema | bỏ qua: backend not configured: {"message":"Configure CUSTOMER_RECEIPT_SECRET with at least 32 random bytes encoded as Base64"} |  | — |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.token.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `token` không đúng kiểu dữ liệu. |
| ✅ | `rule.unknown-token` | receipt token issued and not revoked | 404 | 404 {"message":"Invoice unavailable"} |  | Liên kết hóa đơn không hợp lệ hoặc đã hết hạn. |

## NTF-LIST — `GET /api/v1/notifications`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Tham số `size` không đúng định dạng. |

## NTF-GET — `GET /api/v1/notifications/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: a fresh tenant has no notification (only customer complaints create them) |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## NTF-RETRY — `POST /api/v1/notifications/{id}/retry`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: a fresh tenant has no notification (only customer complaints create them) |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.acknowledgeDuplicateRisk.type` | type boolean | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `acknowledgeDuplicateRisk` không đúng kiểu dữ liệu. |

## NTF-READ — `POST /api/v1/notifications/{id}/read`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 204 | bỏ qua: a fresh tenant has no notification (only customer complaints create them) |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Notification not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Notification not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## NTF-UNREAD-COUNT — `GET /api/v1/notifications/unread-count`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## NTF-OPTIONS — `GET /api/v1/notifications/options`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>extra   $.users: undocumented field (array)<br>extra   $.placeholders: undocumented field (array)<br>extra   $.approvedEmails: undocumented field (array) | DOC-04 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## NTF-CAPABILITIES — `GET /api/v1/notifications/capabilities`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## NTF-RULES — `GET /api/v1/notifications/rules`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## NTF-RULE-CREATE — `POST /api/v1/notifications/rules`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.eventType.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `eventType` không đúng kiểu dữ liệu. |
| ✅ | `body.enabled.type` | type boolean | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `enabled` không đúng kiểu dữ liệu. |
| ✅ | `body.recipients.type` | type object | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `recipients` không đúng kiểu dữ liệu. |
| ✅ | `body.subject.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `subject` không đúng kiểu dữ liệu. |
| ✅ | `body.content.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `content` không đúng kiểu dữ liệu. |
| ✅ | `rule.unknown-event` | eventType is one of /notifications/options events | 400 | 400 {"message":"Tên hoặc sự kiện không hợp lệ"} |  | Loại sự kiện không hợp lệ. |

## NTF-RULE-GET — `GET /api/v1/notifications/rules/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## NTF-RULE-UPDATE — `PUT /api/v1/notifications/rules/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.eventType.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `eventType` không đúng kiểu dữ liệu. |
| ✅ | `body.enabled.type` | type boolean | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `enabled` không đúng kiểu dữ liệu. |
| ✅ | `body.recipients.type` | type object | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `recipients` không đúng kiểu dữ liệu. |
| ✅ | `body.subject.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `subject` không đúng kiểu dữ liệu. |
| ✅ | `body.content.type` | type string | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `content` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `rule.other-tenant` | rule of another tenant is not visible | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu trong tenant hiện tại. |

## NTF-RULE-ENABLED — `PUT /api/v1/notifications/rules/{id}/enabled`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.enabled.type` | type boolean | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `enabled` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Payload hoặc tham số Notification không hợp lệ"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `rule.other-tenant` | rule of another tenant is not visible | 404 | 404 {"message":"Không tìm thấy dữ liệu trong Tenant hiện tại"} |  | Không tìm thấy dữ liệu trong tenant hiện tại. |

## CMP-LIST — `GET /api/v1/complaints`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.type.enum` | enum [TENANT, ECOSYSTEM] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Giá trị `type` không hợp lệ. |
| ✅ | `query.status.enum` | enum [SUBMITTED, IN_PROGRESS, WAITING_REPORTER, RESOLVED, CLOSED] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Giá trị `status` không hợp lệ. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Tham số `size` không đúng định dạng. |

## CMP-GET — `GET /api/v1/complaints/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: complaints are created by customer accounts only |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Complaint unavailable"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Complaint unavailable"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## CMP-EVENTS — `GET /api/v1/complaints/{id}/events`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: complaints are created by customer accounts only |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Complaint unavailable"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Complaint unavailable"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## CMP-ACTION — `POST /api/v1/complaints/{id}/{action}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: complaints are created by customer accounts only |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Complaint unavailable"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Complaint unavailable"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.note.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `note`. |
| ✅ | `body.note.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `note`. |
| ✅ | `body.note.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `note` không đúng kiểu dữ liệu. |
| ✅ | `body.note.too-long` | maxLength 4000 | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `note` tối đa 4000 ký tự. |
| ✅ | `body.status.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `status` không đúng kiểu dữ liệu. |
| ✅ | `body.status.enum` | enum [SUBMITTED, IN_PROGRESS, WAITING_REPORTER, RESOLVED, CLOSED] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `status` không hợp lệ (chọn trong danh sách). |

## CMP-CAPABILITIES — `GET /api/v1/complaints/capabilities`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## CMP-ASSIGNEES — `GET /api/v1/complaints/assignees`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Complaint Admin role, permission and data scope required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Complaint Admin role, permission and data scope required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.type.missing` | required | 400 | 400 {"message":"Required parameter 'type' is not present."} |  | Thiếu tham số `type`. |
| ✅ | `query.type.enum` | enum [TENANT, ECOSYSTEM] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Giá trị `type` không hợp lệ. |

## AUD-LIST — `GET /api/v1/audit-events`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.action.enum` | enum [CREATE, UPDATE, DELETE] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `action` không hợp lệ. |
| ⚠️ | `query.outcome.enum` | enum [SUCCESS, FAILURE] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `outcome` không hợp lệ. |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |
| ✅ | `rule.size-too-large` | size ≤ 100 | 400 | 400 {"message":"Invalid filters."} |  | Số dòng mỗi trang tối đa 100. |

## AUD-GET — `GET /api/v1/audit-events/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"404 NOT_FOUND"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"404 NOT_FOUND"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## AUD-ACTORS — `GET /api/v1/audit-events/actors`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## CUS-ME — `GET /api/v1/customers/me`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CUS-ME-UPDATE — `PUT /api/v1/customers/me`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.firstName.missing` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `firstName`. |
| ✅ | `body.firstName.null` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `firstName`. |
| ✅ | `body.firstName.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `firstName` không đúng kiểu dữ liệu. |
| ✅ | `body.firstName.too-long` | maxLength 100 | 400 | 400 {"message":"Invalid Customer request"} |  | `firstName` tối đa 100 ký tự. |
| ✅ | `body.lastName.missing` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `lastName`. |
| ✅ | `body.lastName.null` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `lastName`. |
| ✅ | `body.lastName.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `lastName` không đúng kiểu dữ liệu. |
| ✅ | `body.lastName.too-long` | maxLength 100 | 400 | 400 {"message":"Invalid Customer request"} |  | `lastName` tối đa 100 ký tự. |
| ✅ | `body.revision.missing` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.null` | required | 400 | 400 {"message":"Invalid Customer request"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Customer request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid Customer request"} |  | `revision` phải ≥ 0. |

## CUS-INVOICES — `GET /api/v1/customers/me/invoices`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Customer request"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Customer request"} |  | Tham số `size` không đúng định dạng. |

## CUS-INVOICE — `GET /api/v1/customers/me/invoices/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CUS-CLAIM — `POST /api/v1/customers/me/invoices/claim`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.token.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `token` không đúng kiểu dữ liệu. |

## CUS-COMPLAINTS — `GET /api/v1/customers/me/complaints`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.status.enum` | enum [SUBMITTED, IN_PROGRESS, WAITING_REPORTER, RESOLVED, CLOSED] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Giá trị `status` không hợp lệ. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Tham số `size` không đúng định dạng. |

## CUS-COMPLAINT-CREATE — `POST /api/v1/customers/me/complaints`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 201 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.complaintType.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `complaintType`. |
| ✅ | `body.complaintType.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `complaintType`. |
| ✅ | `body.complaintType.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `complaintType` không đúng kiểu dữ liệu. |
| ✅ | `body.complaintType.enum` | enum [TENANT, ECOSYSTEM] | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `complaintType` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.invoiceId.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `invoiceId` không đúng kiểu dữ liệu. |
| ✅ | `body.subject.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `subject`. |
| ✅ | `body.subject.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `subject`. |
| ✅ | `body.subject.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `subject` không đúng kiểu dữ liệu. |
| ✅ | `body.subject.too-long` | maxLength 200 | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `subject` tối đa 200 ký tự. |
| ✅ | `body.description.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `description`. |
| ✅ | `body.description.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `description`. |
| ✅ | `body.description.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `description` không đúng kiểu dữ liệu. |
| ✅ | `body.description.too-long` | maxLength 10000 | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `description` tối đa 10000 ký tự. |
| ✅ | `body.requestId.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `requestId`. |
| ✅ | `body.requestId.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `requestId`. |
| ✅ | `body.requestId.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `requestId` không đúng kiểu dữ liệu. |
| ✅ | `body.requestId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `requestId` không được để trống. |

## CUS-COMPLAINT — `GET /api/v1/customers/me/complaints/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CUS-COMPLAINT-EVENTS — `GET /api/v1/customers/me/complaints/{id}/events`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CUS-COMPLAINT-REPLY — `POST /api/v1/customers/me/complaints/{id}/replies`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `revision`. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.note.missing` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `note`. |
| ✅ | `body.note.null` | required | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | Vui lòng nhập `note`. |
| ✅ | `body.note.type` | type string | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `note` không đúng kiểu dữ liệu. |
| ✅ | `body.note.too-long` | maxLength 4000 | 400 | 400 {"message":"Invalid Complaint payload or parameters"} |  | `note` tối đa 4000 ký tự. |

## CUS-COMPLAINT-EVENT-READ — `POST /api/v1/customers/me/complaints/{id}/events/{eventId}/read`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 204 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CUS-COMPLAINT-UPDATES — `GET /api/v1/customers/me/complaint-updates/read`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a customer account (customer realm); staff tokens must get 403 |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"Customer account and verified Tenant membership required"} |  | Bạn không có quyền thực hiện thao tác này. |

## CAT-LIST — `GET /api/v1/catalog-publications`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Catalog Employee permission or data scope denied"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.type.enum` | enum [PRODUCT, PRICE] | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Giá trị `type` không hợp lệ. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `size` không đúng định dạng. |

## CAT-CAPABILITIES — `GET /api/v1/catalog-publications/capabilities`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.types: documented field absent<br>missing $.assign: documented field absent<br>extra   $.read: undocumented field (boolean)<br>extra   $.publish: undocumented field (boolean)<br>extra   $.grant: undocumented field (boolean) | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Catalog Employee permission or data scope denied"} |  | Bạn không có quyền thực hiện thao tác này. |

## CAT-OPTIONS — `GET /api/v1/catalog-publications/options`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Catalog Employee permission or data scope denied"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.type.enum` | enum [PRODUCT, PRICE] | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Giá trị `type` không hợp lệ. |

## CAT-PLANS — `GET /api/v1/catalog-publications/plans`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Catalog Employee permission or data scope denied"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `query.type.enum` | enum [PRODUCT, PRICE] | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Giá trị `type` không hợp lệ. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `size` không đúng định dạng. |

## CAT-CREATE — `POST /api/v1/catalog-publications`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 201 + schema |  | DATA-01 | — |
| ⚠️ | `happy.extra-field` | undocumented request field is ignored | 201 |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Catalog Employee permission or data scope denied"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.apiKey.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `apiKey`. |
| ✅ | `body.apiKey.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `apiKey`. |
| ✅ | `body.apiKey.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `apiKey` không đúng kiểu dữ liệu. |
| ✅ | `body.apiKey.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `apiKey` không được để trống. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.too-long` | maxLength 150 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `name` tối đa 150 ký tự. |
| ✅ | `body.catalogType.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `catalogType`. |
| ✅ | `body.catalogType.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `catalogType`. |
| ✅ | `body.catalogType.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `catalogType` không đúng kiểu dữ liệu. |
| ✅ | `body.catalogType.enum` | enum [PRODUCT, PRICE] | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `catalogType` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.version.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` không đúng kiểu dữ liệu. |
| ✅ | `body.version.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` phải ≥ 1. |
| ✅ | `body.version.above-max` | maximum 10000 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` phải ≤ 10000. |
| ✅ | `body.selections.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections`. |
| ✅ | `body.selections.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections`. |
| ✅ | `body.selections.type` | type array | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections` không đúng kiểu dữ liệu. |
| ✅ | `body.selections.too-many` | maxItems 100 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections` tối đa 100 mục. |
| ✅ | `body.selections[0].propositionId.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].propositionId`. |
| ✅ | `body.selections[0].propositionId.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].propositionId`. |
| ✅ | `body.selections[0].propositionId.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].propositionId` không đúng kiểu dữ liệu. |
| ✅ | `body.selections[0].propositionId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].propositionId` không được để trống. |
| ✅ | `body.selections[0].planId.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].planId`. |
| ✅ | `body.selections[0].planId.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].planId`. |
| ✅ | `body.selections[0].planId.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].planId` không đúng kiểu dữ liệu. |
| ✅ | `body.selections[0].planId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].planId` không được để trống. |
| ✅ | `body.partnerIds.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerIds`. |
| ✅ | `body.partnerIds.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerIds`. |
| ✅ | `body.partnerIds.type` | type array | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerIds` không đúng kiểu dữ liệu. |
| ✅ | `body.partnerIds.too-many` | maxItems 50 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerIds` tối đa 50 mục. |
| ✅ | `body.policy.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy`. |
| ✅ | `body.policy.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy`. |
| ✅ | `body.policy.type` | type object | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.startsAt.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.startsAt`. |
| ✅ | `body.policy.startsAt.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.startsAt`. |
| ✅ | `body.policy.startsAt.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.startsAt` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.startsAt.date-time` | format date-time | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.startsAt` không phải ngày giờ hợp lệ. |
| ✅ | `body.policy.expiresAt.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.expiresAt`. |
| ✅ | `body.policy.expiresAt.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.expiresAt`. |
| ✅ | `body.policy.expiresAt.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.expiresAt` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.expiresAt.date-time` | format date-time | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.expiresAt` không phải ngày giờ hợp lệ. |
| ✅ | `rule.api-key-format` | apiKey matches [a-z][a-z0-9-]{2,59} | 400 | 400 {"message":"Invalid publication identity or scope"} |  | API key chỉ gồm chữ thường, số, dấu gạch ngang (3–60 ký tự, bắt đầu bằng chữ). |
| ✅ | `rule.max-page-size-required` | policy.maxPageSize 1..100 (0 when omitted; not marked required in OpenAPI) | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập số dòng tối đa mỗi trang (1–100). |

## CAT-GET — `GET /api/v1/catalog-publications/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## CAT-UPDATE — `PUT /api/v1/catalog-publications/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.apiKey.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `apiKey`. |
| ✅ | `body.apiKey.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `apiKey`. |
| ✅ | `body.apiKey.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `apiKey` không đúng kiểu dữ liệu. |
| ✅ | `body.apiKey.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `apiKey` không được để trống. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.too-long` | maxLength 150 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `name` tối đa 150 ký tự. |
| ✅ | `body.catalogType.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `catalogType`. |
| ✅ | `body.catalogType.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `catalogType`. |
| ✅ | `body.catalogType.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `catalogType` không đúng kiểu dữ liệu. |
| ✅ | `body.catalogType.enum` | enum [PRODUCT, PRICE] | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `catalogType` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.version.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` không đúng kiểu dữ liệu. |
| ✅ | `body.version.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` phải ≥ 1. |
| ✅ | `body.version.above-max` | maximum 10000 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `version` phải ≤ 10000. |
| ✅ | `body.selections.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections`. |
| ✅ | `body.selections.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections`. |
| ✅ | `body.selections.type` | type array | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections` không đúng kiểu dữ liệu. |
| ✅ | `body.selections.too-many` | maxItems 100 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections` tối đa 100 mục. |
| ✅ | `body.selections[0].propositionId.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].propositionId`. |
| ✅ | `body.selections[0].propositionId.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].propositionId`. |
| ✅ | `body.selections[0].propositionId.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].propositionId` không đúng kiểu dữ liệu. |
| ✅ | `body.selections[0].propositionId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].propositionId` không được để trống. |
| ✅ | `body.selections[0].planId.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].planId`. |
| ✅ | `body.selections[0].planId.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `selections[0].planId`. |
| ✅ | `body.selections[0].planId.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].planId` không đúng kiểu dữ liệu. |
| ✅ | `body.selections[0].planId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `selections[0].planId` không được để trống. |
| ✅ | `body.partnerIds.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerIds`. |
| ✅ | `body.partnerIds.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerIds`. |
| ✅ | `body.partnerIds.type` | type array | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerIds` không đúng kiểu dữ liệu. |
| ✅ | `body.partnerIds.too-many` | maxItems 50 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerIds` tối đa 50 mục. |
| ✅ | `body.policy.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy`. |
| ✅ | `body.policy.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy`. |
| ✅ | `body.policy.type` | type object | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.startsAt.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.startsAt`. |
| ✅ | `body.policy.startsAt.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.startsAt`. |
| ✅ | `body.policy.startsAt.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.startsAt` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.startsAt.date-time` | format date-time | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.startsAt` không phải ngày giờ hợp lệ. |
| ✅ | `body.policy.expiresAt.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.expiresAt`. |
| ✅ | `body.policy.expiresAt.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `policy.expiresAt`. |
| ✅ | `body.policy.expiresAt.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.expiresAt` không đúng kiểu dữ liệu. |
| ✅ | `body.policy.expiresAt.date-time` | format date-time | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `policy.expiresAt` không phải ngày giờ hợp lệ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |

## CAT-VALIDATE — `POST /api/v1/catalog-publications/{id}/validate`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` phải ≥ 1. |
| ⚠️ | `rule.stale-revision` | revision = current revision | 409 |  | DATA-01 | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại. |

## CAT-PUBLISH — `POST /api/v1/catalog-publications/{id}/publish`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` phải ≥ 1. |
| ⚠️ | `rule.not-validated` | only a VALIDATED catalog can be published | 409 |  | DATA-01 | Cần kiểm tra (validate) catalog trước khi publish. |

## CAT-RETIRE — `POST /api/v1/catalog-publications/{id}/retire`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` phải ≥ 1. |

## CAT-GRANT — `POST /api/v1/catalog-publications/{id}/partners`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` phải ≥ 1. |
| ✅ | `body.partnerId.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerId`. |
| ✅ | `body.partnerId.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `partnerId`. |
| ✅ | `body.partnerId.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerId` không đúng kiểu dữ liệu. |
| ✅ | `body.partnerId.empty` | minLength 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `partnerId` không được để trống. |
| ✅ | `body.expiresAt.missing` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `expiresAt`. |
| ✅ | `body.expiresAt.null` | required | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Vui lòng nhập `expiresAt`. |
| ✅ | `body.expiresAt.type` | type string | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `expiresAt` không đúng kiểu dữ liệu. |
| ✅ | `body.expiresAt.date-time` | format date-time | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `expiresAt` không phải ngày giờ hợp lệ. |

## CAT-REVOKE — `POST /api/v1/catalog-publications/{id}/partners/{partnerId}/revoke`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | DATA-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` không đúng kiểu dữ liệu. |
| ✅ | `body.revision.below-min` | minimum 1 | 400 | 400 {"message":"Invalid Catalog publication request"} |  | `revision` phải ≥ 1. |

## CAT-VERSIONS — `GET /api/v1/catalog-publications/{id}/versions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `size` không đúng định dạng. |

## CAT-PARTNER-OPTIONS — `GET /api/v1/catalog-publications/{id}/partner-options`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $[0].entries[0].quantity: documented field absent<br>missing $[0].entries[0].actualPrice: documented field absent<br>missing $[0].entries[0].additionalInfo: documented field absent<br>extra   $[0].entries[0].propositionId: undocumented field (string)<br>extra   $[0].entries[0].planVersion: undocumented field (number)<br>extra   $[0].entries[0].productId: undocumented field (string)<br>… | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## CAT-AUDIT — `GET /api/v1/catalog-publications/{id}/audit`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Catalog source unavailable in Tenant scope"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Catalog source unavailable in Tenant scope"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## EXT-CATALOG — `GET /api/external/v1/catalog/{id}/versions/{version}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema |  | BE-05 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Valid external Catalog credential required"} | BE-06 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Valid external Catalog credential required"} | BE-06 | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Catalog publication request"} |  | Tham số `size` không đúng định dạng. |

## EXT-SESSION — `GET /api/external/v1/catalog/session`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Valid external Catalog credential required"} | BE-06 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Valid external Catalog credential required"} | BE-06 | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## FILE-UPLOAD — `POST /api/v1/files`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 201 | bỏ qua: stores the file in object storage, which the teardown cannot delete |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `rule.no-file` | file part required | 400 | 400 {"message":"Required part 'file' is not present."} |  | Vui lòng chọn tệp để tải lên. |

## CORE-TEST — `GET /api/test/core`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## PRD-LIST — `GET /api/v1/products`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.type.enum` | enum [STANDALONE, PLAN] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `type` không hợp lệ. |
| ⚠️ | `query.status.enum` | enum [DRAFT, PENDING_REVIEW, APPROVED, REJECTED] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `status` không hợp lệ. |

## PRD-CREATE — `POST /api/v1/products`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.type.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `type`. |
| ✅ | `body.type.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `type`. |
| ⚠️ | `body.type.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `type` không đúng kiểu dữ liệu. |
| ⚠️ | `body.type.enum` | enum [STANDALONE, PLAN] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `type` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.category.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `category`. |
| ✅ | `body.category.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `category`. |
| ⚠️ | `body.category.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `category` không đúng kiểu dữ liệu. |
| ✅ | `body.category.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `category` không được để trống. |

## PRD-GET — `GET /api/v1/products/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PRD-UPDATE — `PUT /api/v1/products/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `code`. |
| ⚠️ | `body.code.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `code` không đúng kiểu dữ liệu. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `code` không được để trống. |
| ✅ | `body.category.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `category`. |
| ✅ | `body.category.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `category`. |
| ⚠️ | `body.category.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `category` không đúng kiểu dữ liệu. |
| ✅ | `body.category.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `category` không được để trống. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"Version was modified; reload before saving"} |  | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại. |

## PRD-VERSIONS — `GET /api/v1/products/{id}/versions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PRD-NEW-VERSION — `POST /api/v1/products/{id}/versions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `rule.not-approved` | only an APPROVED product gets a new version | 409 | 409 {"message":"Create a new version only from APPROVED version"} |  | Chỉ tạo phiên bản mới từ sản phẩm đã được duyệt. |

## PRD-SUBMIT — `POST /api/v1/products/{id}/submit`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `rule.submit-twice` | only a DRAFT can be submitted | 409 | 409 {"message":"Only DRAFT product can be submitted"} |  | Mục này đã được gửi duyệt rồi. |

## PRD-PROCESSES — `GET /api/v1/products/{id}/processes`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PRD-PROCESS — `GET /api/v1/products/{id}/processes/{version}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `rule.unknown-version` | version exists | 404 | 404 {"message":"Product process not found"} |  | Phiên bản không tồn tại. |
| ⚠️ | `rule.version-not-a-number` | version is an integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Phiên bản không hợp lệ. |

## PRD-PENDING-PLANS — `GET /api/v1/products/{id}/processes/{version}/pending-plan-approvals`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PRD-APPROVE — `POST /api/v1/products/{id}/processes/{version}/approve`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ⚠️ | `body.approvePlanIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `approvePlanIds` không đúng kiểu dữ liệu. |
| ✅ | `rule.not-submitted` | only PENDING_REVIEW can be approved | 409 | 409 {"message":"Only PENDING_REVIEW product can be approved"} |  | Chỉ duyệt được mục đang chờ duyệt. |
| ✅ | `rule.unknown-version` | version exists | 404 | 404 {"message":"Product version not found"} |  | Phiên bản không tồn tại. |

## PRD-REJECT — `POST /api/v1/products/{id}/processes/{version}/reject`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Enterprise role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Product not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Product not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.reason.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `reason`. |
| ✅ | `body.reason.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `reason`. |
| ⚠️ | `body.reason.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `reason` không đúng kiểu dữ liệu. |
| ✅ | `body.reason.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `reason` không được để trống. |

## PRO-LIST — `GET /api/v1/propositions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.content[0].definition.expectRevenue: expected number, got string "1000"<br>type    $.content[0].definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.content[0].definition.expectMetrics[0].tenantId: documented field absent<br>missing $.content[0].definition.expectMetrics[0].currency: documented field absent<br>type    $.content[0].definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.content[0].definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## PRO-CREATE — `POST /api/v1/propositions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ⚠️ | `happy.extra-field` | undocumented request field is ignored | 201 | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.productIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productIds`. |
| ✅ | `body.productIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productIds`. |
| ⚠️ | `body.productIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productIds` không đúng kiểu dữ liệu. |
| ✅ | `body.productIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `productIds`. |
| ✅ | `body.definition.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition`. |
| ✅ | `body.definition.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition`. |
| ⚠️ | `body.definition.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.name`. |
| ✅ | `body.definition.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.name`. |
| ⚠️ | `body.definition.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition.name` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `definition.name` không được để trống. |
| ✅ | `body.definition.distributionPartnerIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.distributionPartnerIds`. |
| ✅ | `body.definition.distributionPartnerIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.distributionPartnerIds`. |
| ⚠️ | `body.definition.distributionPartnerIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition.distributionPartnerIds` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.distributionPartnerIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `definition.distributionPartnerIds`. |
| ✅ | `rule.unknown-product` | products exist and belong to the Enterprise | 404 | 404 {"message":"Product not found"} |  | Sản phẩm không tồn tại hoặc không thuộc doanh nghiệp. |
| ✅ | `rule.profit-share-over-100` | profit shares add up to 100 | 400 | 400 {"message":"Platform, Enterprise and Partner profit shares must be provided together and total 100%"} |  | Tổng tỷ lệ chia lợi nhuận phải bằng 100%. |

## PRO-GET — `GET /api/v1/propositions/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PRO-UPDATE — `PUT /api/v1/propositions/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `body.definition.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition`. |
| ✅ | `body.definition.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition`. |
| ⚠️ | `body.definition.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.name`. |
| ✅ | `body.definition.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.name`. |
| ⚠️ | `body.definition.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition.name` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `definition.name` không được để trống. |
| ✅ | `body.definition.distributionPartnerIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.distributionPartnerIds`. |
| ✅ | `body.definition.distributionPartnerIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `definition.distributionPartnerIds`. |
| ⚠️ | `body.definition.distributionPartnerIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `definition.distributionPartnerIds` không đúng kiểu dữ liệu. |
| ✅ | `body.definition.distributionPartnerIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `definition.distributionPartnerIds`. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"Proposition changed; reload before retrying"} |  | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại. |

## PRO-ADD-PRODUCT — `POST /api/v1/propositions/{id}/products`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ⚠️ | `body.productId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productId` không đúng kiểu dữ liệu. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `productId` không được để trống. |

## PRO-SETTINGS-GET — `GET /api/v1/propositions/settings`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |

## PRO-SETTINGS-PUT — `PUT /api/v1/propositions/settings`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `body.availableCurrencies.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `availableCurrencies`. |
| ✅ | `body.availableCurrencies.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `availableCurrencies`. |
| ⚠️ | `body.availableCurrencies.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `availableCurrencies` không đúng kiểu dữ liệu. |
| ✅ | `body.availableCurrencies.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `availableCurrencies`. |
| ✅ | `body.defaultCurrency.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `defaultCurrency`. |
| ✅ | `body.defaultCurrency.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `defaultCurrency`. |
| ⚠️ | `body.defaultCurrency.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `defaultCurrency` không đúng kiểu dữ liệu. |
| ✅ | `body.defaultCurrency.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `defaultCurrency` không được để trống. |

## PRO-OPTIONS — `GET /api/v1/propositions/options`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## PRO-APPROVED-PROCESSES — `GET /api/v1/propositions/approved-processes`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |

## PLAN-CREATE — `POST /api/v1/propositions/{id}/plans`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Plan tenant scope is not authorized"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ⚠️ | `body.productId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productId` không đúng kiểu dữ liệu. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `productId` không được để trống. |
| ✅ | `body.productVersion.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productVersion`. |
| ✅ | `body.productVersion.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productVersion`. |
| ⚠️ | `body.productVersion.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productVersion` không đúng kiểu dữ liệu. |
| ✅ | `body.productVersion.below-min` | minimum 1 | 400 | 400 {"message":"Invalid request content."} |  | `productVersion` phải ≥ 1. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ⚠️ | `body.costing.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `costing` không đúng kiểu dữ liệu. |
| ⚠️ | `body.pricing.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `pricing` không đúng kiểu dữ liệu. |
| ✅ | `body.pricing.sellingPrice.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `pricing.sellingPrice`. |
| ✅ | `body.pricing.sellingPrice.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `pricing.sellingPrice`. |
| ⚠️ | `body.pricing.sellingPrice.type` | type number | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `pricing.sellingPrice` không đúng kiểu dữ liệu. |
| ✅ | `body.pricing.sellingPrice.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `pricing.sellingPrice` phải ≥ 0. |
| ✅ | `body.regionIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `regionIds`. |
| ✅ | `body.regionIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `regionIds`. |
| ⚠️ | `body.regionIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `regionIds` không đúng kiểu dữ liệu. |
| ✅ | `body.regionIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `regionIds`. |
| ✅ | `body.tenantIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantIds`. |
| ✅ | `body.tenantIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantIds`. |
| ⚠️ | `body.tenantIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantIds` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `tenantIds`. |
| ✅ | `rule.product-not-in-proposition` | plan product belongs to the proposition | 400 | 400 {"message":"Product is not part of this Proposition"} |  | Sản phẩm của kế hoạch phải thuộc đề xuất (proposition). |

## PLAN-GET — `GET /api/v1/propositions/{id}/plans/{planId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Plan not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Plan not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## PLAN-DIRECTORY — `GET /api/v1/propositions/{id}/plans/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |

## PLAN-UPDATE — `PUT /api/v1/propositions/{id}/plans/{planId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Plan tenant scope is not authorized"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productId`. |
| ⚠️ | `body.productId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productId` không đúng kiểu dữ liệu. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `productId` không được để trống. |
| ✅ | `body.productVersion.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productVersion`. |
| ✅ | `body.productVersion.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `productVersion`. |
| ⚠️ | `body.productVersion.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `productVersion` không đúng kiểu dữ liệu. |
| ✅ | `body.productVersion.below-min` | minimum 1 | 400 | 400 {"message":"Invalid request content."} |  | `productVersion` phải ≥ 1. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ⚠️ | `body.name.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `name` không được để trống. |
| ⚠️ | `body.costing.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `costing` không đúng kiểu dữ liệu. |
| ⚠️ | `body.pricing.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `pricing` không đúng kiểu dữ liệu. |
| ✅ | `body.pricing.sellingPrice.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `pricing.sellingPrice`. |
| ✅ | `body.pricing.sellingPrice.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `pricing.sellingPrice`. |
| ⚠️ | `body.pricing.sellingPrice.type` | type number | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `pricing.sellingPrice` không đúng kiểu dữ liệu. |
| ✅ | `body.pricing.sellingPrice.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `pricing.sellingPrice` phải ≥ 0. |
| ✅ | `body.regionIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `regionIds`. |
| ✅ | `body.regionIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `regionIds`. |
| ⚠️ | `body.regionIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `regionIds` không đúng kiểu dữ liệu. |
| ✅ | `body.regionIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `regionIds`. |
| ✅ | `body.tenantIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantIds`. |
| ✅ | `body.tenantIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantIds`. |
| ⚠️ | `body.tenantIds.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantIds` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantIds.no-items` | minItems 1 | 400 | 400 {"message":"Invalid request content."} |  | Chọn ít nhất 1 mục cho `tenantIds`. |

## PLAN-DELETE — `DELETE /api/v1/propositions/{id}/plans/{planId}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Plan tenant scope is not authorized"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ⚠️ | `body.content-type` | Content-Type application/json | 415 | 500 {"message":"An unexpected error occurred"} | BE-04 | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |

## PLAN-SUBMIT — `POST /api/v1/propositions/{id}/plans/{planId}/submit`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `rule.submit-twice` | only a DRAFT plan can be submitted | 409 | 409 {"message":"Only Draft or Rejected Plans may be changed"} |  | Mục này đã được gửi duyệt rồi. |

## PLAN-APPROVE — `POST /api/v1/propositions/{id}/plans/{planId}/approve`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Plan tenant scope is not authorized"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `rule.not-submitted` | only a PENDING_REVIEW plan can be approved | 409 | 409 {"message":"Only Pending Review Plans can be approved"} |  | Chỉ duyệt được mục đang chờ duyệt. |

## PLAN-REJECT — `POST /api/v1/propositions/{id}/plans/{planId}/reject`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Plan tenant scope is not authorized"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |
| ✅ | `body.reason.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `reason`. |
| ✅ | `body.reason.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `reason`. |
| ⚠️ | `body.reason.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `reason` không đúng kiểu dữ liệu. |
| ✅ | `body.reason.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `reason` không được để trống. |

## PLAN-NEW-VERSION — `POST /api/v1/propositions/{id}/plans/{planId}/versions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"Only Enterprise may manage Propositions"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `planId` không hợp lệ. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `expectedRevision`. |
| ⚠️ | `body.expectedRevision.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"Invalid request content."} |  | `expectedRevision` phải ≥ 0. |

## ORC-CREATE — `POST /api/v1/propositions/{propositionId}/sale-orchestrators`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Tenant or Enterprise Sale Orchestrator management role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `propositionId` không hợp lệ. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.too-long` | maxLength 200 | 400 | 400 {"message":"Invalid request content."} |  | `name` tối đa 200 ký tự. |
| ✅ | `body.planIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `planIds`. |
| ✅ | `body.planIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `planIds`. |
| ✅ | `body.planIds.type` | type array | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | `planIds` không đúng kiểu dữ liệu. |
| ✅ | `body.planIds.too-many` | maxItems 500 | 400 | 400 {"message":"Invalid request content."} |  | `planIds` tối đa 500 mục. |
| ✅ | `rule.unknown-plan` | plans exist in the proposition | 400 | 400 {"message":"Plan is not visible to this Tenant and Proposition: 000000000000000000000000"} |  | Kế hoạch không tồn tại trong đề xuất. |
| ✅ | `rule.plan-already-orchestrated` | a plan belongs to one orchestrator | 400 | 400 {"message":"Plan already belongs to another Sale Orchestrator: 6b167fc6e6a89b492cd3fa63"} |  | Kế hoạch này đã thuộc một Sale Orchestrator khác. |

## ORC-GET — `GET /api/v1/propositions/{propositionId}/sale-orchestrators/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Tenant or Enterprise Sale Orchestrator management role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `propositionId` không hợp lệ. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Sale Orchestrator not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Sale Orchestrator not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## ORC-DIRECTORY — `GET /api/v1/propositions/{propositionId}/sale-orchestrators/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Tenant or Enterprise Sale Orchestrator management role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `propositionId` không hợp lệ. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |

## ORC-UPDATE — `PUT /api/v1/propositions/{propositionId}/sale-orchestrators/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"Tenant or Enterprise Sale Orchestrator management role required"} |  | Bạn không có quyền thực hiện thao tác này. |
| ⚠️ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `propositionId` không hợp lệ. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Proposition not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Proposition not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | `expectedRevision` không đúng kiểu dữ liệu. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `name`. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | `name` không đúng kiểu dữ liệu. |
| ✅ | `body.name.too-long` | maxLength 200 | 400 | 400 {"message":"Invalid request content."} |  | `name` tối đa 200 ký tự. |
| ✅ | `body.planIds.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `planIds`. |
| ✅ | `body.planIds.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `planIds`. |
| ✅ | `body.planIds.type` | type array | 400 | 400 {"message":"Malformed Sale configuration, unsupported field type or validation rule"} |  | `planIds` không đúng kiểu dữ liệu. |
| ✅ | `body.planIds.too-many` | maxItems 500 | 400 | 400 {"message":"Invalid request content."} |  | `planIds` tối đa 500 mục. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"Sale Orchestrator changed; reload before retrying"} |  | Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại. |

## SALE-SUBMIT — `POST /api/v1/sales/transactions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 200 | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Malformed transaction JSON"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.transaction.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `transaction`. |
| ✅ | `body.transaction.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `transaction`. |
| ✅ | `body.transaction.type` | type object | 400 | 400 {"message":"Malformed transaction JSON"} |  | `transaction` không đúng kiểu dữ liệu. |
| ✅ | `body.transaction.invoices.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `transaction.invoices`. |
| ✅ | `body.transaction.invoices.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `transaction.invoices`. |
| ✅ | `body.transaction.invoices.type` | type array | 400 | 400 {"message":"Malformed transaction JSON"} |  | `transaction.invoices` không đúng kiểu dữ liệu. |
| ✅ | `rule.no-invoices` | at least one invoice | 400 | 400 {"message":"Invalid request content."} |  | Giao dịch phải có ít nhất 1 hóa đơn. |
| ✅ | `rule.no-items` | at least one item per invoice | 400 | 400 {"message":"Invalid request content."} |  | Mỗi hóa đơn phải có ít nhất 1 dòng hàng. |

## SALE-CSV — `POST /api/v1/sales/transactions/csv`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `rule.no-file` | file part required | 400 | 400 {"message":"Required part 'file' is not present."} |  | Vui lòng chọn tệp để tải lên. |
| ✅ | `rule.missing-column` | columns invoiceRef, planId, quantity required | 400 | 400 {"message":"Missing required CSV column: planId"} |  | Tệp CSV thiếu cột bắt buộc (invoiceRef, planId, quantity). |
| ✅ | `rule.unknown-column` | only documented columns | 400 | 400 {"message":"Unknown CSV column: bogus"} |  | Tệp CSV có cột không được hỗ trợ. |

## TRX-LIST — `GET /api/v1/transactions`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid query parameter: page"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid query parameter: size"} |  | Tham số `size` không đúng định dạng. |
| ✅ | `rule.negative-size` | size ≥ 1 | 400 | 400 {"message":"Invalid pagination"} |  | Số dòng mỗi trang không hợp lệ. |

## TRX-GET — `GET /api/v1/transactions/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Invoice not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Invoice not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `rule.other-tenant` | invoice of another tenant is not visible | 404 | 404 {"message":"Invoice not found"} |  | Không tìm thấy dữ liệu trong tenant hiện tại. |

## RCPT-ISSUE — `POST /api/v1/transactions/{invoiceId}/customer-receipt`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 + schema | bỏ qua: backend not configured: {"message":"Configure CUSTOMER_RECEIPT_SECRET with at least 32 random bytes encoded as Base64"} |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.invoiceId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Invoice unavailable"} | BE-02 | Mã `invoiceId` không hợp lệ. |
| ✅ | `path.invoiceId.not-found` | resource exists | 404 | 404 {"message":"Invoice unavailable"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.requestId.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `requestId` không đúng kiểu dữ liệu. |
| ✅ | `rule.requestId-required` | requestId required (not marked required in OpenAPI) | 400 | 400 {"message":"A full UUID requestId is required"} |  | Thiếu mã yêu cầu. Vui lòng thử lại. |

## RCPT-REVOKE — `DELETE /api/v1/transactions/{invoiceId}/customer-receipt`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 204 + schema | bỏ qua: backend not configured: {"message":"Configure CUSTOMER_RECEIPT_SECRET with at least 32 random bytes encoded as Base64"} |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 204 documented |  | DOC-01 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.invoiceId.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Invoice unavailable"} | BE-02 | Mã `invoiceId` không hợp lệ. |
| ✅ | `path.invoiceId.not-found` | resource exists | 404 | 404 {"message":"Invoice unavailable"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## RCPT-EXTERNAL — `POST /api/v1/external/customer`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: called by the external POS integration with its own credential |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Invalid Customer request"} |  | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.requestId.type` | type string | 400 | 400 {"message":"Invalid Customer request"} |  | `requestId` không đúng kiểu dữ liệu. |

## DSH-SUMMARY — `GET /api/v1/dashboard/summary`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.selection.planId: documented field absent<br>extra   $.selection.tenantId: undocumented field (null)<br>extra   $.selection.currency: undocumented field (string)<br>extra   $.selection.year: undocumented field (number)<br>extra   $.selection.period: undocumented field (string)<br>extra   $.selection.month: undocumented field (null)<br>… | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.currency.missing` | required | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Thiếu tham số `currency`. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `year` không đúng định dạng. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Giá trị `period` không hợp lệ. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `month` không đúng định dạng. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `quarter` không đúng định dạng. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `propositionTotal` không đúng định dạng. |
| ✅ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 400 {"message":"Invalid currency"} |  | Loại tiền tệ không hợp lệ. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Quý phải từ 1 đến 4. |
| ✅ | `rule.month-out-of-range` | month 1..12 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Tháng phải từ 1 đến 12. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"Dashboard permission or Tenant scope denied"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DSH-WIDGET — `GET /api/v1/dashboard/widget-data`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.selection.planId: documented field absent<br>extra   $.selection.tenantId: undocumented field (null)<br>extra   $.selection.currency: undocumented field (string)<br>extra   $.selection.year: undocumented field (number)<br>extra   $.selection.period: undocumented field (string)<br>extra   $.selection.month: undocumented field (null)<br>… | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.currency.missing` | required | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Thiếu tham số `currency`. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `year` không đúng định dạng. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Giá trị `period` không hợp lệ. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `month` không đúng định dạng. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `quarter` không đúng định dạng. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `propositionTotal` không đúng định dạng. |
| ✅ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 400 {"message":"Invalid currency"} |  | Loại tiền tệ không hợp lệ. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Quý phải từ 1 đến 4. |
| ✅ | `rule.month-out-of-range` | month 1..12 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Tháng phải từ 1 đến 12. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"Dashboard permission or Tenant scope denied"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DSH-TRENDS — `GET /api/v1/dashboard/trends`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $[0].selection.planId: documented field absent<br>extra   $[0].selection.tenantId: undocumented field (null)<br>extra   $[0].selection.currency: undocumented field (string)<br>extra   $[0].selection.year: undocumented field (number)<br>extra   $[0].selection.period: undocumented field (string)<br>extra   $[0].selection.month: undocumented field (null)<br>… | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.currency.missing` | required | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Thiếu tham số `currency`. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `year` không đúng định dạng. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Giá trị `period` không hợp lệ. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `month` không đúng định dạng. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `quarter` không đúng định dạng. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `propositionTotal` không đúng định dạng. |
| ✅ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 400 {"message":"Invalid currency"} |  | Loại tiền tệ không hợp lệ. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Quý phải từ 1 đến 4. |
| ✅ | `rule.month-out-of-range` | month 1..12 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Tháng phải từ 1 đến 12. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"Dashboard permission or Tenant scope denied"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DSH-COMPARISON — `GET /api/v1/dashboard/comparison`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ⚠️ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.summary.selection.planId: documented field absent<br>extra   $.summary.selection.tenantId: undocumented field (null)<br>extra   $.summary.selection.currency: undocumented field (string)<br>extra   $.summary.selection.year: undocumented field (number)<br>extra   $.summary.selection.period: undocumented field (string)<br>extra   $.summary.selection.month: undocumented field (null)<br>… | DOC-03 | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.currency.missing` | required | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Thiếu tham số `currency`. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `year` không đúng định dạng. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Giá trị `period` không hợp lệ. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `month` không đúng định dạng. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `quarter` không đúng định dạng. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `propositionTotal` không đúng định dạng. |
| ✅ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 400 {"message":"Invalid currency"} |  | Loại tiền tệ không hợp lệ. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Quý phải từ 1 đến 4. |
| ✅ | `rule.month-out-of-range` | month 1..12 | 400 | 400 {"message":"Select a valid quarter or year and currency"} |  | Tháng phải từ 1 đến 12. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"Dashboard permission or Tenant scope denied"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DSH-FILTERS — `GET /api/v1/dashboard/filters`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## DSH-ACCESS — `GET /api/v1/dashboard/access`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.type.missing` | required | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Thiếu tham số `type`. |
| ✅ | `query.type.enum` | enum [ALL_DASHBOARDS, BUSINESS_DASHBOARD, INVOICE_DASHBOARD, CUSTOMER_DASHBOARD, Dashboard_bills, Dashboard_Customer, Product] | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Giá trị `type` không hợp lệ. |

## DSH-INVOICES — `GET /api/v1/dashboard/invoices`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `page` không đúng định dạng. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Invalid Dashboard filter"} |  | Tham số `size` không đúng định dạng. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"Dashboard permission or Tenant scope denied"} |  | Bạn không có quyền xem dữ liệu của tenant này. |

## DSH-INVOICE-GET — `GET /api/v1/dashboard/invoices/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Invoice not found"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Invoice not found"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## DSH-INVOICE-TENANTS — `GET /api/v1/dashboard/invoices/tenants`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |

## TEN-ROOT — `GET /api/v1/tenants/root`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## TEN-LOGIN-INFO — `GET /api/v1/tenants/login-info`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.domain.missing` | required | 400 | 400 {"message":"Required parameter 'domain' is not present."} |  | Thiếu tham số `domain`. |
| ✅ | `rule.unknown-domain` | domain belongs to a tenant | 404 | 404 {"message":"No tenant found for domain=contract-unknown.invalid"} |  | Không tìm thấy tenant cho tên miền này. |

## TEN-DOMAIN — `GET /api/v1/tenants/domain-availability`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.domainUrl.missing` | required | 400 | 400 {"message":"Required parameter 'domainUrl' is not present."} |  | Thiếu tham số `domainUrl`. |

## TEN-LIST — `GET /api/v1/tenants`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 200 [{"id":"6adcd69e64a8e74a50d740c1","tenantName":"Brand Onboarded By Gamma Enterprise","realm":"brand-onboarded-by-gamma-enterprise-6adcd69e","clientId":"6adcd69e64a8e74a50d740c1-public","enterpriseId":null,"domainUrl":"gamma.ecofood.localhost:5173/ecosystempartner","tenantType":"SUB_TENANT","partnerT | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.tenantType.enum` | enum [STANDALONE, MASTER_TENANT, SUB_TENANT] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `tenantType` không hợp lệ. |

## TEN-DIRECTORY — `GET /api/v1/tenants/directory`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.page.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `page` không đúng định dạng. |
| ⚠️ | `query.size.type` | type integer | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `size` không đúng định dạng. |
| ⚠️ | `query.includeRegional.type` | type boolean | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Tham số `includeRegional` không đúng định dạng. |

## TEN-GET — `GET /api/v1/tenants/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Tenant not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |

## TEN-UPDATE — `PUT /api/v1/tenants/{id}`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 200 | đúng contract |  | — |
| ✅ | `auth.no-token` | Authorization header required | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"state should be: hexString has 24 characters"} | BE-02 | Mã `id` không hợp lệ. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Tenant not found: 000000000000000000000000"} |  | Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem). |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.tenantName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantName`. |
| ✅ | `body.tenantName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantName`. |
| ⚠️ | `body.tenantName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantName` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `tenantName` không được để trống. |
| ⚠️ | `body.contact.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyName`. |
| ✅ | `body.contact.contactPartyName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyName`. |
| ⚠️ | `body.contact.contactPartyName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact.contactPartyName` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `contact.contactPartyName` không được để trống. |
| ✅ | `body.contact.contactPartyLastName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyLastName`. |
| ✅ | `body.contact.contactPartyLastName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyLastName`. |
| ⚠️ | `body.contact.contactPartyLastName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact.contactPartyLastName` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyLastName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `contact.contactPartyLastName` không được để trống. |

## TEN-ONBOARD — `POST /api/v1/tenants`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ⚠️ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 201 {"tenantId":"6b168035e6a89b492cd401b3","tenantName":"e2e1518f5e8-ten-e5d350","realm":"e2e1518f5e8-6b167fba","clientId":"6b167fbae6a89b492cd3fa48-public","user":{"userId":"6b168036e6a89b492cd401ba","username":"6404097c76db4993a4e4aa3def4b711c@mailto.plus","email":"6404097c76db4993a4e4aa3def4b711c@mai | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `auth.forbidden.partner` | partner has no permission | 403 | 201 {"tenantId":"6b168035e6a89b492cd401b4","tenantName":"e2e1518f5e8-ten-0a1570","realm":"e2e1518f5e8-6b167fba","clientId":"6b167fbae6a89b492cd3fa48-public","user":{"userId":"6b168036e6a89b492cd401bb","username":"fe30bf6e46d0401ca06ddb3b4ebd057e@mailto.plus","email":"fe30bf6e46d0401ca06ddb3b4ebd057e@mai | SEC-03 | Bạn không có quyền thực hiện thao tác này. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập đầy đủ các trường bắt buộc. |
| ⚠️ | `body.malformed-json` | body is valid JSON | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại. |
| ✅ | `body.content-type` | Content-Type application/json | 415 | 415 {"message":"Content-Type 'text/plain;charset=UTF-8' is not supported."} |  | Định dạng dữ liệu gửi lên không được hỗ trợ. |
| ✅ | `body.tenantName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantName`. |
| ✅ | `body.tenantName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `tenantName`. |
| ⚠️ | `body.tenantName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantName` không đúng kiểu dữ liệu. |
| ✅ | `body.tenantName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `tenantName` không được để trống. |
| ✅ | `body.username.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `username`. |
| ✅ | `body.username.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `username`. |
| ⚠️ | `body.username.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `username` không đúng kiểu dữ liệu. |
| ✅ | `body.username.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `username` không được để trống. |
| ✅ | `body.username.pattern` | pattern \S+ | 400 | 400 {"message":"Invalid request content."} |  | `username` không đúng định dạng (không chứa khoảng trắng/ký tự đặc biệt). |
| ✅ | `body.email.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `email`. |
| ✅ | `body.email.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `email`. |
| ⚠️ | `body.email.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `email` không đúng kiểu dữ liệu. |
| ✅ | `body.email.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `email` không được để trống. |
| ✅ | `body.email.email` | format email | 400 | 400 {"message":"Invalid request content."} |  | Email không hợp lệ. |
| ⚠️ | `body.firstName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `firstName` không đúng kiểu dữ liệu. |
| ⚠️ | `body.lastName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `lastName` không đúng kiểu dữ liệu. |
| ⚠️ | `body.domainUrl.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `domainUrl` không đúng kiểu dữ liệu. |
| ⚠️ | `body.tenantType.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantType` không đúng kiểu dữ liệu. |
| ⚠️ | `body.tenantType.enum` | enum [STANDALONE, MASTER_TENANT, SUB_TENANT] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `tenantType` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.partnerTypeCode.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partnerTypeCode`. |
| ✅ | `body.partnerTypeCode.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partnerTypeCode`. |
| ⚠️ | `body.partnerTypeCode.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partnerTypeCode` không đúng kiểu dữ liệu. |
| ⚠️ | `body.partnerTypeCode.enum` | enum [ECO, ENTERPRISE, REGIONAL_ENTERPRISE, ECOSYSTEM_PARTNER, BRAND] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partnerTypeCode` không hợp lệ (chọn trong danh sách). |
| ⚠️ | `body.partyRelationships.type` | type array | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partyRelationships` không đúng kiểu dữ liệu. |
| ✅ | `body.partyRelationships[0].toTenantId.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partyRelationships[0].toTenantId`. |
| ✅ | `body.partyRelationships[0].toTenantId.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partyRelationships[0].toTenantId`. |
| ⚠️ | `body.partyRelationships[0].toTenantId.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partyRelationships[0].toTenantId` không đúng kiểu dữ liệu. |
| ✅ | `body.partyRelationships[0].toTenantId.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `partyRelationships[0].toTenantId` không được để trống. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partyRelationships[0].relationshipTypeCode`. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `partyRelationships[0].relationshipTypeCode`. |
| ⚠️ | `body.partyRelationships[0].relationshipTypeCode.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partyRelationships[0].relationshipTypeCode` không đúng kiểu dữ liệu. |
| ⚠️ | `body.partyRelationships[0].relationshipTypeCode.enum` | enum [TENANT, ENTERPRISE, MASTER_TENANT, SUB_TENANT, BELONGTO, OWN] | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `partyRelationships[0].relationshipTypeCode` không hợp lệ (chọn trong danh sách). |
| ✅ | `body.contact.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact`. |
| ✅ | `body.contact.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact`. |
| ⚠️ | `body.contact.type` | type object | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyName`. |
| ✅ | `body.contact.contactPartyName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyName`. |
| ⚠️ | `body.contact.contactPartyName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact.contactPartyName` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `contact.contactPartyName` không được để trống. |
| ✅ | `body.contact.contactPartyLastName.missing` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyLastName`. |
| ✅ | `body.contact.contactPartyLastName.null` | required | 400 | 400 {"message":"Invalid request content."} |  | Vui lòng nhập `contact.contactPartyLastName`. |
| ⚠️ | `body.contact.contactPartyLastName.type` | type string | 400 | 500 {"message":"An unexpected error occurred"} | BE-01 | `contact.contactPartyLastName` không đúng kiểu dữ liệu. |
| ✅ | `body.contact.contactPartyLastName.empty` | minLength 1 | 400 | 400 {"message":"Invalid request content."} |  | `contact.contactPartyLastName` không được để trống. |
| ✅ | `rule.domain-taken` | domainUrl not used by another tenant | 409 | 409 {"message":"A tenant for domainUrl=e2e1518f5e8.ecofood.localhost:5173/e2e1518f5e8p already exists"} |  | Tên miền đã được sử dụng. |

## ENT-LIST — `GET /api/v1/enterprises`

| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ⚠️ | `auth.no-token` | Authorization header required | 401 | 200 [{"enterpriseId":"6adcbeab9e0c4691705d82f9","enterpriseCompanyName":"Gamma Enterprise"},{"enterpriseId":"6ade07c0246421e76ad06da0","enterpriseCompanyName":"demo enterprise"},{"enterpriseId":"6aef717718459ba7ee8bc3a0","enterpriseCompanyName":"HT Global"},{"enterpriseId":"6af90d5d1e1b8064659df982","en | SEC-01 | Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại. |
| ✅ | `auth.forged-token` | token signed by the backend | 401 | 401 {"message":"Unauthorized"} |  | Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại. |
| ⚠️ | `query.enterpriseCategoryCode.enum` | enum [ECO, ENTERPRISE, REGIONAL_ENTERPRISE, ECOSYSTEM_PARTNER, BRAND] | 400 | 500 {"message":"An unexpected error occurred"} | BE-03 | Giá trị `enterpriseCategoryCode` không hợp lệ. |
