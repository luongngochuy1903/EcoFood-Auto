// Builds tests/contract/CASES.md from a Playwright JSON report of the contract project:
//   node tests/contract/cases.mjs [test-results/report.json]
// Every row is one generated case: what it checks, the expected status, what the backend answered in that run,
// the known backend issue (lib/known-issues.ts) and a suggested user-facing notification for the frontend team.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const reportFile = process.argv[2] ?? join(here, "..", "..", "test-results", "report.json");
const report = JSON.parse(readFileSync(reportFile, "utf8"));

const rows = [];
(function walk(suite) {
  for (const child of suite.suites ?? []) walk(child);
  for (const spec of suite.specs ?? []) for (const t of spec.tests) {
    if (t.projectName !== "contract") continue;
    const result = t.results.at(-1) ?? {};
    const notes = [...(t.annotations ?? []), ...(result.annotations ?? [])];
    const get = type => notes.find(a => a.type === type)?.description;
    const meta = get("case") ? JSON.parse(get("case")) : null;
    rows.push({ title: spec.title, meta, response: get("response"), violations: get("violations"), issue: get("issue"),
      skip: notes.find(a => a.type === "skip")?.description, status: t.status, outcome: result.status });
  }
})(report);

// ---------------------------------------------------------------- suggested notifications (Vietnamese UI copy)

const label = field => field ? "`" + field + "`" : "";
const num = rule => rule?.match(/-?\d+(\.\d+)?/)?.[0];
const NOTIFY = {
  "happy": () => "—", "extra-field": () => "—", "doc-status": () => "—",
  "no-token": () => "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  "forged-token": () => "Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
  "forbidden": () => "Bạn không có quyền thực hiện thao tác này.",
  "malformed-id": m => `Mã ${label(m.field)} không hợp lệ.`,
  "not-found": () => "Không tìm thấy dữ liệu (có thể đã bị xóa hoặc bạn không có quyền xem).",
  "query-missing": m => `Thiếu tham số ${label(m.field)}.`,
  "query-type": m => `Tham số ${label(m.field)} không đúng định dạng.`,
  "query-enum": m => `Giá trị ${label(m.field)} không hợp lệ.`,
  "query-below-min": m => `${label(m.field)} phải ≥ ${num(m.rule)}.`,
  "empty-body": () => "Vui lòng nhập đầy đủ các trường bắt buộc.",
  "malformed-json": () => "Dữ liệu gửi lên không hợp lệ. Vui lòng thử lại.",
  "content-type": () => "Định dạng dữ liệu gửi lên không được hỗ trợ.",
  "missing": m => `Vui lòng nhập ${label(m.field)}.`,
  "null": m => `Vui lòng nhập ${label(m.field)}.`,
  "type": m => `${label(m.field)} không đúng kiểu dữ liệu.`,
  "empty": m => `${label(m.field)} không được để trống.`,
  "too-long": m => `${label(m.field)} tối đa ${num(m.rule)} ký tự.`,
  "below-min": m => `${label(m.field)} phải ≥ ${num(m.rule)}.`,
  "above-max": m => `${label(m.field)} phải ≤ ${num(m.rule)}.`,
  "pattern": m => `${label(m.field)} không đúng định dạng (không chứa khoảng trắng/ký tự đặc biệt).`,
  "email": () => "Email không hợp lệ.",
  "date-time": m => `${label(m.field)} không phải ngày giờ hợp lệ.`,
  "no-items": m => `Chọn ít nhất 1 mục cho ${label(m.field)}.`,
  "too-many": m => `${label(m.field)} tối đa ${num(m.rule)} mục.`,
  "enum": m => `${label(m.field)} không hợp lệ (chọn trong danh sách).`,
};
const RULE_NOTIFY = {
  "rule.stale-revision": "Dữ liệu vừa được người khác cập nhật. Vui lòng tải lại trang rồi thử lại.",
  "rule.submit-twice": "Mục này đã được gửi duyệt rồi.",
  "rule.not-submitted": "Chỉ duyệt được mục đang chờ duyệt.",
  "rule.not-approved": "Chỉ tạo phiên bản mới từ sản phẩm đã được duyệt.",
  "rule.not-validated": "Cần kiểm tra (validate) catalog trước khi publish.",
  "rule.unknown-version": "Phiên bản không tồn tại.",
  "rule.version-not-a-number": "Phiên bản không hợp lệ.",
  "rule.unknown-product": "Sản phẩm không tồn tại hoặc không thuộc doanh nghiệp.",
  "rule.profit-share-over-100": "Tổng tỷ lệ chia lợi nhuận phải bằng 100%.",
  "rule.product-not-in-proposition": "Sản phẩm của kế hoạch phải thuộc đề xuất (proposition).",
  "rule.unknown-plan": "Kế hoạch không tồn tại trong đề xuất.",
  "rule.plan-already-orchestrated": "Kế hoạch này đã thuộc một Sale Orchestrator khác.",
  "rule.no-invoices": "Giao dịch phải có ít nhất 1 hóa đơn.",
  "rule.no-items": "Mỗi hóa đơn phải có ít nhất 1 dòng hàng.",
  "rule.no-file": "Vui lòng chọn tệp để tải lên.",
  "rule.missing-column": "Tệp CSV thiếu cột bắt buộc (invoiceRef, planId, quantity).",
  "rule.unknown-column": "Tệp CSV có cột không được hỗ trợ.",
  "rule.negative-size": "Số dòng mỗi trang không hợp lệ.",
  "rule.size-too-large": "Số dòng mỗi trang tối đa 100.",
  "rule.other-tenant": "Không tìm thấy dữ liệu trong tenant hiện tại.",
  "rule.requestId-required": "Thiếu mã yêu cầu. Vui lòng thử lại.",
  "rule.unknown-currency": "Loại tiền tệ không hợp lệ.",
  "rule.quarter-out-of-range": "Quý phải từ 1 đến 4.",
  "rule.month-out-of-range": "Tháng phải từ 1 đến 12.",
  "rule.tenant-out-of-scope": "Bạn không có quyền xem dữ liệu của tenant này.",
  "rule.unknown-domain": "Không tìm thấy tenant cho tên miền này.",
  "rule.domain-taken": "Tên miền đã được sử dụng.",
  "rule.unknown-actor": "Loại vai trò không hợp lệ.",
  "rule.unknown-permission": "Quyền không tồn tại.",
  "rule.entity-out-of-scope": "Đơn vị kinh doanh nằm ngoài phạm vi quản lý của bạn.",
  "rule.user-not-in-tenant": "Người dùng phải thuộc tenant đã chọn (hoặc tenant cha).",
  "rule.limited-dashboard": "Dashboard chỉ hỗ trợ quyền Full Access.",
  "rule.unknown-event": "Loại sự kiện không hợp lệ.",
  "rule.api-key-format": "API key chỉ gồm chữ thường, số, dấu gạch ngang (3–60 ký tự, bắt đầu bằng chữ).",
  "rule.max-page-size-required": "Vui lòng nhập số dòng tối đa mỗi trang (1–100).",
  "rule.not-a-keycloak-token": "Đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
  "rule.invalid-token": "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  "rule.access-token-as-refresh": "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  "rule.not-a-member": "Bạn không thuộc tenant này.",
  "rule.accessToken-required": "Đăng nhập không hợp lệ. Vui lòng đăng nhập lại.",
  "rule.unknown-tenant": "Tenant không tồn tại.",
  "rule.unknown-token": "Liên kết hóa đơn không hợp lệ hoặc đã hết hạn.",
};
const notify = m => m.kind === "rule" ? (RULE_NOTIFY[m.key] ?? "") : (NOTIFY[m.kind]?.(m) ?? "");

// ---------------------------------------------------------------- render

const cell = text => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
const outcome = r => r.status === "skipped" ? `bỏ qua: ${r.skip ?? ""}`
  : r.meta?.kind === "happy" || r.meta?.kind === "extra-field"
    ? (r.violations ? `schema lệch:<br>${r.violations.split("\n").slice(0, 6).join("<br>")}${r.violations.split("\n").length > 6 ? "<br>…" : ""}` : r.outcome === "passed" ? "đúng contract" : "")
    : r.response ?? (r.meta?.kind === "doc-status" ? "" : "");
const verdict = r => r.status === "skipped" ? "⏭" : r.status === "expected" ? (r.issue ? "⚠️" : "✅") : "❌";

const byEndpoint = new Map();
for (const r of rows.filter(r => r.meta)) {
  const id = r.title.split(" ")[0];
  if (!byEndpoint.has(id)) byEndpoint.set(id, { endpoint: r.meta.endpoint, rows: [] });
  byEndpoint.get(id).rows.push(r);
}
const conventions = rows.filter(r => !r.meta && r.title.startsWith("CONV"));
const count = f => rows.filter(f).length;

const issues = JSON.parse(readFileSync(join(here, "lib", "known-issues.json"), "utf8"))
  .map(i => ({ ...i, count: rows.filter(r => r.issue?.startsWith(i.code + " ")).length }));

let md = `# Contract test API backend — danh sách case

> File sinh tự động bởi \`node tests/contract/cases.mjs\` từ kết quả chạy gần nhất (${new Date(report.stats?.startTime ?? Date.now()).toISOString().slice(0, 16).replace("T", " ")} UTC). Đừng sửa tay: sửa khai báo trong \`*.contract.spec.ts\` rồi chạy lại.

Contract = tài liệu OpenAPI của backend (\`tests/contract/openapi.json\`). Mỗi endpoint được kiểm tra:

- **Happy**: request hợp lệ → đúng status, \`Content-Type: application/json\`, có \`X-Request-Id\`, body khớp schema (đủ trường đã khai báo, không thừa trường, đúng kiểu/enum/định dạng ngày giờ).
- **Unhappy** (mỗi case chỉ sai đúng 1 chỗ, còn lại hợp lệ): thiếu trường bắt buộc, null, sai kiểu, chuỗi rỗng, quá dài, nhỏ/lớn hơn giới hạn, sai pattern, sai email, sai ngày giờ, mảng rỗng/quá nhiều phần tử, enum lạ, body rỗng, JSON hỏng, sai Content-Type, query thiếu/sai kiểu/enum lạ, ID sai định dạng, ID không tồn tại, không token, token giả, sai vai trò, và các quy tắc nghiệp vụ (\`rule.*\`).
- Mọi lỗi phải đúng format \`{"message": "<chuỗi khác rỗng>"}\` (không thêm trường khác).

Tổng: **${count(r => r.meta)}** case trên **${byEndpoint.size}** endpoint — ✅ ${count(r => r.meta && r.status === "expected" && !r.issue)} đúng contract · ⚠️ ${count(r => r.issue)} lệch contract (lỗi backend đã biết, chạy dạng \`test.fail\`) · ⏭ ${count(r => r.status === "skipped")} bỏ qua · ❌ ${count(r => r.status === "unexpected" || r.status === "flaky")} lỗi mới.

Cột **Thông báo cần thêm** là gợi ý câu hiển thị cho người dùng; nhóm FE/BE quyết định câu cuối cùng.

## Lỗi backend đã biết

| Mã | Lỗi | Chi tiết | Số case |
|---|---|---|---|
${issues.map(i => `| ${i.code} | ${cell(i.title)} | ${cell(i.detail)} | ${i.count} |`).join("\n")}

## Quy ước chung

| Case | Kết quả |
|---|---|
${conventions.map(r => `| ${cell(r.title)} | ${r.status === "expected" ? "✅" : "❌"} |`).join("\n")}
`;

for (const [id, { endpoint, rows: list }] of byEndpoint) {
  md += `\n## ${id} — \`${endpoint}\`\n\n| | Case | Kiểm tra | Kỳ vọng | Backend hiện tại | Lỗi | Thông báo cần thêm |\n|---|---|---|---|---|---|---|\n`;
  for (const r of list)
    md += `| ${verdict(r)} | \`${r.meta.key}\` | ${cell(r.meta.rule)} | ${cell(r.meta.expected)} | ${cell(outcome(r))} | ${cell(r.issue?.split(" ")[0] ?? "")} | ${cell(notify(r.meta))} |\n`;
}

writeFileSync(join(here, "CASES.md"), md);
console.log(`CASES.md: ${count(r => r.meta)} cases, ${byEndpoint.size} endpoints`);
