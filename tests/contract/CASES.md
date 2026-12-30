# Contract test API backend — danh sách case

> File sinh tự động bởi `node tests/contract/cases.mjs` từ kết quả chạy gần nhất (2026-12-30 05:05 UTC). Đừng sửa tay: sửa khai báo trong `*.contract.spec.ts` rồi chạy lại.

Contract = tài liệu OpenAPI của backend (`tests/contract/openapi.json`). Phạm vi: các API backend mà FE gọi, cộng `POST /api/v1/sales/transactions` và `POST /api/v1/external/customer` (`lib/scope.ts`). Mỗi endpoint được kiểm tra:

- **Happy**: request hợp lệ → đúng status, `Content-Type: application/json`, có `X-Request-Id`, body khớp schema (đủ trường đã khai báo, không thừa trường, đúng kiểu/enum/định dạng ngày giờ).
- **Unhappy** (mỗi case chỉ sai đúng 1 chỗ, còn lại hợp lệ): thiếu trường bắt buộc, null, sai kiểu, chuỗi rỗng, quá dài, nhỏ/lớn hơn giới hạn, sai pattern, sai email, sai ngày giờ, mảng rỗng/quá nhiều phần tử, enum lạ, body rỗng, JSON hỏng, query thiếu/sai kiểu/enum lạ, ID sai định dạng, ID không tồn tại, sai vai trò, và các quy tắc nghiệp vụ (`rule.*`). Không kiểm tra 401 và 415.
- Mọi lỗi phải đúng status, đúng format `{"message": "..."}` (không thêm trường khác) và **message phải nói rõ lỗi**: không thiếu, không chung chung, không lộ lỗi kỹ thuật, và case sai 1 trường thì message phải nêu tên trường đó.
- Trả đúng là ✅, trả sai là ❌ — lỗi backend đã biết vẫn tính là ❌ (cột **Lỗi** ghi mã lỗi đã biết và loại sai).

Tổng: **969** case trên **119** endpoint — ✅ 756 đúng · ❌ 211 sai · ⏭ 2 bỏ qua.

Cột **Status** là status code kỳ vọng; cột **Expect** là message lỗi (tiếng Anh) backend cần trả cho case đó.

## Case sai theo loại

Một case có thể sai nhiều loại cùng lúc.

| Loại | Mô tả | Số case |
|---|---|---|
| STATUS | Status code khác contract (vd 500 thay vì 400, 404 thay vì 400, 2xx thay vì 403) | 180 |
| FORMAT | Body lỗi không đúng dạng {"message"} / thiếu X-Request-Id / không phải JSON | 6 |
| MSG-MISSING | Không có message | 6 |
| MSG-GENERIC | Message chung chung, không nói rõ lỗi ("Invalid request content.", "An unexpected error occurred"…) | 1 |
| MSG-TECH | Message lộ lỗi kỹ thuật (vd "state should be: hexString has 24 characters") | 0 |
| MSG-FIELD | Case sai 1 trường/tham số nhưng message không nêu tên trường đó | 47 |
| SCHEMA | Response thành công lệch schema OpenAPI (thiếu/thừa trường, sai kiểu) | 19 |

## Lỗi backend đã biết

| Mã | Lỗi | Chi tiết | Số case sai |
|---|---|---|---|
| SEC-02 | Partner admin sửa được catalog dùng chung (role, permission) | Role/permission là dữ liệu toàn hệ thống nhưng TENANT_ADMIN của Ecosystem Partner tạo/sửa được. | 0 |
| SEC-03 | Partner onboard được tenant con dưới Enterprise (nghi vấn) | Ecosystem Partner gọi POST /tenants với master là Enterprise vẫn 201. Cần nhóm xác nhận quyền này. | 0 |
| AUTH-02 | switch-tenant sang tenant không thuộc về → 401 thay vì 403 | User đã đăng nhập hợp lệ nhưng không có quyền: nên là 403 để client không đăng xuất người dùng. | 1 |
| BE-01 | Body JSON hỏng / sai kiểu / giá trị enum lạ → 500 thay vì 400 | HttpMessageNotReadableException không được GlobalExceptionHandler map (rơi vào nhánh 500 "An unexpected error occurred"). Riêng Catalog có CatalogApiErrors nên trả 400. | 3 |
| BE-02 | ID trên path sai định dạng ObjectId → 404 "... not found" thay vì 400 | Backend tra cứu thẳng chuỗi không phải ObjectId và báo không tìm thấy; client không phân biệt được "ID sai" với "đã bị xóa". | 4 |
| BE-03 | Query/path param sai kiểu, sai ngày giờ hoặc enum lạ → 500 thay vì 400 | MethodArgumentTypeMismatchException không được map (ví dụ ?type=ABC, ?page=abc ở endpoint dùng @RequestParam enum/int, version=abc, from=not-a-date). | 2 |
| DOC-01 | OpenAPI ghi 200 cho endpoint thực tế trả 201/204 | Thiếu @ResponseStatus/@ApiResponse trong tài liệu: client sinh từ OpenAPI sẽ hiểu sai status. | 13 |
| DOC-02 | Proposition: số thập phân trả về dạng chuỗi, metrics thiếu trường đã khai báo | BigDecimal được serialize thành string ("1000") trong khi OpenAPI khai báo number; expectMetrics[].tenantId/currency khai báo nhưng không có trong response. | 13 |
| DOC-03 | Schema OpenAPI bị trùng tên → mô tả sai response | springdoc gộp các record cùng tên: Dashboard Selection bị thay bằng Catalog Selection (planId), POST /external/customer bị mô tả là IssueRequest {requestId} / Issued của receipt thay vì {email} / {email, loginUrl, qrPngBase64}. Dashboard còn trả số dạng chuỗi. | 6 |
| DOC-04 | GET /notifications/options trả trường chưa khai báo | users, placeholders, approvedEmails có trong response nhưng không có trong OpenAPI (response khai báo kiểu object trống). | 1 |

## Quy ước chung

| Case | Kết quả |
|---|---|
| CONV unknown-route → 404 error contract | ✅ |
| CONV method-not-allowed → 405 error contract | ✅ |
| CONV request-id → every response carries an X-Request-Id | ✅ |
| CONV openapi-snapshot → live /v3/api-docs matches the snapshot | ❌ |
| CONV coverage → exactly the FE-called operations and the partner APIs have a contract declaration | ✅ |

## USR-CREATE — `POST /api/v1/users`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"email is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.username.missing` | required | 400 | 400 {"message":"username is required."} |  | `username` is required. |
| ✅ | `body.username.null` | required | 400 | 400 {"message":"username is required."} |  | `username` is required. |
| ✅ | `body.username.type` | type string | 400 | 400 {"message":"username has an invalid type."} | BE-01 | `username` has an invalid type. |
| ✅ | `body.username.empty` | minLength 1 | 400 | 400 {"message":"username must not be blank."} |  | `username` must not be blank. |
| ✅ | `body.username.pattern` | pattern \S+ | 400 | 400 {"message":"username has an invalid format."} |  | `username` has an invalid format. |
| ✅ | `body.email.missing` | required | 400 | 400 {"message":"email is required."} |  | `email` is required. |
| ✅ | `body.email.null` | required | 400 | 400 {"message":"email is required."} |  | `email` is required. |
| ✅ | `body.email.type` | type string | 400 | 400 {"message":"email has an invalid type."} | BE-01 | `email` has an invalid type. |
| ✅ | `body.email.empty` | minLength 1 | 400 | 400 {"message":"email must not be blank."} |  | `email` must not be blank. |
| ✅ | `body.email.email` | format email | 400 | 400 {"message":"email must be a valid email address."} |  | `email` must be a valid email address. |
| ✅ | `body.firstName.type` | type string | 400 | 400 {"message":"firstName has an invalid type."} | BE-01 | `firstName` has an invalid type. |
| ✅ | `body.lastName.type` | type string | 400 | 400 {"message":"lastName has an invalid type."} | BE-01 | `lastName` has an invalid type. |
| ✅ | `body.tenantAssignments.missing` | required | 400 | 400 {"message":"tenantAssignments is required."} |  | `tenantAssignments` is required. |
| ✅ | `body.tenantAssignments.null` | required | 400 | 400 {"message":"tenantAssignments is required."} |  | `tenantAssignments` is required. |
| ✅ | `body.tenantAssignments.type` | type array | 400 | 400 {"message":"tenantAssignments has an invalid type."} | BE-01 | `tenantAssignments` has an invalid type. |
| ✅ | `body.tenantAssignments.no-items` | minItems 1 | 400 | 400 {"message":"tenantAssignments must contain at least 1 item."} |  | `tenantAssignments` must contain at least 1 item. |
| ✅ | `body.tenantAssignments[0].tenantId.missing` | required | 400 | 400 {"message":"tenantAssignments[0].tenantId is required."} |  | `tenantAssignments[0].tenantId` is required. |
| ✅ | `body.tenantAssignments[0].tenantId.null` | required | 400 | 400 {"message":"tenantAssignments[0].tenantId is required."} |  | `tenantAssignments[0].tenantId` is required. |
| ✅ | `body.tenantAssignments[0].tenantId.type` | type string | 400 | 400 {"message":"tenantAssignments[0].tenantId has an invalid type."} | BE-01 | `tenantAssignments[0].tenantId` has an invalid type. |
| ✅ | `body.tenantAssignments[0].tenantId.empty` | minLength 1 | 400 | 400 {"message":"tenantAssignments[0].tenantId must not be blank."} |  | `tenantAssignments[0].tenantId` must not be blank. |

## USR-GET — `GET /api/v1/users/{userId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.userId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"userId is not a valid ID."} | BE-02 | `userId` is not a valid ID. |
| ✅ | `path.userId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## USR-ELIGIBLE-TENANTS — `GET /api/v1/users/eligible-tenants`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## USR-DIRECTORY — `GET /api/v1/users/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |

## USR-ASSIGN — `POST /api/v1/users/{userId}/tenant-assignments`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.userId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"userId is not a valid ID."} | BE-02 | `userId` is not a valid ID. |
| ✅ | `path.userId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"tenantAssignments is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.tenantAssignments.missing` | required | 400 | 400 {"message":"tenantAssignments is required."} |  | `tenantAssignments` is required. |
| ✅ | `body.tenantAssignments.null` | required | 400 | 400 {"message":"tenantAssignments is required."} |  | `tenantAssignments` is required. |
| ✅ | `body.tenantAssignments.type` | type array | 400 | 400 {"message":"tenantAssignments has an invalid type."} | BE-01 | `tenantAssignments` has an invalid type. |
| ✅ | `body.tenantAssignments.no-items` | minItems 1 | 400 | 400 {"message":"tenantAssignments must contain at least 1 item."} |  | `tenantAssignments` must contain at least 1 item. |
| ✅ | `body.tenantAssignments[0].tenantId.missing` | required | 400 | 400 {"message":"tenantAssignments[0].tenantId is required."} |  | `tenantAssignments[0].tenantId` is required. |
| ✅ | `body.tenantAssignments[0].tenantId.null` | required | 400 | 400 {"message":"tenantAssignments[0].tenantId is required."} |  | `tenantAssignments[0].tenantId` is required. |
| ✅ | `body.tenantAssignments[0].tenantId.type` | type string | 400 | 400 {"message":"tenantAssignments[0].tenantId has an invalid type."} | BE-01 | `tenantAssignments[0].tenantId` has an invalid type. |
| ✅ | `body.tenantAssignments[0].tenantId.empty` | minLength 1 | 400 | 400 {"message":"tenantAssignments[0].tenantId must not be blank."} |  | `tenantAssignments[0].tenantId` must not be blank. |
| ✅ | `body.tenantAssignments[0].roleIds.missing` | required | 400 | 400 {"message":"tenantAssignments[0].roleIds is required."} |  | `tenantAssignments[0].roleIds` is required. |
| ✅ | `body.tenantAssignments[0].roleIds.null` | required | 400 | 400 {"message":"tenantAssignments[0].roleIds is required."} |  | `tenantAssignments[0].roleIds` is required. |
| ✅ | `body.tenantAssignments[0].roleIds.type` | type array | 400 | 400 {"message":"tenantAssignments[0].roleIds has an invalid type."} | BE-01 | `tenantAssignments[0].roleIds` has an invalid type. |
| ✅ | `body.tenantAssignments[0].roleIds.no-items` | minItems 1 | 400 | 400 {"message":"tenantAssignments[0].roleIds must contain at least 1 item."} |  | `tenantAssignments[0].roleIds` must contain at least 1 item. |

## ROLE-LIST — `GET /api/v1/roles`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.actor.missing` | required | 400 | 400 {"message":"Parameter actor is required."} |  | Parameter `actor` is required. |
| ✅ | `rule.unknown-actor` | actor is a known role actor | 400 | 400 {"message":"Parameter actor has an unsupported value."} |  | Parameter `actor` has an unsupported value. |

## ROLE-DIRECTORY — `GET /api/v1/roles/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## ROLE-CREATE — `POST /api/v1/roles`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-02 | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"code is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.type` | type string | 400 | 400 {"message":"code has an invalid type."} | BE-01 | `code` has an invalid type. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"code must not be blank."} |  | `code` must not be blank. |
| ✅ | `body.roleType.missing` | required | 400 | 400 {"message":"roleType is required."} |  | `roleType` is required. |
| ✅ | `body.roleType.null` | required | 400 | 400 {"message":"roleType is required."} |  | `roleType` is required. |
| ✅ | `body.roleType.type` | type string | 400 | 400 {"message":"roleType has an invalid type."} | BE-01 | `roleType` has an invalid type. |
| ✅ | `body.roleType.enum` | enum [Functional, Administrative] | 400 | 400 {"message":"roleType has an unsupported value."} | BE-01 | `roleType` has an unsupported value. |

## ROLE-GET — `GET /api/v1/roles/{roleId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"roleId is not a valid ID."} | BE-02 | `roleId` is not a valid ID. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## ROLE-UPDATE — `PUT /api/v1/roles/{roleId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-02 | You do not have permission to perform this action. |
| ✅ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"roleId is not a valid ID."} | BE-02 | `roleId` is not a valid ID. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"code is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.type` | type string | 400 | 400 {"message":"code has an invalid type."} | BE-01 | `code` has an invalid type. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"code must not be blank."} |  | `code` must not be blank. |
| ✅ | `body.roleType.missing` | required | 400 | 400 {"message":"roleType is required."} |  | `roleType` is required. |
| ✅ | `body.roleType.null` | required | 400 | 400 {"message":"roleType is required."} |  | `roleType` is required. |
| ✅ | `body.roleType.type` | type string | 400 | 400 {"message":"roleType has an invalid type."} | BE-01 | `roleType` has an invalid type. |
| ✅ | `body.roleType.enum` | enum [Functional, Administrative] | 400 | 400 {"message":"roleType has an unsupported value."} | BE-01 | `roleType` has an unsupported value. |

## ROLE-PERMISSIONS — `GET /api/v1/roles/{roleId}/permissions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"roleId is not a valid ID."} | BE-02 | `roleId` is not a valid ID. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## ROLE-ADD-PERMISSIONS — `POST /api/v1/roles/{roleId}/permissions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-02 | You do not have permission to perform this action. |
| ✅ | `path.roleId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"roleId is not a valid ID."} | BE-02 | `roleId` is not a valid ID. |
| ✅ | `path.roleId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"permissionIds is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.permissionIds.missing` | required | 400 | 400 {"message":"permissionIds is required."} |  | `permissionIds` is required. |
| ✅ | `body.permissionIds.null` | required | 400 | 400 {"message":"permissionIds is required."} |  | `permissionIds` is required. |
| ✅ | `body.permissionIds.type` | type array | 400 | 400 {"message":"permissionIds has an invalid type."} | BE-01 | `permissionIds` has an invalid type. |
| ✅ | `body.permissionIds.no-items` | minItems 1 | 400 | 400 {"message":"permissionIds must contain at least 1 item."} |  | `permissionIds` must contain at least 1 item. |
| ✅ | `rule.unknown-permission` | permissions exist | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PERM-CREATE — `POST /api/v1/permissions/standalone`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-02 | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"code is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.type` | type string | 400 | 400 {"message":"code has an invalid type."} | BE-01 | `code` has an invalid type. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"code must not be blank."} |  | `code` must not be blank. |
| ✅ | `body.description.type` | type string | 400 | 400 {"message":"description has an invalid type."} | BE-01 | `description` has an invalid type. |

## PERM-GET — `GET /api/v1/permissions/{permissionId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.permissionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"permissionId is not a valid ID."} | BE-02 | `permissionId` is not a valid ID. |
| ✅ | `path.permissionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PERM-UPDATE — `PUT /api/v1/permissions/{permissionId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-02 | You do not have permission to perform this action. |
| ✅ | `path.permissionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"permissionId is not a valid ID."} | BE-02 | `permissionId` is not a valid ID. |
| ✅ | `path.permissionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"code is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.type` | type string | 400 | 400 {"message":"code has an invalid type."} | BE-01 | `code` has an invalid type. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"code must not be blank."} |  | `code` must not be blank. |
| ✅ | `body.description.type` | type string | 400 | 400 {"message":"description has an invalid type."} | BE-01 | `description` has an invalid type. |

## PERM-DIRECTORY — `GET /api/v1/permissions/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## GRP-DIRECTORY — `GET /api/v1/groups/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## DAR-CREATE — `POST /api/v1/data-access-rules`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"accessLevel is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.businessEntityId.missing` | required | 400 | 400 {"message":"businessEntityId is required."} |  | `businessEntityId` is required. |
| ✅ | `body.businessEntityId.null` | required | 400 | 400 {"message":"businessEntityId is required."} |  | `businessEntityId` is required. |
| ✅ | `body.businessEntityId.type` | type string | 400 | 400 {"message":"businessEntityId has an invalid type."} | BE-01 | `businessEntityId` has an invalid type. |
| ✅ | `body.businessEntityId.empty` | minLength 1 | 400 | 400 {"message":"businessEntityId must not be blank."} |  | `businessEntityId` must not be blank. |
| ✅ | `body.ruleName.missing` | required | 400 | 400 {"message":"ruleName is required."} |  | `ruleName` is required. |
| ✅ | `body.ruleName.null` | required | 400 | 400 {"message":"ruleName is required."} |  | `ruleName` is required. |
| ✅ | `body.ruleName.type` | type string | 400 | 400 {"message":"ruleName has an invalid type."} | BE-01 | `ruleName` has an invalid type. |
| ✅ | `body.ruleName.empty` | minLength 1 | 400 | 400 {"message":"ruleName must not be blank."} |  | `ruleName` must not be blank. |
| ✅ | `body.description.missing` | required | 400 | 400 {"message":"description is required."} |  | `description` is required. |
| ✅ | `body.description.null` | required | 400 | 400 {"message":"description is required."} |  | `description` is required. |
| ✅ | `body.description.type` | type string | 400 | 400 {"message":"description has an invalid type."} | BE-01 | `description` has an invalid type. |
| ✅ | `body.description.empty` | minLength 1 | 400 | 400 {"message":"description must not be blank."} |  | `description` must not be blank. |
| ✅ | `body.accessEntityTypes.type` | type array | 400 | 400 {"message":"accessEntityTypes has an invalid type."} | BE-01 | `accessEntityTypes` has an invalid type. |
| ✅ | `body.accessLevel.missing` | required | 400 | 400 {"message":"accessLevel is required."} |  | `accessLevel` is required. |
| ✅ | `body.accessLevel.null` | required | 400 | 400 {"message":"accessLevel is required."} |  | `accessLevel` is required. |
| ✅ | `body.accessLevel.type` | type string | 400 | 400 {"message":"accessLevel has an invalid type."} | BE-01 | `accessLevel` has an invalid type. |
| ✅ | `body.accessLevel.enum` | enum [FULL_ACCESS, LIMITED_ACCESS] | 400 | 400 {"message":"accessLevel has an unsupported value."} | BE-01 | `accessLevel` has an unsupported value. |
| ✅ | `body.userIds.type` | type array | 400 | 400 {"message":"userIds has an invalid type."} | BE-01 | `userIds` has an invalid type. |
| ✅ | `rule.entity-out-of-scope` | business entity inside the caller's scope | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `rule.user-not-in-tenant` | users belong to the tenant (or its parent) | 400 | 400 {"message":"The user must belong to the selected tenant (or its parent)."} |  | The user must belong to the selected tenant (or its parent). |
| ✅ | `rule.limited-dashboard` | dashboards are Full Access only | 400 | 400 {"message":"Dashboards only support Full Access."} |  | Dashboards only support Full Access. |

## DAR-GET — `GET /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## DAR-UPDATE — `PUT /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"accessLevel is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.ruleName.missing` | required | 400 | 400 {"message":"ruleName is required."} |  | `ruleName` is required. |
| ✅ | `body.ruleName.null` | required | 400 | 400 {"message":"ruleName is required."} |  | `ruleName` is required. |
| ✅ | `body.ruleName.type` | type string | 400 | 400 {"message":"ruleName has an invalid type."} | BE-01 | `ruleName` has an invalid type. |
| ✅ | `body.ruleName.empty` | minLength 1 | 400 | 400 {"message":"ruleName must not be blank."} |  | `ruleName` must not be blank. |
| ✅ | `body.description.missing` | required | 400 | 400 {"message":"description is required."} |  | `description` is required. |
| ✅ | `body.description.null` | required | 400 | 400 {"message":"description is required."} |  | `description` is required. |
| ✅ | `body.description.type` | type string | 400 | 400 {"message":"description has an invalid type."} | BE-01 | `description` has an invalid type. |
| ✅ | `body.description.empty` | minLength 1 | 400 | 400 {"message":"description must not be blank."} |  | `description` must not be blank. |
| ✅ | `body.accessEntityTypes.type` | type array | 400 | 400 {"message":"accessEntityTypes has an invalid type."} | BE-01 | `accessEntityTypes` has an invalid type. |
| ✅ | `body.accessLevel.missing` | required | 400 | 400 {"message":"accessLevel is required."} |  | `accessLevel` is required. |
| ✅ | `body.accessLevel.null` | required | 400 | 400 {"message":"accessLevel is required."} |  | `accessLevel` is required. |
| ✅ | `body.accessLevel.type` | type string | 400 | 400 {"message":"accessLevel has an invalid type."} | BE-01 | `accessLevel` has an invalid type. |
| ✅ | `body.accessLevel.enum` | enum [FULL_ACCESS, LIMITED_ACCESS] | 400 | 400 {"message":"accessLevel has an unsupported value."} | BE-01 | `accessLevel` has an unsupported value. |
| ✅ | `body.userIds.type` | type array | 400 | 400 {"message":"userIds has an invalid type."} | BE-01 | `userIds` has an invalid type. |

## DAR-DELETE — `DELETE /api/v1/data-access-rules/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 204 + schema | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 204 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## DAR-DIRECTORY — `GET /api/v1/data-access-rules/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |

## DAR-TENANTS — `GET /api/v1/data-access-rules/tenants`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## DAR-USERS — `GET /api/v1/data-access-rules/users`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.tenantId.missing` | required | 400 | 400 {"message":"Parameter tenantId is required."} |  | Parameter `tenantId` is required. |
| ✅ | `rule.tenant-out-of-scope` | tenant inside the caller's scope (unknown tenants too) | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## DAR-ENTITIES — `GET /api/v1/data-access-rules/entities`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `query.tenantId.missing` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `tenantId`: "id is not a valid ID." | MSG-FIELD | Parameter `tenantId` is required. |
| ❌ | `query.type.missing` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `type`: "id is not a valid ID." | MSG-FIELD | Parameter `type` is required. |
| ❌ | `query.type.enum` | enum [ALL_DASHBOARDS, BUSINESS_DASHBOARD, INVOICE_DASHBOARD, CUSTOMER_DASHBOARD, Dashboard_bills, Dashboard_Customer, Product] | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `type`: "id is not a valid ID." | BE-03 MSG-FIELD | Parameter `type` has an unsupported value. |
| ❌ | `rule.tenant-out-of-scope` | tenant inside the caller's scope (unknown tenants too) | 403 | 400 {"message":"id is not a valid ID."}<br>• [STATUS] trả 400, contract là 403 | STATUS | You do not have permission to perform this action. |

## AUTH-EXCHANGE — `POST /api/v1/auth/exchange`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"accessToken is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.accessToken.missing` | required | 400 | 400 {"message":"accessToken is required."} |  | `accessToken` is required. |
| ✅ | `body.accessToken.null` | required | 400 | 400 {"message":"accessToken is required."} |  | `accessToken` is required. |
| ✅ | `body.accessToken.type` | type string | 400 | 400 {"message":"accessToken has an invalid type."} | BE-01 | `accessToken` has an invalid type. |
| ✅ | `body.accessToken.empty` | minLength 1 | 400 | 400 {"message":"accessToken must not be blank."} |  | `accessToken` must not be blank. |

## AUTH-REFRESH — `POST /api/v1/auth/refresh-token`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"refreshToken is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.refreshToken.missing` | required | 400 | 400 {"message":"refreshToken is required."} |  | `refreshToken` is required. |
| ✅ | `body.refreshToken.null` | required | 400 | 400 {"message":"refreshToken is required."} |  | `refreshToken` is required. |
| ✅ | `body.refreshToken.type` | type string | 400 | 400 {"message":"refreshToken has an invalid type."} | BE-01 | `refreshToken` has an invalid type. |
| ✅ | `body.refreshToken.empty` | minLength 1 | 400 | 400 {"message":"refreshToken must not be blank."} |  | `refreshToken` must not be blank. |

## AUTH-SWITCH — `POST /api/v1/auth/switch-tenant`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"tenantId is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.tenantId.missing` | required | 400 | 400 {"message":"tenantId is required."} |  | `tenantId` is required. |
| ✅ | `body.tenantId.null` | required | 400 | 400 {"message":"tenantId is required."} |  | `tenantId` is required. |
| ✅ | `body.tenantId.type` | type string | 400 | 400 {"message":"tenantId has an invalid type."} | BE-01 | `tenantId` has an invalid type. |
| ✅ | `body.tenantId.empty` | minLength 1 | 400 | 400 {"message":"tenantId must not be blank."} |  | `tenantId` must not be blank. |
| ❌ | `rule.not-a-member` | user belongs to the tenant | 403 | 401 {"message":"Unauthorized"}<br>• [STATUS] trả 401, contract là 403<br>• [MSG-GENERIC] message chung chung, không nói rõ lỗi: "Unauthorized" | AUTH-02 STATUS MSG-GENERIC | You are not a member of this tenant. |

## AUTH-LOGOUT — `POST /api/v1/auth/logout`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.accessToken.type` | type string | 400 | 400 {"message":"accessToken has an invalid type."} | BE-01 | `accessToken` has an invalid type. |
| ✅ | `body.refreshToken.type` | type string | 400 | 400 {"message":"refreshToken has an invalid type."} | BE-01 | `refreshToken` has an invalid type. |

## AUTH-CUSTOMER-BOOTSTRAP — `POST /api/v1/auth/customers/bootstrap`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.accessToken.type` | type string | 400 |  | STATUS | `accessToken` has an invalid type. |
| ❌ | `body.tenantId.type` | type string | 400 |  | STATUS | `tenantId` has an invalid type. |
| ❌ | `body.register.type` | type boolean | 400 |  | STATUS | `register` has an invalid type. |
| ❌ | `rule.accessToken-required` | accessToken required (not marked required in OpenAPI) | 400 |  | STATUS | `accessToken` is required. |

## AUTH-CUSTOMER-TENANT — `GET /api/v1/auth/customers/default-tenant`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## AUTH-CUSTOMER-CONFIG — `GET /api/v1/auth/customers/config`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.tenantId.missing` | required | 400 | 400 {"message":"Parameter tenantId is required."} |  | Parameter `tenantId` is required. |
| ✅ | `rule.unknown-tenant` | tenant exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## AUTH-RECEIPT-VIEW — `POST /api/v1/auth/customer-receipts/view`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `body.malformed-json` | body is valid JSON | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Request body is not valid JSON. |
| ❌ | `body.token.type` | type string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `token`: "Resource not found." | STATUS MSG-FIELD | `token` has an invalid type. |
| ✅ | `rule.unknown-token` | receipt token issued and not revoked | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## NTF-LIST — `GET /api/v1/notifications`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.from.date-time` | format date-time | 400 | 400 {"message":"Parameter from must be a valid date-time."} |  | Parameter `from` must be a valid date-time. |
| ✅ | `query.to.date-time` | format date-time | 400 | 400 {"message":"Parameter to must be a valid date-time."} |  | Parameter `to` must be a valid date-time. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} |  | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} |  | Parameter `size` has an invalid format. |

## NTF-GET — `GET /api/v1/notifications/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## NTF-RETRY — `POST /api/v1/notifications/{id}/retry`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.acknowledgeDuplicateRisk.type` | type boolean | 400 |  | STATUS | `acknowledgeDuplicateRisk` has an invalid type. |

## NTF-READ — `POST /api/v1/notifications/{id}/read`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 204 + schema |  | STATUS | — |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## NTF-UNREAD-COUNT — `GET /api/v1/notifications/unread-count`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## NTF-OPTIONS — `GET /api/v1/notifications/options`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | DOC-04 STATUS | — |

## NTF-CAPABILITIES — `GET /api/v1/notifications/capabilities`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.manage: documented field absent | SCHEMA | — |

## NTF-RULES — `GET /api/v1/notifications/rules`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |

## NTF-RULE-CREATE — `POST /api/v1/notifications/rules`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 201 + schema |  | STATUS | — |
| ❌ | `happy.extra-field` | undocumented request field is ignored | 201 |  | STATUS | — |
| ❌ | `body.malformed-json` | body is valid JSON | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400 | STATUS | Request body is not valid JSON. |
| ❌ | `body.name.type` | type string | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `name`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `name` has an invalid type. |
| ❌ | `body.eventType.type` | type string | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `eventType`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `eventType` has an invalid type. |
| ❌ | `body.enabled.type` | type boolean | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `enabled`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `enabled` has an invalid type. |
| ❌ | `body.recipients.type` | type object | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `recipients`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `recipients` has an invalid type. |
| ❌ | `body.subject.type` | type string | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `subject`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `subject` has an invalid type. |
| ❌ | `body.content.type` | type string | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400<br>• [MSG-FIELD] message không nêu trường `content`: "Method 'POST' is not supported." | STATUS MSG-FIELD | `content` has an invalid type. |
| ❌ | `rule.unknown-event` | eventType is one of /notifications/options events | 400 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 400 | STATUS | `eventType` has an unsupported value. |

## NTF-RULE-GET — `GET /api/v1/notifications/rules/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `id`: "Resource not found." | BE-02 STATUS MSG-FIELD | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## NTF-RULE-UPDATE — `PUT /api/v1/notifications/rules/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `id`: "Resource not found." | BE-02 STATUS MSG-FIELD | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ❌ | `body.malformed-json` | body is valid JSON | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Request body is not valid JSON. |
| ❌ | `body.name.type` | type string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `name`: "Resource not found." | STATUS MSG-FIELD | `name` has an invalid type. |
| ❌ | `body.eventType.type` | type string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `eventType`: "Resource not found." | STATUS MSG-FIELD | `eventType` has an invalid type. |
| ❌ | `body.enabled.type` | type boolean | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `enabled`: "Resource not found." | STATUS MSG-FIELD | `enabled` has an invalid type. |
| ❌ | `body.recipients.type` | type object | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `recipients`: "Resource not found." | STATUS MSG-FIELD | `recipients` has an invalid type. |
| ❌ | `body.subject.type` | type string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `subject`: "Resource not found." | STATUS MSG-FIELD | `subject` has an invalid type. |
| ❌ | `body.content.type` | type string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `content`: "Resource not found." | STATUS MSG-FIELD | `content` has an invalid type. |
| ❌ | `body.revision.type` | type integer | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `revision`: "Resource not found." | STATUS MSG-FIELD | `revision` has an invalid type. |
| ❌ | `rule.other-tenant` | rule of another tenant is not visible | 404 |  | STATUS | Resource not found. |

## NTF-RULE-ENABLED — `PUT /api/v1/notifications/rules/{id}/enabled`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `id`: "Resource not found." | BE-02 STATUS MSG-FIELD | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ❌ | `body.malformed-json` | body is valid JSON | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Request body is not valid JSON. |
| ❌ | `body.enabled.type` | type boolean | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `enabled`: "Resource not found." | STATUS MSG-FIELD | `enabled` has an invalid type. |
| ❌ | `body.revision.type` | type integer | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `revision`: "Resource not found." | STATUS MSG-FIELD | `revision` has an invalid type. |
| ❌ | `rule.other-tenant` | rule of another tenant is not visible | 404 |  | STATUS | Resource not found. |

## CMP-LIST — `GET /api/v1/complaints`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.type.enum` | enum [TENANT, ECOSYSTEM] | 400 | 400 {"message":"Parameter type has an unsupported value."} |  | Parameter `type` has an unsupported value. |
| ✅ | `query.status.enum` | enum [SUBMITTED, IN_PROGRESS, WAITING_REPORTER, RESOLVED, CLOSED] | 400 | 400 {"message":"Parameter status has an unsupported value."} |  | Parameter `status` has an unsupported value. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} |  | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} |  | Parameter `size` has an invalid format. |

## CMP-GET — `GET /api/v1/complaints/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 |  | BE-02 STATUS | `id` is not a valid ID. |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## CMP-ACTION — `POST /api/v1/complaints/{id}/{action}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"note is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} |  | Request body is not valid JSON. |
| ✅ | `body.revision.missing` | required | 400 | 400 {"message":"revision is required."} |  | `revision` is required. |
| ✅ | `body.revision.null` | required | 400 | 400 {"message":"revision is required."} |  | `revision` is required. |
| ✅ | `body.revision.type` | type integer | 400 | 400 {"message":"revision has an invalid type."} |  | `revision` has an invalid type. |
| ✅ | `body.note.missing` | required | 400 | 400 {"message":"note is required."} |  | `note` is required. |
| ✅ | `body.note.null` | required | 400 | 400 {"message":"note is required."} |  | `note` is required. |
| ✅ | `body.note.type` | type string | 400 | 400 {"message":"note has an invalid type."} |  | `note` has an invalid type. |
| ✅ | `body.note.too-long` | maxLength 4000 | 400 | 400 {"message":"note must be at most 4000 characters."} |  | `note` must be at most 4000 characters. |
| ❌ | `rule.unknown-action` | action is accept\|respond\|transition\|request-support | 400 |  | STATUS | `action` has an unsupported value. |

## CMP-CAPABILITIES — `GET /api/v1/complaints/capabilities`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## AUD-LIST — `GET /api/v1/audit-events`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>extra   $.content[0].actorName: undocumented field (string)<br>extra   $.content[1].actorName: undocumented field (string)<br>extra   $.content[2].actorName: undocumented field (string)<br>extra   $.content[3].actorName: undocumented field (string)<br>extra   $.content[4].actorName: undocumented field (string)<br>extra   $.content[5].actorName: undocumented field (string)<br>… | SCHEMA | — |
| ✅ | `query.action.enum` | enum [CREATE, UPDATE, DELETE] | 400 | 400 {"message":"Parameter action has an unsupported value."} | BE-03 | Parameter `action` has an unsupported value. |
| ✅ | `query.from.date-time` | format date-time | 400 | 400 {"message":"Parameter from must be a valid date-time."} | BE-03 | Parameter `from` must be a valid date-time. |
| ✅ | `query.to.date-time` | format date-time | 400 | 400 {"message":"Parameter to must be a valid date-time."} | BE-03 | Parameter `to` must be a valid date-time. |
| ✅ | `query.outcome.enum` | enum [SUCCESS, FAILURE] | 400 | 400 {"message":"Parameter outcome has an unsupported value."} | BE-03 | Parameter `outcome` has an unsupported value. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |
| ✅ | `rule.size-too-large` | size ≤ 100 | 400 | 400 {"message":"size must be at most 100."} |  | `size` must be at most 100. |

## AUD-GET — `GET /api/v1/audit-events/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>extra   $.actorName: undocumented field (string) | SCHEMA | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## AUD-ACTORS — `GET /api/v1/audit-events/actors`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## CUS-ME — `GET /api/v1/customers/me`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## CUS-ME-UPDATE — `PUT /api/v1/customers/me`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `body.empty` | required fields | 400 |  | STATUS | `<field> is required.` (first missing required field) |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.firstName.missing` | required | 400 |  | STATUS | `firstName` is required. |
| ❌ | `body.firstName.null` | required | 400 |  | STATUS | `firstName` is required. |
| ❌ | `body.firstName.type` | type string | 400 |  | STATUS | `firstName` has an invalid type. |
| ❌ | `body.firstName.too-long` | maxLength 100 | 400 |  | STATUS | `firstName` must be at most 100 characters. |
| ❌ | `body.lastName.missing` | required | 400 |  | STATUS | `lastName` is required. |
| ❌ | `body.lastName.null` | required | 400 |  | STATUS | `lastName` is required. |
| ❌ | `body.lastName.type` | type string | 400 |  | STATUS | `lastName` has an invalid type. |
| ❌ | `body.lastName.too-long` | maxLength 100 | 400 |  | STATUS | `lastName` must be at most 100 characters. |
| ❌ | `body.revision.missing` | required | 400 |  | STATUS | `revision` is required. |
| ❌ | `body.revision.null` | required | 400 |  | STATUS | `revision` is required. |
| ❌ | `body.revision.type` | type integer | 400 |  | STATUS | `revision` has an invalid type. |
| ❌ | `body.revision.below-min` | minimum 0 | 400 |  | STATUS | `revision` must be at least 0. |

## CUS-INVOICES — `GET /api/v1/customers/me/invoices`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ❌ | `query.page.type` | type integer | 400 |  | STATUS | Parameter `page` has an invalid format. |
| ❌ | `query.size.type` | type integer | 400 |  | STATUS | Parameter `size` has an invalid format. |

## CUS-INVOICE — `GET /api/v1/customers/me/invoices/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 |  | STATUS | `id` is not a valid ID. |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## CUS-CLAIM — `POST /api/v1/customers/me/invoices/claim`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 200 | bỏ qua: needs a receipt token: receipts need CUSTOMER_RECEIPT_SECRET (not configured on this backend) |  | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 405 {"message":"Method 'POST' is not supported."}<br>• [STATUS] trả 405, contract là 403 | STATUS | You do not have permission to perform this action. |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.token.type` | type string | 400 |  | STATUS | `token` has an invalid type. |

## CUS-COMPLAINTS — `GET /api/v1/customers/me/complaints`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ❌ | `query.status.enum` | enum [SUBMITTED, IN_PROGRESS, WAITING_REPORTER, RESOLVED, CLOSED] | 400 |  | STATUS | Parameter `status` has an unsupported value. |
| ❌ | `query.page.type` | type integer | 400 |  | STATUS | Parameter `page` has an invalid format. |
| ❌ | `query.size.type` | type integer | 400 |  | STATUS | Parameter `size` has an invalid format. |

## CUS-COMPLAINT-CREATE — `POST /api/v1/customers/me/complaints`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 201 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `body.empty` | required fields | 400 |  | STATUS | `<field> is required.` (first missing required field) |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.complaintType.missing` | required | 400 |  | STATUS | `complaintType` is required. |
| ❌ | `body.complaintType.null` | required | 400 |  | STATUS | `complaintType` is required. |
| ❌ | `body.complaintType.type` | type string | 400 |  | STATUS | `complaintType` has an invalid type. |
| ❌ | `body.complaintType.enum` | enum [TENANT, ECOSYSTEM] | 400 |  | STATUS | `complaintType` has an unsupported value. |
| ❌ | `body.invoiceId.type` | type string | 400 |  | STATUS | `invoiceId` has an invalid type. |
| ❌ | `body.subject.missing` | required | 400 |  | STATUS | `subject` is required. |
| ❌ | `body.subject.null` | required | 400 |  | STATUS | `subject` is required. |
| ❌ | `body.subject.type` | type string | 400 |  | STATUS | `subject` has an invalid type. |
| ❌ | `body.subject.too-long` | maxLength 200 | 400 |  | STATUS | `subject` must be at most 200 characters. |
| ❌ | `body.description.missing` | required | 400 |  | STATUS | `description` is required. |
| ❌ | `body.description.null` | required | 400 |  | STATUS | `description` is required. |
| ❌ | `body.description.type` | type string | 400 |  | STATUS | `description` has an invalid type. |
| ❌ | `body.description.too-long` | maxLength 10000 | 400 |  | STATUS | `description` must be at most 10000 characters. |
| ❌ | `body.requestId.missing` | required | 400 |  | STATUS | `requestId` is required. |
| ❌ | `body.requestId.null` | required | 400 |  | STATUS | `requestId` is required. |
| ❌ | `body.requestId.type` | type string | 400 |  | STATUS | `requestId` has an invalid type. |
| ❌ | `body.requestId.empty` | minLength 1 | 400 |  | STATUS | `requestId` must not be blank. |

## CUS-COMPLAINT — `GET /api/v1/customers/me/complaints/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 |  | STATUS | `id` is not a valid ID. |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## CUS-COMPLAINT-REPLY — `POST /api/v1/customers/me/complaints/{id}/replies`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 |  | STATUS | `id` is not a valid ID. |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |
| ❌ | `body.empty` | required fields | 400 |  | STATUS | `<field> is required.` (first missing required field) |
| ❌ | `body.malformed-json` | body is valid JSON | 400 |  | STATUS | Request body is not valid JSON. |
| ❌ | `body.revision.missing` | required | 400 |  | STATUS | `revision` is required. |
| ❌ | `body.revision.null` | required | 400 |  | STATUS | `revision` is required. |
| ❌ | `body.revision.type` | type integer | 400 |  | STATUS | `revision` has an invalid type. |
| ❌ | `body.note.missing` | required | 400 |  | STATUS | `note` is required. |
| ❌ | `body.note.null` | required | 400 |  | STATUS | `note` is required. |
| ❌ | `body.note.type` | type string | 400 |  | STATUS | `note` has an invalid type. |
| ❌ | `body.note.too-long` | maxLength 4000 | 400 |  | STATUS | `note` must be at most 4000 characters. |

## CUS-COMPLAINT-EVENT-READ — `POST /api/v1/customers/me/complaints/{id}/events/{eventId}/read`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 204 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.enterprise` | enterprise has no permission | 403 |  | STATUS | You do not have permission to perform this action. |
| ❌ | `path.id.malformed` | ObjectId (24 hex) | 400 |  | STATUS | `id` is not a valid ID. |
| ❌ | `path.id.not-found` | resource exists | 404 |  | STATUS | Resource not found. |
| ❌ | `path.eventId.malformed` | ObjectId (24 hex) | 400 |  | STATUS | `eventId` is not a valid ID. |
| ❌ | `path.eventId.not-found` | resource exists | 404 |  | STATUS | Resource not found. |

## CUS-COMPLAINT-UPDATES — `GET /api/v1/customers/me/complaint-updates/read`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ✅ | `auth.forbidden.enterprise` | enterprise has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## FILE-UPLOAD — `POST /api/v1/files`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ⏭ | `happy` | valid request | 201 | bỏ qua: stores the file in object storage, which the teardown cannot delete |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `rule.no-file` | file part required | 400 | 400 {"message":"Parameter file is required."} |  | Parameter `file` is required. |

## PRD-LIST — `GET /api/v1/products`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.type.enum` | enum [STANDALONE, PLAN] | 400 | 400 {"message":"Parameter type has an unsupported value."} | BE-03 | Parameter `type` has an unsupported value. |
| ✅ | `query.status.enum` | enum [DRAFT, PENDING_REVIEW, APPROVED, REJECTED] | 400 | 400 {"message":"Parameter status has an unsupported value."} | BE-03 | Parameter `status` has an unsupported value. |

## PRD-CREATE — `POST /api/v1/products`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 201 | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"category is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.type.missing` | required | 400 | 400 {"message":"type is required."} |  | `type` is required. |
| ✅ | `body.type.null` | required | 400 | 400 {"message":"type is required."} |  | `type` is required. |
| ✅ | `body.type.type` | type string | 400 | 400 {"message":"type has an invalid type."} | BE-01 | `type` has an invalid type. |
| ✅ | `body.type.enum` | enum [STANDALONE, PLAN] | 400 | 400 {"message":"type has an unsupported value."} | BE-01 | `type` has an unsupported value. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.category.missing` | required | 400 | 400 {"message":"category is required."} |  | `category` is required. |
| ✅ | `body.category.null` | required | 400 | 400 {"message":"category is required."} |  | `category` is required. |
| ✅ | `body.category.type` | type string | 400 | 400 {"message":"category has an invalid type."} | BE-01 | `category` has an invalid type. |
| ✅ | `body.category.empty` | minLength 1 | 400 | 400 {"message":"category must not be blank."} |  | `category` must not be blank. |

## PRD-GET — `GET /api/v1/products/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PRD-UPDATE — `PUT /api/v1/products/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"category is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.code.missing` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.null` | required | 400 | 400 {"message":"code is required."} |  | `code` is required. |
| ✅ | `body.code.type` | type string | 400 | 400 {"message":"code has an invalid type."} | BE-01 | `code` has an invalid type. |
| ✅ | `body.code.empty` | minLength 1 | 400 | 400 {"message":"code must not be blank."} |  | `code` must not be blank. |
| ✅ | `body.category.missing` | required | 400 | 400 {"message":"category is required."} |  | `category` is required. |
| ✅ | `body.category.null` | required | 400 | 400 {"message":"category is required."} |  | `category` is required. |
| ✅ | `body.category.type` | type string | 400 | 400 {"message":"category has an invalid type."} | BE-01 | `category` has an invalid type. |
| ✅ | `body.category.empty` | minLength 1 | 400 | 400 {"message":"category must not be blank."} |  | `category` must not be blank. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"The resource has changed; reload and try again."} |  | The resource has changed; reload and try again. |

## PRD-VERSIONS — `GET /api/v1/products/{id}/versions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PRD-NEW-VERSION — `POST /api/v1/products/{id}/versions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `rule.not-approved` | only an APPROVED product gets a new version | 409 | 409 {"message":"A new version can only be created from an approved product."} |  | A new version can only be created from an approved product. |

## PRD-SUBMIT — `POST /api/v1/products/{id}/submit`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `rule.submit-twice` | only a DRAFT can be submitted | 409 | 409 {"message":"This item has already been submitted."} |  | This item has already been submitted. |

## PRD-PROCESSES — `GET /api/v1/products/{id}/processes`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PRD-PENDING-PLANS — `GET /api/v1/products/{id}/processes/{version}/pending-plan-approvals`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.version.type` | type integer | 400 | 400 {"message":"Parameter version must be a number."} | BE-03 | Parameter `version` must be a number. |

## PRD-APPROVE — `POST /api/v1/products/{id}/processes/{version}/approve`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.version.type` | type integer | 400 | 400 {"message":"Parameter version must be a number."} | BE-03 | Parameter `version` must be a number. |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.approvePlanIds.type` | type array | 400 | 400 {"message":"approvePlanIds has an invalid type."} | BE-01 | `approvePlanIds` has an invalid type. |
| ✅ | `rule.not-submitted` | only PENDING_REVIEW can be approved | 409 | 409 {"message":"Only items pending approval can be approved or rejected."} |  | Only items pending approval can be approved or rejected. |
| ✅ | `rule.unknown-version` | version exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PRD-REJECT — `POST /api/v1/products/{id}/processes/{version}/reject`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.version.type` | type integer | 400 | 400 {"message":"Parameter version must be a number."} | BE-03 | Parameter `version` must be a number. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"reason is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.reason.missing` | required | 400 | 400 {"message":"reason is required."} |  | `reason` is required. |
| ✅ | `body.reason.null` | required | 400 | 400 {"message":"reason is required."} |  | `reason` is required. |
| ✅ | `body.reason.type` | type string | 400 | 400 {"message":"reason has an invalid type."} | BE-01 | `reason` has an invalid type. |
| ✅ | `body.reason.empty` | minLength 1 | 400 | 400 {"message":"reason must not be blank."} |  | `reason` must not be blank. |

## PRO-LIST — `GET /api/v1/propositions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.content[0].definition.expectRevenue: expected number, got string "1000"<br>type    $.content[0].definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.content[0].definition.expectMetrics[0].tenantId: documented field absent<br>missing $.content[0].definition.expectMetrics[0].currency: documented field absent<br>type    $.content[0].definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.content[0].definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |

## PRO-CREATE — `POST /api/v1/propositions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ❌ | `happy.extra-field` | undocumented request field is ignored | 201 | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"definition is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.productIds.missing` | required | 400 | 400 {"message":"productIds is required."} |  | `productIds` is required. |
| ✅ | `body.productIds.null` | required | 400 | 400 {"message":"productIds is required."} |  | `productIds` is required. |
| ✅ | `body.productIds.type` | type array | 400 | 400 {"message":"productIds has an invalid type."} | BE-01 | `productIds` has an invalid type. |
| ✅ | `body.productIds.no-items` | minItems 1 | 400 | 400 {"message":"productIds must contain at least 1 item."} |  | `productIds` must contain at least 1 item. |
| ✅ | `body.definition.missing` | required | 400 | 400 {"message":"definition is required."} |  | `definition` is required. |
| ✅ | `body.definition.null` | required | 400 | 400 {"message":"definition is required."} |  | `definition` is required. |
| ✅ | `body.definition.type` | type object | 400 | 400 {"message":"definition has an invalid type."} | BE-01 | `definition` has an invalid type. |
| ✅ | `body.definition.name.missing` | required | 400 | 400 {"message":"definition.name is required."} |  | `definition.name` is required. |
| ✅ | `body.definition.name.null` | required | 400 | 400 {"message":"definition.name is required."} |  | `definition.name` is required. |
| ✅ | `body.definition.name.type` | type string | 400 | 400 {"message":"definition.name has an invalid type."} | BE-01 | `definition.name` has an invalid type. |
| ✅ | `body.definition.name.empty` | minLength 1 | 400 | 400 {"message":"definition.name must not be blank."} |  | `definition.name` must not be blank. |
| ✅ | `body.definition.distributionPartnerIds.missing` | required | 400 | 400 {"message":"definition.distributionPartnerIds is required."} |  | `definition.distributionPartnerIds` is required. |
| ✅ | `body.definition.distributionPartnerIds.null` | required | 400 | 400 {"message":"definition.distributionPartnerIds is required."} |  | `definition.distributionPartnerIds` is required. |
| ✅ | `body.definition.distributionPartnerIds.type` | type array | 400 | 400 {"message":"definition.distributionPartnerIds has an invalid type."} | BE-01 | `definition.distributionPartnerIds` has an invalid type. |
| ✅ | `body.definition.distributionPartnerIds.no-items` | minItems 1 | 400 | 400 {"message":"definition.distributionPartnerIds must contain at least 1 item."} |  | `definition.distributionPartnerIds` must contain at least 1 item. |
| ✅ | `rule.unknown-product` | products exist and belong to the Enterprise | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `rule.profit-share-over-100` | profit shares add up to 100 | 400 | 400 {"message":"Profit shares must add up to 100%."} |  | Profit shares must add up to 100%. |

## PRO-GET — `GET /api/v1/propositions/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## PRO-UPDATE — `PUT /api/v1/propositions/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"definition is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `body.definition.missing` | required | 400 | 400 {"message":"definition is required."} |  | `definition` is required. |
| ✅ | `body.definition.null` | required | 400 | 400 {"message":"definition is required."} |  | `definition` is required. |
| ✅ | `body.definition.type` | type object | 400 | 400 {"message":"definition has an invalid type."} | BE-01 | `definition` has an invalid type. |
| ✅ | `body.definition.name.missing` | required | 400 | 400 {"message":"definition.name is required."} |  | `definition.name` is required. |
| ✅ | `body.definition.name.null` | required | 400 | 400 {"message":"definition.name is required."} |  | `definition.name` is required. |
| ✅ | `body.definition.name.type` | type string | 400 | 400 {"message":"definition.name has an invalid type."} | BE-01 | `definition.name` has an invalid type. |
| ✅ | `body.definition.name.empty` | minLength 1 | 400 | 400 {"message":"definition.name must not be blank."} |  | `definition.name` must not be blank. |
| ✅ | `body.definition.distributionPartnerIds.missing` | required | 400 | 400 {"message":"definition.distributionPartnerIds is required."} |  | `definition.distributionPartnerIds` is required. |
| ✅ | `body.definition.distributionPartnerIds.null` | required | 400 | 400 {"message":"definition.distributionPartnerIds is required."} |  | `definition.distributionPartnerIds` is required. |
| ✅ | `body.definition.distributionPartnerIds.type` | type array | 400 | 400 {"message":"definition.distributionPartnerIds has an invalid type."} | BE-01 | `definition.distributionPartnerIds` has an invalid type. |
| ✅ | `body.definition.distributionPartnerIds.no-items` | minItems 1 | 400 | 400 {"message":"definition.distributionPartnerIds must contain at least 1 item."} |  | `definition.distributionPartnerIds` must contain at least 1 item. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"The resource has changed; reload and try again."} |  | The resource has changed; reload and try again. |

## PRO-ADD-PRODUCT — `POST /api/v1/propositions/{id}/products`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"productId is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.type` | type string | 400 | 400 {"message":"productId has an invalid type."} | BE-01 | `productId` has an invalid type. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"productId must not be blank."} |  | `productId` must not be blank. |

## PRO-SETTINGS-GET — `GET /api/v1/propositions/settings`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## PRO-SETTINGS-PUT — `PUT /api/v1/propositions/settings`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `auth.forbidden.partner` | partner has no permission | 403 | 400 {"message":"id is not a valid ID."}<br>• [STATUS] trả 400, contract là 403 | STATUS | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"id is not a valid ID."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"id is not a valid ID."} | BE-01 | Request body is not valid JSON. |
| ❌ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `expectedRevision`: "id is not a valid ID." | BE-01 MSG-FIELD | `expectedRevision` has an invalid type. |
| ❌ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `expectedRevision`: "id is not a valid ID." | MSG-FIELD | `expectedRevision` must be at least 0. |
| ❌ | `body.availableCurrencies.missing` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `availableCurrencies`: "id is not a valid ID." | MSG-FIELD | `availableCurrencies` is required. |
| ❌ | `body.availableCurrencies.null` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `availableCurrencies`: "id is not a valid ID." | MSG-FIELD | `availableCurrencies` is required. |
| ❌ | `body.availableCurrencies.type` | type array | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `availableCurrencies`: "id is not a valid ID." | BE-01 MSG-FIELD | `availableCurrencies` has an invalid type. |
| ❌ | `body.availableCurrencies.no-items` | minItems 1 | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `availableCurrencies`: "id is not a valid ID." | MSG-FIELD | `availableCurrencies` must contain at least 1 item. |
| ❌ | `body.defaultCurrency.missing` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `defaultCurrency`: "id is not a valid ID." | MSG-FIELD | `defaultCurrency` is required. |
| ❌ | `body.defaultCurrency.null` | required | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `defaultCurrency`: "id is not a valid ID." | MSG-FIELD | `defaultCurrency` is required. |
| ❌ | `body.defaultCurrency.type` | type string | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `defaultCurrency`: "id is not a valid ID." | BE-01 MSG-FIELD | `defaultCurrency` has an invalid type. |
| ❌ | `body.defaultCurrency.empty` | minLength 1 | 400 | 400 {"message":"id is not a valid ID."}<br>• [MSG-FIELD] message không nêu trường `defaultCurrency`: "id is not a valid ID." | MSG-FIELD | `defaultCurrency` must not be blank. |

## PRO-OPTIONS — `GET /api/v1/propositions/options`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## PRO-APPROVED-PROCESSES — `GET /api/v1/propositions/approved-processes`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## PLAN-CREATE — `POST /api/v1/propositions/{id}/plans`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.type` | type string | 400 | 400 {"message":"productId has an invalid type."} | BE-01 | `productId` has an invalid type. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"productId must not be blank."} |  | `productId` must not be blank. |
| ✅ | `body.productVersion.missing` | required | 400 | 400 {"message":"productVersion is required."} |  | `productVersion` is required. |
| ✅ | `body.productVersion.null` | required | 400 | 400 {"message":"productVersion is required."} |  | `productVersion` is required. |
| ✅ | `body.productVersion.type` | type integer | 400 | 400 {"message":"productVersion has an invalid type."} | BE-01 | `productVersion` has an invalid type. |
| ✅ | `body.productVersion.below-min` | minimum 1 | 400 | 400 {"message":"productVersion must be at least 1."} |  | `productVersion` must be at least 1. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.costing.type` | type object | 400 | 400 {"message":"costing has an invalid type."} | BE-01 | `costing` has an invalid type. |
| ✅ | `body.pricing.type` | type object | 400 | 400 {"message":"pricing has an invalid type."} | BE-01 | `pricing` has an invalid type. |
| ✅ | `body.pricing.sellingPrice.missing` | required | 400 | 400 {"message":"pricing.sellingPrice is required."} |  | `pricing.sellingPrice` is required. |
| ✅ | `body.pricing.sellingPrice.null` | required | 400 | 400 {"message":"pricing.sellingPrice is required."} |  | `pricing.sellingPrice` is required. |
| ✅ | `body.pricing.sellingPrice.type` | type number | 400 | 400 {"message":"pricing.sellingPrice has an invalid type."} | BE-01 | `pricing.sellingPrice` has an invalid type. |
| ✅ | `body.pricing.sellingPrice.below-min` | minimum 0 | 400 | 400 {"message":"pricing.sellingPrice must be at least 0."} |  | `pricing.sellingPrice` must be at least 0. |
| ✅ | `body.regionIds.missing` | required | 400 | 400 {"message":"regionIds is required."} |  | `regionIds` is required. |
| ✅ | `body.regionIds.null` | required | 400 | 400 {"message":"regionIds is required."} |  | `regionIds` is required. |
| ✅ | `body.regionIds.type` | type array | 400 | 400 {"message":"regionIds has an invalid type."} | BE-01 | `regionIds` has an invalid type. |
| ✅ | `body.regionIds.no-items` | minItems 1 | 400 | 400 {"message":"regionIds must contain at least 1 item."} |  | `regionIds` must contain at least 1 item. |
| ✅ | `body.tenantIds.missing` | required | 400 | 400 {"message":"tenantIds is required."} |  | `tenantIds` is required. |
| ✅ | `body.tenantIds.null` | required | 400 | 400 {"message":"tenantIds is required."} |  | `tenantIds` is required. |
| ✅ | `body.tenantIds.type` | type array | 400 | 400 {"message":"tenantIds has an invalid type."} | BE-01 | `tenantIds` has an invalid type. |
| ✅ | `body.tenantIds.no-items` | minItems 1 | 400 | 400 {"message":"tenantIds must contain at least 1 item."} |  | `tenantIds` must contain at least 1 item. |
| ✅ | `rule.product-not-in-proposition` | plan product belongs to the proposition | 400 | 400 {"message":"The plan's product must belong to the proposition."} |  | The plan's product must belong to the proposition. |

## PLAN-DIRECTORY — `GET /api/v1/propositions/{id}/plans/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |

## PLAN-UPDATE — `PUT /api/v1/propositions/{id}/plans/{planId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `body.productId.missing` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.null` | required | 400 | 400 {"message":"productId is required."} |  | `productId` is required. |
| ✅ | `body.productId.type` | type string | 400 | 400 {"message":"productId has an invalid type."} | BE-01 | `productId` has an invalid type. |
| ✅ | `body.productId.empty` | minLength 1 | 400 | 400 {"message":"productId must not be blank."} |  | `productId` must not be blank. |
| ✅ | `body.productVersion.missing` | required | 400 | 400 {"message":"productVersion is required."} |  | `productVersion` is required. |
| ✅ | `body.productVersion.null` | required | 400 | 400 {"message":"productVersion is required."} |  | `productVersion` is required. |
| ✅ | `body.productVersion.type` | type integer | 400 | 400 {"message":"productVersion has an invalid type."} | BE-01 | `productVersion` has an invalid type. |
| ✅ | `body.productVersion.below-min` | minimum 1 | 400 | 400 {"message":"productVersion must be at least 1."} |  | `productVersion` must be at least 1. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} | BE-01 | `name` has an invalid type. |
| ✅ | `body.name.empty` | minLength 1 | 400 | 400 {"message":"name must not be blank."} |  | `name` must not be blank. |
| ✅ | `body.costing.type` | type object | 400 | 400 {"message":"costing has an invalid type."} | BE-01 | `costing` has an invalid type. |
| ✅ | `body.pricing.type` | type object | 400 | 400 {"message":"pricing has an invalid type."} | BE-01 | `pricing` has an invalid type. |
| ✅ | `body.pricing.sellingPrice.missing` | required | 400 | 400 {"message":"pricing.sellingPrice is required."} |  | `pricing.sellingPrice` is required. |
| ✅ | `body.pricing.sellingPrice.null` | required | 400 | 400 {"message":"pricing.sellingPrice is required."} |  | `pricing.sellingPrice` is required. |
| ✅ | `body.pricing.sellingPrice.type` | type number | 400 | 400 {"message":"pricing.sellingPrice has an invalid type."} | BE-01 | `pricing.sellingPrice` has an invalid type. |
| ✅ | `body.pricing.sellingPrice.below-min` | minimum 0 | 400 | 400 {"message":"pricing.sellingPrice must be at least 0."} |  | `pricing.sellingPrice` must be at least 0. |
| ✅ | `body.regionIds.missing` | required | 400 | 400 {"message":"regionIds is required."} |  | `regionIds` is required. |
| ✅ | `body.regionIds.null` | required | 400 | 400 {"message":"regionIds is required."} |  | `regionIds` is required. |
| ✅ | `body.regionIds.type` | type array | 400 | 400 {"message":"regionIds has an invalid type."} | BE-01 | `regionIds` has an invalid type. |
| ✅ | `body.regionIds.no-items` | minItems 1 | 400 | 400 {"message":"regionIds must contain at least 1 item."} |  | `regionIds` must contain at least 1 item. |
| ✅ | `body.tenantIds.missing` | required | 400 | 400 {"message":"tenantIds is required."} |  | `tenantIds` is required. |
| ✅ | `body.tenantIds.null` | required | 400 | 400 {"message":"tenantIds is required."} |  | `tenantIds` is required. |
| ✅ | `body.tenantIds.type` | type array | 400 | 400 {"message":"tenantIds has an invalid type."} | BE-01 | `tenantIds` has an invalid type. |
| ✅ | `body.tenantIds.no-items` | minItems 1 | 400 | 400 {"message":"tenantIds must contain at least 1 item."} |  | `tenantIds` must contain at least 1 item. |

## PLAN-DELETE — `DELETE /api/v1/propositions/{id}/plans/{planId}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |

## PLAN-SUBMIT — `POST /api/v1/propositions/{id}/plans/{planId}/submit`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `rule.submit-twice` | only a DRAFT plan can be submitted | 409 | 409 {"message":"This item has already been submitted."} |  | This item has already been submitted. |

## PLAN-APPROVE — `POST /api/v1/propositions/{id}/plans/{planId}/approve`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `rule.not-submitted` | only a PENDING_REVIEW plan can be approved | 409 | 409 {"message":"Only items pending approval can be approved or rejected."} |  | Only items pending approval can be approved or rejected. |

## PLAN-REJECT — `POST /api/v1/propositions/{id}/plans/{planId}/reject`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |
| ✅ | `body.reason.missing` | required | 400 | 400 {"message":"reason is required."} |  | `reason` is required. |
| ✅ | `body.reason.null` | required | 400 | 400 {"message":"reason is required."} |  | `reason` is required. |
| ✅ | `body.reason.type` | type string | 400 | 400 {"message":"reason has an invalid type."} | BE-01 | `reason` has an invalid type. |
| ✅ | `body.reason.empty` | minLength 1 | 400 | 400 {"message":"reason must not be blank."} |  | `reason` must not be blank. |

## PLAN-NEW-VERSION — `POST /api/v1/propositions/{id}/plans/{planId}/versions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 201 + schema | schema lệch:<br>type    $.definition.expectRevenue: expected number, got string "1000"<br>type    $.definition.expectMetrics[0].revenue: expected number, got string "1000"<br>missing $.definition.expectMetrics[0].tenantId: documented field absent<br>missing $.definition.expectMetrics[0].currency: documented field absent<br>type    $.definition.partnerMetrics[0].expectRevenue: expected number, got string "400"<br>type    $.definition.partnerMetrics[0].expectMetrics[0].revenue: expected number, got string "400"<br>… | DOC-02 SCHEMA | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.planId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"planId is not a valid ID."} | BE-02 | `planId` is not a valid ID. |
| ✅ | `path.planId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"expectedRevision is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.missing` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.null` | required | 400 | 400 {"message":"expectedRevision is required."} |  | `expectedRevision` is required. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} | BE-01 | `expectedRevision` has an invalid type. |
| ✅ | `body.expectedRevision.below-min` | minimum 0 | 400 | 400 {"message":"expectedRevision must be at least 0."} |  | `expectedRevision` must be at least 0. |

## ORC-CREATE — `POST /api/v1/propositions/{propositionId}/sale-orchestrators`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"propositionId is not a valid ID."} | BE-02 | `propositionId` is not a valid ID. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"name is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} |  | Request body is not valid JSON. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} |  | `name` has an invalid type. |
| ✅ | `body.name.too-long` | maxLength 200 | 400 | 400 {"message":"name must be at most 200 characters."} |  | `name` must be at most 200 characters. |
| ✅ | `body.planIds.missing` | required | 400 | 400 {"message":"planIds is required."} |  | `planIds` is required. |
| ✅ | `body.planIds.null` | required | 400 | 400 {"message":"planIds is required."} |  | `planIds` is required. |
| ✅ | `body.planIds.type` | type array | 400 | 400 {"message":"planIds has an invalid type."} |  | `planIds` has an invalid type. |
| ✅ | `body.planIds.too-many` | maxItems 500 | 400 | 400 {"message":"planIds must contain at most 500 items."} |  | `planIds` must contain at most 500 items. |
| ✅ | `rule.unknown-plan` | plans exist in the proposition | 400 | 400 {"message":"Plan not found in this proposition."} |  | Plan not found in this proposition. |
| ✅ | `rule.plan-already-orchestrated` | a plan belongs to one orchestrator | 400 | 400 {"message":"This plan already belongs to another Sale Orchestrator."} |  | This plan already belongs to another Sale Orchestrator. |

## ORC-GET — `GET /api/v1/propositions/{propositionId}/sale-orchestrators/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"propositionId is not a valid ID."} | BE-02 | `propositionId` is not a valid ID. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## ORC-DIRECTORY — `GET /api/v1/propositions/{propositionId}/sale-orchestrators/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"propositionId is not a valid ID."} | BE-02 | `propositionId` is not a valid ID. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |

## ORC-UPDATE — `PUT /api/v1/propositions/{propositionId}/sale-orchestrators/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `auth.forbidden.eco` | eco has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |
| ✅ | `path.propositionId.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"propositionId is not a valid ID."} | BE-02 | `propositionId` is not a valid ID. |
| ✅ | `path.propositionId.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"name is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} |  | Request body is not valid JSON. |
| ✅ | `body.expectedRevision.type` | type integer | 400 | 400 {"message":"expectedRevision has an invalid type."} |  | `expectedRevision` has an invalid type. |
| ✅ | `body.name.missing` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.null` | required | 400 | 400 {"message":"name is required."} |  | `name` is required. |
| ✅ | `body.name.type` | type string | 400 | 400 {"message":"name has an invalid type."} |  | `name` has an invalid type. |
| ✅ | `body.name.too-long` | maxLength 200 | 400 | 400 {"message":"name must be at most 200 characters."} |  | `name` must be at most 200 characters. |
| ✅ | `body.planIds.missing` | required | 400 | 400 {"message":"planIds is required."} |  | `planIds` is required. |
| ✅ | `body.planIds.null` | required | 400 | 400 {"message":"planIds is required."} |  | `planIds` is required. |
| ✅ | `body.planIds.type` | type array | 400 | 400 {"message":"planIds has an invalid type."} |  | `planIds` has an invalid type. |
| ✅ | `body.planIds.too-many` | maxItems 500 | 400 | 400 {"message":"planIds must contain at most 500 items."} |  | `planIds` must contain at most 500 items. |
| ✅ | `rule.stale-revision` | expectedRevision = current revision | 409 | 409 {"message":"The resource has changed; reload and try again."} |  | The resource has changed; reload and try again. |

## SALE-SUBMIT — `POST /api/v1/sales/transactions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 200 | đúng contract |  | — |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"transaction is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} |  | Request body is not valid JSON. |
| ✅ | `body.transaction.missing` | required | 400 | 400 {"message":"transaction is required."} |  | `transaction` is required. |
| ✅ | `body.transaction.null` | required | 400 | 400 {"message":"transaction is required."} |  | `transaction` is required. |
| ✅ | `body.transaction.type` | type object | 400 | 400 {"message":"transaction has an invalid type."} |  | `transaction` has an invalid type. |
| ✅ | `body.transaction.invoices.missing` | required | 400 | 400 {"message":"transaction.invoices is required."} |  | `transaction.invoices` is required. |
| ✅ | `body.transaction.invoices.null` | required | 400 | 400 {"message":"transaction.invoices is required."} |  | `transaction.invoices` is required. |
| ✅ | `body.transaction.invoices.type` | type array | 400 | 400 {"message":"transaction.invoices has an invalid type."} |  | `transaction.invoices` has an invalid type. |
| ✅ | `rule.no-invoices` | invoices: at least 1 | 400 | 400 {"message":"transaction.invoices must contain at least 1 item."} |  | `transaction.invoices` must contain at least 1 item. |
| ✅ | `rule.too-many-invoices` | invoices: at most 100 | 400 | 400 {"message":"transaction.invoices must contain at most 100 items."} |  | `transaction.invoices` must contain at most 100 items. |
| ✅ | `rule.invoice-null` | invoices[i] not null | 400 | 400 {"message":"transaction.invoices[0] is required."} |  | `transaction.invoices[0]` is required. |
| ✅ | `rule.no-items` | items: at least 1 | 400 | 400 {"message":"transaction.invoices[0].items must contain at least 1 item."} |  | `transaction.invoices[0].items` must contain at least 1 item. |
| ✅ | `rule.items-missing` | items required | 400 | 400 {"message":"transaction.invoices[0].items is required."} |  | `transaction.invoices[0].items` is required. |
| ✅ | `rule.item-null` | items[i] not null | 400 | 400 {"message":"transaction.invoices[0].items[0] is required."} |  | `transaction.invoices[0].items[0]` is required. |
| ✅ | `rule.invoiceHolder-type` | invoiceHolder is an object | 400 | 400 {"message":"transaction.invoices[0].invoiceHolder has an invalid type."} |  | `transaction.invoices[0].invoiceHolder` has an invalid type. |
| ✅ | `rule.planId-missing` | planId required | 400 | 400 {"message":"transaction.invoices[0].items[0].planId is required."} |  | `transaction.invoices[0].items[0].planId` is required. |
| ✅ | `rule.planId-blank` | planId not blank | 400 | 400 {"message":"transaction.invoices[0].items[0].planId must not be blank."} |  | `transaction.invoices[0].items[0].planId` must not be blank. |
| ✅ | `rule.planId-too-long` | planId ≤ 100 chars | 400 | 400 {"message":"transaction.invoices[0].items[0].planId must be at most 100 characters."} |  | `transaction.invoices[0].items[0].planId` must be at most 100 characters. |
| ✅ | `rule.planId-type` | planId is a string | 400 | 400 {"message":"transaction.invoices[0].items[0].planId has an invalid type."} |  | `transaction.invoices[0].items[0].planId` has an invalid type. |
| ✅ | `rule.quantity-missing` | quantity required | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity is required."} |  | `transaction.invoices[0].items[0].quantity` is required. |
| ✅ | `rule.quantity-zero` | quantity ≥ 1 | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity must be at least 1."} |  | `transaction.invoices[0].items[0].quantity` must be at least 1. |
| ✅ | `rule.quantity-negative` | quantity ≥ 1 | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity must be at least 1."} |  | `transaction.invoices[0].items[0].quantity` must be at least 1. |
| ✅ | `rule.quantity-too-large` | quantity ≤ 1000000 | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity must be at most 1000000."} |  | `transaction.invoices[0].items[0].quantity` must be at most 1000000. |
| ✅ | `rule.quantity-fraction` | quantity is a whole number | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity must be a whole number."} |  | `transaction.invoices[0].items[0].quantity` must be a whole number. |
| ✅ | `rule.quantity-type` | quantity is a number | 400 | 400 {"message":"transaction.invoices[0].items[0].quantity has an invalid type."} |  | `transaction.invoices[0].items[0].quantity` has an invalid type. |
| ✅ | `rule.actualPrice-negative` | actualPrice ≥ 0 | 400 | 400 {"message":"transaction.invoices[0].items[0].actualPrice must be at least 0."} |  | `transaction.invoices[0].items[0].actualPrice` must be at least 0. |
| ✅ | `rule.actualPrice-type` | actualPrice is a number | 400 | 400 {"message":"transaction.invoices[0].items[0].actualPrice has an invalid type."} |  | `transaction.invoices[0].items[0].actualPrice` has an invalid type. |

## SALE-CSV — `POST /api/v1/sales/transactions/csv`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `rule.no-file` | file part required | 400 | 400 {"message":"Parameter file is required."} |  | Parameter `file` is required. |
| ✅ | `rule.missing-column` | columns invoiceRef, planId, quantity required | 400 | 400 {"message":"CSV is missing a required column (invoiceRef, planId, quantity)."} |  | CSV is missing a required column (invoiceRef, planId, quantity). |
| ✅ | `rule.unknown-column` | only documented columns | 400 | 400 {"message":"CSV contains an unsupported column."} |  | CSV contains an unsupported column. |

## TRX-LIST — `GET /api/v1/transactions`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} |  | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} |  | Parameter `size` has an invalid format. |
| ✅ | `rule.negative-size` | size ≥ 1 | 400 | 400 {"message":"size must be at least 1."} |  | `size` must be at least 1. |

## TRX-GET — `GET /api/v1/transactions/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `rule.other-tenant` | invoice of another tenant is not visible | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## RCPT-EXTERNAL — `POST /api/v1/external/customer`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | DOC-03 STATUS | — |
| ❌ | `happy.extra-field` | undocumented request field is ignored | 200 |  | DOC-03 STATUS | — |
| ❌ | `body.malformed-json` | body is valid JSON | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Request body is not valid JSON. |
| ❌ | `rule.email-missing` | email required | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` is required. |
| ❌ | `rule.email-null` | email required | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` is required. |
| ❌ | `rule.email-blank` | email not blank | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` must not be blank. |
| ❌ | `rule.email-invalid` | email is an email address | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` must be a valid email address. |
| ❌ | `rule.email-too-long` | email ≤ 320 chars | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` must be at most 320 characters. |
| ❌ | `rule.email-type` | email is a string | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `email`: "Resource not found." | STATUS MSG-FIELD | `email` has an invalid type. |

## DSH-SUMMARY — `GET /api/v1/dashboard/summary`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.selection.planId: documented field absent<br>extra   $.selection.tenantId: undocumented field (null)<br>extra   $.selection.currency: undocumented field (string)<br>extra   $.selection.year: undocumented field (number)<br>extra   $.selection.period: undocumented field (string)<br>extra   $.selection.month: undocumented field (null)<br>… | DOC-03 SCHEMA | — |
| ❌ | `query.currency.missing` | required | 400 | 200 {"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":4,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":"100","expected":"1000","variance":"-<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body có trường ngoài contract: selection, tenantIds, metrics, lastUpdatedAt, timezone, notices<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` is required. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Parameter year has an invalid format."} |  | Parameter `year` has an invalid format. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Parameter month has an invalid format."} |  | Parameter `month` has an invalid format. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Parameter quarter has an invalid format."} |  | Parameter `quarter` has an invalid format. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Parameter propositionTotal has an invalid format."} |  | Parameter `propositionTotal` has an invalid format. |
| ❌ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 200 {"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":4,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":"100","expected":"1000","variance":"-<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body có trường ngoài contract: selection, tenantIds, metrics, lastUpdatedAt, timezone, notices<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` has an unsupported value. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"quarter must be between 1 and 4."} |  | `quarter` must be between 1 and 4. |
| ✅ | `rule.monthly-unsupported` | period MONTHLY is not supported | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## DSH-WIDGET — `GET /api/v1/dashboard/widget-data`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | DOC-03 STATUS | — |
| ❌ | `query.currency.missing` | required | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `currency`: "Resource not found." | STATUS MSG-FIELD | Parameter `currency` is required. |
| ❌ | `query.year.type` | type integer | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `year`: "Resource not found." | STATUS MSG-FIELD | Parameter `year` has an invalid format. |
| ❌ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `period`: "Resource not found." | STATUS MSG-FIELD | Parameter `period` has an unsupported value. |
| ❌ | `query.month.type` | type integer | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `month`: "Resource not found." | STATUS MSG-FIELD | Parameter `month` has an invalid format. |
| ❌ | `query.quarter.type` | type integer | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `quarter`: "Resource not found." | STATUS MSG-FIELD | Parameter `quarter` has an invalid format. |
| ❌ | `query.propositionTotal.type` | type boolean | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `propositionTotal`: "Resource not found." | STATUS MSG-FIELD | Parameter `propositionTotal` has an invalid format. |
| ❌ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Parameter `currency` has an unsupported value. |
| ❌ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | `quarter` must be between 1 and 4. |
| ❌ | `rule.monthly-unsupported` | period MONTHLY is not supported | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400 | STATUS | Parameter `period` has an unsupported value. |
| ❌ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 403 | STATUS | You do not have permission to perform this action. |

## DSH-TRENDS — `GET /api/v1/dashboard/trends`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $[0].selection.planId: documented field absent<br>extra   $[0].selection.tenantId: undocumented field (null)<br>extra   $[0].selection.currency: undocumented field (string)<br>extra   $[0].selection.year: undocumented field (number)<br>extra   $[0].selection.period: undocumented field (string)<br>extra   $[0].selection.month: undocumented field (null)<br>… | DOC-03 SCHEMA | — |
| ❌ | `query.currency.missing` | required | 400 | 200 [{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":1,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":null,"expected":null,"variance":null<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body không phải {"message": ...}: [{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":1,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":null,"expected":null,"variance":null<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` is required. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Parameter year has an invalid format."} |  | Parameter `year` has an invalid format. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Parameter month has an invalid format."} |  | Parameter `month` has an invalid format. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Parameter quarter has an invalid format."} |  | Parameter `quarter` has an invalid format. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Parameter propositionTotal has an invalid format."} |  | Parameter `propositionTotal` has an invalid format. |
| ❌ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 200 [{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":1,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":null,"expected":null,"variance":null<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body không phải {"message": ...}: [{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":1,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":null,"expected":null,"variance":null<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` has an unsupported value. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"quarter must be between 1 and 4."} |  | `quarter` must be between 1 and 4. |
| ✅ | `rule.monthly-unsupported` | period MONTHLY is not supported | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## DSH-COMPARISON — `GET /api/v1/dashboard/comparison`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema | schema lệch:<br>missing $.summary.selection.planId: documented field absent<br>extra   $.summary.selection.tenantId: undocumented field (null)<br>extra   $.summary.selection.currency: undocumented field (string)<br>extra   $.summary.selection.year: undocumented field (number)<br>extra   $.summary.selection.period: undocumented field (string)<br>extra   $.summary.selection.month: undocumented field (null)<br>… | DOC-03 SCHEMA | — |
| ❌ | `query.currency.missing` | required | 400 | 200 {"summary":{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":4,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":"100","expected":"1000","v<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body có trường ngoài contract: summary, byTenant, byProposition<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` is required. |
| ✅ | `query.year.type` | type integer | 400 | 400 {"message":"Parameter year has an invalid format."} |  | Parameter `year` has an invalid format. |
| ✅ | `query.period.enum` | enum [MONTHLY, QUARTERLY, YEARLY] | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `query.month.type` | type integer | 400 | 400 {"message":"Parameter month has an invalid format."} |  | Parameter `month` has an invalid format. |
| ✅ | `query.quarter.type` | type integer | 400 | 400 {"message":"Parameter quarter has an invalid format."} |  | Parameter `quarter` has an invalid format. |
| ✅ | `query.propositionTotal.type` | type boolean | 400 | 400 {"message":"Parameter propositionTotal has an invalid format."} |  | Parameter `propositionTotal` has an invalid format. |
| ❌ | `rule.unknown-currency` | currency is ISO 4217 and enabled | 400 | 200 {"summary":{"selection":{"tenantId":null,"propositionId":"6b34912dea586a13346c4e02","currency":"VND","year":2026,"period":"QUARTERLY","month":null,"quarter":4,"propositionTotal":false,"tenantIds":null},"tenantIds":["6b349128ea586a13346c4dee"],"metrics":{"revenue":{"actual":"100","expected":"1000","v<br>• [STATUS] trả 200, contract là 400<br>• [FORMAT] body có trường ngoài contract: summary, byTenant, byProposition<br>• [MSG-MISSING] thiếu message | STATUS FORMAT MSG-MISSING | Parameter `currency` has an unsupported value. |
| ✅ | `rule.quarter-out-of-range` | quarter 1..4 | 400 | 400 {"message":"quarter must be between 1 and 4."} |  | `quarter` must be between 1 and 4. |
| ✅ | `rule.monthly-unsupported` | period MONTHLY is not supported | 400 | 400 {"message":"Parameter period has an unsupported value."} |  | Parameter `period` has an unsupported value. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## DSH-FILTERS — `GET /api/v1/dashboard/filters`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## DSH-ACCESS — `GET /api/v1/dashboard/access`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `query.type.missing` | required | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `type`: "Resource not found." | STATUS MSG-FIELD | Parameter `type` is required. |
| ❌ | `query.type.enum` | enum [ALL_DASHBOARDS, BUSINESS_DASHBOARD, INVOICE_DASHBOARD, CUSTOMER_DASHBOARD, Dashboard_bills, Dashboard_Customer, Product] | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `type`: "Resource not found." | STATUS MSG-FIELD | Parameter `type` has an unsupported value. |

## DSH-INVOICES — `GET /api/v1/dashboard/invoices`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} |  | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} |  | Parameter `size` has an invalid format. |
| ✅ | `rule.tenant-out-of-scope` | tenantId inside the caller's scope | 403 | 403 {"message":"You do not have permission to perform this action."} |  | You do not have permission to perform this action. |

## DSH-INVOICE-GET — `GET /api/v1/dashboard/invoices/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## DSH-INVOICE-TENANTS — `GET /api/v1/dashboard/invoices/tenants`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## TEN-ROOT — `GET /api/v1/tenants/root`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |

## TEN-LOGIN-INFO — `GET /api/v1/tenants/login-info`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.domain.missing` | required | 400 | 400 {"message":"Parameter domain is required."} |  | Parameter `domain` is required. |
| ✅ | `rule.unknown-domain` | domain belongs to a tenant | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## TEN-DOMAIN — `GET /api/v1/tenants/domain-availability`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.domainUrl.missing` | required | 400 | 400 {"message":"Parameter domainUrl is required."} |  | Parameter `domainUrl` is required. |

## TEN-LIST — `GET /api/v1/tenants`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.tenantType.enum` | enum [STANDALONE, MASTER_TENANT, SUB_TENANT] | 400 | 400 {"message":"Parameter tenantType has an unsupported value."} | BE-03 | Parameter `tenantType` has an unsupported value. |

## TEN-DIRECTORY — `GET /api/v1/tenants/directory`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `query.page.type` | type integer | 400 | 400 {"message":"Parameter page has an invalid format."} | BE-03 | Parameter `page` has an invalid format. |
| ✅ | `query.size.type` | type integer | 400 | 400 {"message":"Parameter size has an invalid format."} | BE-03 | Parameter `size` has an invalid format. |
| ✅ | `query.includeRegional.type` | type boolean | 400 | 400 {"message":"Parameter includeRegional has an invalid format."} | BE-03 | Parameter `includeRegional` has an invalid format. |

## TEN-GET — `GET /api/v1/tenants/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |

## TEN-UPDATE — `PUT /api/v1/tenants/{id}`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 200 + schema | đúng contract |  | — |
| ✅ | `happy.extra-field` | undocumented request field is ignored | 200 | đúng contract |  | — |
| ✅ | `path.id.malformed` | ObjectId (24 hex) | 400 | 400 {"message":"id is not a valid ID."} | BE-02 | `id` is not a valid ID. |
| ✅ | `path.id.not-found` | resource exists | 404 | 404 {"message":"Resource not found."} |  | Resource not found. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"tenantName is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.tenantName.missing` | required | 400 | 400 {"message":"tenantName is required."} |  | `tenantName` is required. |
| ✅ | `body.tenantName.null` | required | 400 | 400 {"message":"tenantName is required."} |  | `tenantName` is required. |
| ✅ | `body.tenantName.type` | type string | 400 | 400 {"message":"tenantName has an invalid type."} | BE-01 | `tenantName` has an invalid type. |
| ✅ | `body.tenantName.empty` | minLength 1 | 400 | 400 {"message":"tenantName must not be blank."} |  | `tenantName` must not be blank. |
| ✅ | `body.contact.type` | type object | 400 | 400 {"message":"contact has an invalid type."} | BE-01 | `contact` has an invalid type. |
| ✅ | `body.contact.contactPartyName.missing` | required | 400 | 400 {"message":"contact.contactPartyName is required."} |  | `contact.contactPartyName` is required. |
| ✅ | `body.contact.contactPartyName.null` | required | 400 | 400 {"message":"contact.contactPartyName is required."} |  | `contact.contactPartyName` is required. |
| ✅ | `body.contact.contactPartyName.type` | type string | 400 | 400 {"message":"contact.contactPartyName has an invalid type."} | BE-01 | `contact.contactPartyName` has an invalid type. |
| ✅ | `body.contact.contactPartyName.empty` | minLength 1 | 400 | 400 {"message":"contact.contactPartyName must not be blank."} |  | `contact.contactPartyName` must not be blank. |
| ✅ | `body.contact.contactPartyLastName.missing` | required | 400 | 400 {"message":"contact.contactPartyLastName is required."} |  | `contact.contactPartyLastName` is required. |
| ✅ | `body.contact.contactPartyLastName.null` | required | 400 | 400 {"message":"contact.contactPartyLastName is required."} |  | `contact.contactPartyLastName` is required. |
| ✅ | `body.contact.contactPartyLastName.type` | type string | 400 | 400 {"message":"contact.contactPartyLastName has an invalid type."} | BE-01 | `contact.contactPartyLastName` has an invalid type. |
| ✅ | `body.contact.contactPartyLastName.empty` | minLength 1 | 400 | 400 {"message":"contact.contactPartyLastName must not be blank."} |  | `contact.contactPartyLastName` must not be blank. |

## TEN-ONBOARD — `POST /api/v1/tenants`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ✅ | `happy` | valid request | 201 + schema | đúng contract |  | — |
| ❌ | `doc.status` | OpenAPI documents 200 | 201 documented |  | DOC-01 STATUS | — |
| ✅ | `auth.forbidden.partner` | partner has no permission | 403 | 403 {"message":"You do not have permission to perform this action."} | SEC-03 | You do not have permission to perform this action. |
| ✅ | `body.empty` | required fields | 400 | 400 {"message":"contact is required."} |  | `<field> is required.` (first missing required field) |
| ✅ | `body.malformed-json` | body is valid JSON | 400 | 400 {"message":"Request body is not valid JSON."} | BE-01 | Request body is not valid JSON. |
| ✅ | `body.tenantName.missing` | required | 400 | 400 {"message":"tenantName is required."} |  | `tenantName` is required. |
| ✅ | `body.tenantName.null` | required | 400 | 400 {"message":"tenantName is required."} |  | `tenantName` is required. |
| ✅ | `body.tenantName.type` | type string | 400 | 400 {"message":"tenantName has an invalid type."} | BE-01 | `tenantName` has an invalid type. |
| ✅ | `body.tenantName.empty` | minLength 1 | 400 | 400 {"message":"tenantName must not be blank."} |  | `tenantName` must not be blank. |
| ✅ | `body.username.missing` | required | 400 | 400 {"message":"username is required."} |  | `username` is required. |
| ✅ | `body.username.null` | required | 400 | 400 {"message":"username is required."} |  | `username` is required. |
| ✅ | `body.username.type` | type string | 400 | 400 {"message":"username has an invalid type."} | BE-01 | `username` has an invalid type. |
| ✅ | `body.username.empty` | minLength 1 | 400 | 400 {"message":"username must not be blank."} |  | `username` must not be blank. |
| ✅ | `body.username.pattern` | pattern \S+ | 400 | 400 {"message":"username has an invalid format."} |  | `username` has an invalid format. |
| ✅ | `body.email.missing` | required | 400 | 400 {"message":"email is required."} |  | `email` is required. |
| ✅ | `body.email.null` | required | 400 | 400 {"message":"email is required."} |  | `email` is required. |
| ✅ | `body.email.type` | type string | 400 | 400 {"message":"email has an invalid type."} | BE-01 | `email` has an invalid type. |
| ✅ | `body.email.empty` | minLength 1 | 400 | 400 {"message":"email must not be blank."} |  | `email` must not be blank. |
| ✅ | `body.email.email` | format email | 400 | 400 {"message":"email must be a valid email address."} |  | `email` must be a valid email address. |
| ✅ | `body.firstName.type` | type string | 400 | 400 {"message":"firstName has an invalid type."} | BE-01 | `firstName` has an invalid type. |
| ✅ | `body.lastName.type` | type string | 400 | 400 {"message":"lastName has an invalid type."} | BE-01 | `lastName` has an invalid type. |
| ✅ | `body.domainUrl.type` | type string | 400 | 400 {"message":"domainUrl has an invalid type."} | BE-01 | `domainUrl` has an invalid type. |
| ✅ | `body.tenantType.type` | type string | 400 | 400 {"message":"tenantType has an invalid type."} | BE-01 | `tenantType` has an invalid type. |
| ✅ | `body.tenantType.enum` | enum [STANDALONE, MASTER_TENANT, SUB_TENANT] | 400 | 400 {"message":"tenantType has an unsupported value."} | BE-01 | `tenantType` has an unsupported value. |
| ✅ | `body.partnerTypeCode.missing` | required | 400 | 400 {"message":"partnerTypeCode is required."} |  | `partnerTypeCode` is required. |
| ✅ | `body.partnerTypeCode.null` | required | 400 | 400 {"message":"partnerTypeCode is required."} |  | `partnerTypeCode` is required. |
| ✅ | `body.partnerTypeCode.type` | type string | 400 | 400 {"message":"partnerTypeCode has an invalid type."} | BE-01 | `partnerTypeCode` has an invalid type. |
| ✅ | `body.partnerTypeCode.enum` | enum [ECO, ENTERPRISE, REGIONAL_ENTERPRISE, ECOSYSTEM_PARTNER, BRAND] | 400 | 400 {"message":"partnerTypeCode has an unsupported value."} | BE-01 | `partnerTypeCode` has an unsupported value. |
| ✅ | `body.partyRelationships.type` | type array | 400 | 400 {"message":"partyRelationships has an invalid type."} | BE-01 | `partyRelationships` has an invalid type. |
| ✅ | `body.partyRelationships[0].toTenantId.missing` | required | 400 | 400 {"message":"partyRelationships[0].toTenantId is required."} |  | `partyRelationships[0].toTenantId` is required. |
| ✅ | `body.partyRelationships[0].toTenantId.null` | required | 400 | 400 {"message":"partyRelationships[0].toTenantId is required."} |  | `partyRelationships[0].toTenantId` is required. |
| ✅ | `body.partyRelationships[0].toTenantId.type` | type string | 400 | 400 {"message":"partyRelationships[0].toTenantId has an invalid type."} | BE-01 | `partyRelationships[0].toTenantId` has an invalid type. |
| ✅ | `body.partyRelationships[0].toTenantId.empty` | minLength 1 | 400 | 400 {"message":"partyRelationships[0].toTenantId must not be blank."} |  | `partyRelationships[0].toTenantId` must not be blank. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.missing` | required | 400 | 400 {"message":"partyRelationships[0].relationshipTypeCode is required."} |  | `partyRelationships[0].relationshipTypeCode` is required. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.null` | required | 400 | 400 {"message":"partyRelationships[0].relationshipTypeCode is required."} |  | `partyRelationships[0].relationshipTypeCode` is required. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.type` | type string | 400 | 400 {"message":"partyRelationships[0].relationshipTypeCode has an invalid type."} | BE-01 | `partyRelationships[0].relationshipTypeCode` has an invalid type. |
| ✅ | `body.partyRelationships[0].relationshipTypeCode.enum` | enum [TENANT, ENTERPRISE, MASTER_TENANT, SUB_TENANT, BELONGTO, OWN] | 400 | 400 {"message":"partyRelationships[0].relationshipTypeCode has an unsupported value."} | BE-01 | `partyRelationships[0].relationshipTypeCode` has an unsupported value. |
| ✅ | `body.contact.missing` | required | 400 | 400 {"message":"contact is required."} |  | `contact` is required. |
| ✅ | `body.contact.null` | required | 400 | 400 {"message":"contact is required."} |  | `contact` is required. |
| ✅ | `body.contact.type` | type object | 400 | 400 {"message":"contact has an invalid type."} | BE-01 | `contact` has an invalid type. |
| ✅ | `body.contact.contactPartyName.missing` | required | 400 | 400 {"message":"contact.contactPartyName is required."} |  | `contact.contactPartyName` is required. |
| ✅ | `body.contact.contactPartyName.null` | required | 400 | 400 {"message":"contact.contactPartyName is required."} |  | `contact.contactPartyName` is required. |
| ✅ | `body.contact.contactPartyName.type` | type string | 400 | 400 {"message":"contact.contactPartyName has an invalid type."} | BE-01 | `contact.contactPartyName` has an invalid type. |
| ✅ | `body.contact.contactPartyName.empty` | minLength 1 | 400 | 400 {"message":"contact.contactPartyName must not be blank."} |  | `contact.contactPartyName` must not be blank. |
| ✅ | `body.contact.contactPartyLastName.missing` | required | 400 | 400 {"message":"contact.contactPartyLastName is required."} |  | `contact.contactPartyLastName` is required. |
| ✅ | `body.contact.contactPartyLastName.null` | required | 400 | 400 {"message":"contact.contactPartyLastName is required."} |  | `contact.contactPartyLastName` is required. |
| ✅ | `body.contact.contactPartyLastName.type` | type string | 400 | 400 {"message":"contact.contactPartyLastName has an invalid type."} | BE-01 | `contact.contactPartyLastName` has an invalid type. |
| ✅ | `body.contact.contactPartyLastName.empty` | minLength 1 | 400 | 400 {"message":"contact.contactPartyLastName must not be blank."} |  | `contact.contactPartyLastName` must not be blank. |
| ✅ | `rule.domain-taken` | domainUrl not used by another tenant | 409 | 409 {"message":"This domain is already in use."} |  | This domain is already in use. |

## ENT-LIST — `GET /api/v1/enterprises`

| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |
|---|---|---|---|---|---|---|
| ❌ | `happy` | valid request | 200 + schema |  | STATUS | — |
| ❌ | `query.enterpriseCategoryCode.enum` | enum [ECO, ENTERPRISE, REGIONAL_ENTERPRISE, ECOSYSTEM_PARTNER, BRAND] | 400 | 404 {"message":"Resource not found."}<br>• [STATUS] trả 404, contract là 400<br>• [MSG-FIELD] message không nêu trường `enterpriseCategoryCode`: "Resource not found." | BE-03 STATUS MSG-FIELD | Parameter `enterpriseCategoryCode` has an unsupported value. |
