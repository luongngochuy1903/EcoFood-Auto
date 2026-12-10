// Builds tests/contract/CASES.md from a Playwright JSON report of the contract project:
//   node tests/contract/cases.mjs [test-results/report.json]
// Every row is one generated case: what it checks, the expected status, what the backend answered in that run,
// the known backend issue (lib/known-issues.json) and the expected English error message.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const reportFile = process.argv[2] ?? join(here, "..", "..", "test-results", "report.json");
const report = JSON.parse(readFileSync(reportFile, "utf8"));

// Labels come from lib/known-issues.json at generation time, so editing that file is enough (no rerun needed).
const KNOWN = new Map(JSON.parse(readFileSync(join(here, "lib", "known-issues.json"), "utf8"))
  .flatMap(i => i.cases.map(c => [c, `${i.code} ${i.title}`])));
const rows = [];
(function walk(suite) {
  for (const child of suite.suites ?? []) walk(child);
  for (const spec of suite.specs ?? []) for (const t of spec.tests) {
    if (t.projectName !== "contract") continue;
    const result = t.results.at(-1) ?? {};
    const notes = [...(t.annotations ?? []), ...(result.annotations ?? [])];
    const get = type => notes.find(a => a.type === type)?.description;
    const meta = get("case") ? JSON.parse(get("case")) : null;
    rows.push({ title: spec.title, meta, response: get("response"), violations: get("violations"), problems: get("problems"), issue: meta ? KNOWN.get(`${spec.title.split(" ")[0]} ${meta.key}`) : get("issue"),
      skip: notes.find(a => a.type === "skip")?.description, status: t.status, outcome: result.status });
  }
})(report);

// ---------------------------------------------------------------- expected error messages (English, as the backend returns them)

const label = field => field ? "`" + field + "`" : "";
const num = rule => rule?.match(/-?\d+(\.\d+)?/)?.[0];
const EXPECT = {
  "happy": () => "—", "extra-field": () => "—", "doc-status": () => "—",
  "forbidden": () => "You do not have permission to perform this action.",
  "malformed-id": m => `${label(m.field)} is not a valid ID.`,
  "not-found": () => "Resource not found.",
  "query-missing": m => `Parameter ${label(m.field)} is required.`,
  "query-type": m => `Parameter ${label(m.field)} has an invalid format.`,
  "query-enum": m => `Parameter ${label(m.field)} has an unsupported value.`,
  "query-below-min": m => `${label(m.field)} must be at least ${num(m.rule)}.`,
  "query-date-time": m => `Parameter ${label(m.field)} must be a valid date-time.`,
  "path-type": m => `Parameter ${label(m.field)} must be a number.`,
  "empty-body": () => "`<field> is required.` (first missing required field)",
  "malformed-json": () => "Request body is not valid JSON.",
  "missing": m => `${label(m.field)} is required.`,
  "null": m => `${label(m.field)} is required.`,
  "type": m => `${label(m.field)} has an invalid type.`,
  "empty": m => `${label(m.field)} must not be blank.`,
  "too-long": m => `${label(m.field)} must be at most ${num(m.rule)} characters.`,
  "below-min": m => `${label(m.field)} must be at least ${num(m.rule)}.`,
  "above-max": m => `${label(m.field)} must be at most ${num(m.rule)}.`,
  "pattern": m => `${label(m.field)} has an invalid format.`,
  "email": m => `${label(m.field)} must be a valid email address.`,
  "date-time": m => `${label(m.field)} must be a valid date-time.`,
  "no-items": m => `${label(m.field)} must contain at least 1 item.`,
  "too-many": m => `${label(m.field)} must contain at most ${num(m.rule)} items.`,
  "enum": m => `${label(m.field)} has an unsupported value.`,
};
const RULE_EXPECT = {
  "rule.stale-revision": "The resource has changed; reload and try again.",
  "rule.submit-twice": "This item has already been submitted.",
  "rule.not-submitted": "Only items pending approval can be approved or rejected.",
  "rule.not-approved": "A new version can only be created from an approved product.",
  "rule.unknown-version": "Resource not found.",
  "rule.unknown-product": "Resource not found.",
  "rule.profit-share-over-100": "Profit shares must add up to 100%.",
  "rule.product-not-in-proposition": "The plan's product must belong to the proposition.",
  "rule.unknown-plan": "Plan not found in this proposition.",
  "rule.plan-already-orchestrated": "This plan already belongs to another Sale Orchestrator.",
  "rule.no-invoices": "`transaction.invoices` must contain at least 1 item.",
  "rule.no-items": "`transaction.invoices[0].items` must contain at least 1 item.",
  "rule.too-many-invoices": "`transaction.invoices` must contain at most 100 items.",
  "rule.invoice-null": "`transaction.invoices[0]` is required.",
  "rule.items-missing": "`transaction.invoices[0].items` is required.",
  "rule.item-null": "`transaction.invoices[0].items[0]` is required.",
  "rule.invoiceHolder-type": "`transaction.invoices[0].invoiceHolder` has an invalid type.",
  "rule.planId-missing": "`transaction.invoices[0].items[0].planId` is required.",
  "rule.planId-blank": "`transaction.invoices[0].items[0].planId` must not be blank.",
  "rule.planId-too-long": "`transaction.invoices[0].items[0].planId` must be at most 100 characters.",
  "rule.planId-type": "`transaction.invoices[0].items[0].planId` has an invalid type.",
  "rule.quantity-missing": "`transaction.invoices[0].items[0].quantity` is required.",
  "rule.quantity-zero": "`transaction.invoices[0].items[0].quantity` must be at least 1.",
  "rule.quantity-negative": "`transaction.invoices[0].items[0].quantity` must be at least 1.",
  "rule.quantity-too-large": "`transaction.invoices[0].items[0].quantity` must be at most 1000000.",
  "rule.quantity-fraction": "`transaction.invoices[0].items[0].quantity` must be a whole number.",
  "rule.quantity-type": "`transaction.invoices[0].items[0].quantity` has an invalid type.",
  "rule.actualPrice-negative": "`transaction.invoices[0].items[0].actualPrice` must be at least 0.",
  "rule.actualPrice-type": "`transaction.invoices[0].items[0].actualPrice` has an invalid type.",
  "rule.email-missing": "`email` is required.",
  "rule.email-null": "`email` is required.",
  "rule.email-blank": "`email` must not be blank.",
  "rule.email-invalid": "`email` must be a valid email address.",
  "rule.email-too-long": "`email` must be at most 320 characters.",
  "rule.email-type": "`email` has an invalid type.",
  "rule.no-file": "Parameter `file` is required.",
  "rule.missing-column": "CSV is missing a required column (invoiceRef, planId, quantity).",
  "rule.unknown-column": "CSV contains an unsupported column.",
  "rule.negative-size": "`size` must be at least 1.",
  "rule.size-too-large": "`size` must be at most 100.",
  "rule.other-tenant": "Resource not found.",
  "rule.unknown-currency": "Parameter `currency` has an unsupported value.",
  "rule.quarter-out-of-range": "`quarter` must be between 1 and 4.",
  "rule.monthly-unsupported": "Parameter `period` has an unsupported value.",
  "rule.tenant-out-of-scope": "You do not have permission to perform this action.",
  "rule.unknown-domain": "Resource not found.",
  "rule.domain-taken": "This domain is already in use.",
  "rule.unknown-actor": "Parameter `actor` has an unsupported value.",
  "rule.unknown-permission": "Resource not found.",
  "rule.entity-out-of-scope": "You do not have permission to perform this action.",
  "rule.user-not-in-tenant": "The user must belong to the selected tenant (or its parent).",
  "rule.limited-dashboard": "Dashboards only support Full Access.",
  "rule.unknown-event": "`eventType` has an unsupported value.",
  "rule.not-a-member": "You are not a member of this tenant.",
  "rule.accessToken-required": "`accessToken` is required.",
  "rule.unknown-tenant": "Resource not found.",
  "rule.unknown-token": "Resource not found.",
  "rule.unknown-action": "`action` has an unsupported value.",
};
const expectOf = m => m.kind === "rule" ? (RULE_EXPECT[m.key] ?? "") : (EXPECT[m.kind]?.(m) ?? "");

// ---------------------------------------------------------------- render

const cell = text => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
const outcome = r => r.status === "skipped" ? `bỏ qua: ${r.skip ?? ""}`
  : r.meta?.kind === "happy" || r.meta?.kind === "extra-field"
    ? (r.violations ? `schema lệch:<br>${r.violations.split("\n").slice(0, 6).join("<br>")}${r.violations.split("\n").length > 6 ? "<br>…" : ""}` : r.outcome === "passed" ? "đúng contract" : "")
    : [r.response, r.problems?.split("\n").map(p => "• " + p).join("\n")].filter(Boolean).join("\n");
const verdict = r => r.status === "skipped" ? "⏭" : r.status === "expected" ? "✅" : "❌";
const failed = r => r.status === "unexpected" || r.status === "flaky";
/** Categories of a failed case: [STATUS], [MSG-GENERIC], ... from the rejection check, SCHEMA for happy-case body drift. */
const categories = r => !failed(r) ? [] : [...new Set([
  ...(r.problems?.match(/\[[A-Z-]+\]/g) ?? []).map(c => c.slice(1, -1)),
  ...(r.violations ? ["SCHEMA"] : []),
])].concat(!r.problems && !r.violations ? ["STATUS"] : []);
const CATEGORY = {
  "STATUS": "Status code khác contract (vd 500 thay vì 400, 404 thay vì 400, 2xx thay vì 403)",
  "FORMAT": "Body lỗi không đúng dạng {\"message\"} / thiếu X-Request-Id / không phải JSON",
  "MSG-MISSING": "Không có message",
  "MSG-GENERIC": "Message chung chung, không nói rõ lỗi (\"Invalid request content.\", \"An unexpected error occurred\"…)",
  "MSG-TECH": "Message lộ lỗi kỹ thuật (vd \"state should be: hexString has 24 characters\")",
  "MSG-FIELD": "Case sai 1 trường/tham số nhưng message không nêu tên trường đó",
  "SCHEMA": "Response thành công lệch schema OpenAPI (thiếu/thừa trường, sai kiểu)",
};

const byEndpoint = new Map();
for (const r of rows.filter(r => r.meta)) {
  const id = r.title.split(" ")[0];
  if (!byEndpoint.has(id)) byEndpoint.set(id, { endpoint: r.meta.endpoint, rows: [] });
  byEndpoint.get(id).rows.push(r);
}
const conventions = rows.filter(r => !r.meta && r.title.startsWith("CONV"));
const count = f => rows.filter(f).length;

const issues = JSON.parse(readFileSync(join(here, "lib", "known-issues.json"), "utf8"))
  .map(i => ({ ...i, count: rows.filter(r => failed(r) && r.issue?.startsWith(i.code + " ")).length }));
const byCategory = Object.entries(CATEGORY).map(([code, text]) => ({ code, text, count: rows.filter(r => categories(r).includes(code)).length }));

let md = `# Contract test API backend — danh sách case

> File sinh tự động bởi \`node tests/contract/cases.mjs\` từ kết quả chạy gần nhất (${new Date(report.stats?.startTime ?? Date.now()).toISOString().slice(0, 16).replace("T", " ")} UTC). Đừng sửa tay: sửa khai báo trong \`*.contract.spec.ts\` rồi chạy lại.

Contract = tài liệu OpenAPI của backend (\`tests/contract/openapi.json\`). Phạm vi: các API backend mà FE gọi, cộng \`POST /api/v1/sales/transactions\` và \`POST /api/v1/external/customer\` (\`lib/scope.ts\`). Mỗi endpoint được kiểm tra:

- **Happy**: request hợp lệ → đúng status, \`Content-Type: application/json\`, có \`X-Request-Id\`, body khớp schema (đủ trường đã khai báo, không thừa trường, đúng kiểu/enum/định dạng ngày giờ).
- **Unhappy** (mỗi case chỉ sai đúng 1 chỗ, còn lại hợp lệ): thiếu trường bắt buộc, null, sai kiểu, chuỗi rỗng, quá dài, nhỏ/lớn hơn giới hạn, sai pattern, sai email, sai ngày giờ, mảng rỗng/quá nhiều phần tử, enum lạ, body rỗng, JSON hỏng, query thiếu/sai kiểu/enum lạ, ID sai định dạng, ID không tồn tại, sai vai trò, và các quy tắc nghiệp vụ (\`rule.*\`). Không kiểm tra 401 và 415.
- Mọi lỗi phải đúng status, đúng format \`{"message": "..."}\` (không thêm trường khác) và **message phải nói rõ lỗi**: không thiếu, không chung chung, không lộ lỗi kỹ thuật, và case sai 1 trường thì message phải nêu tên trường đó.
- Trả đúng là ✅, trả sai là ❌ — lỗi backend đã biết vẫn tính là ❌ (cột **Lỗi** ghi mã lỗi đã biết và loại sai).

Tổng: **${count(r => r.meta)}** case trên **${byEndpoint.size}** endpoint — ✅ ${count(r => r.meta && r.status === "expected")} đúng · ❌ ${count(r => r.meta && failed(r))} sai · ⏭ ${count(r => r.meta && r.status === "skipped")} bỏ qua.

Cột **Status** là status code kỳ vọng; cột **Expect** là message lỗi (tiếng Anh) backend cần trả cho case đó.

## Case sai theo loại

Một case có thể sai nhiều loại cùng lúc.

| Loại | Mô tả | Số case |
|---|---|---|
${byCategory.map(c => `| ${c.code} | ${cell(c.text)} | ${c.count} |`).join("\n")}

## Lỗi backend đã biết

| Mã | Lỗi | Chi tiết | Số case sai |
|---|---|---|---|
${issues.map(i => `| ${i.code} | ${cell(i.title)} | ${cell(i.detail)} | ${i.count} |`).join("\n")}

## Quy ước chung

| Case | Kết quả |
|---|---|
${conventions.map(r => `| ${cell(r.title)} | ${r.status === "expected" ? "✅" : "❌"} |`).join("\n")}
`;

for (const [id, { endpoint, rows: list }] of byEndpoint) {
  md += `\n## ${id} — \`${endpoint}\`\n\n| | Case | Kiểm tra | Status | Backend hiện tại | Lỗi | Expect |\n|---|---|---|---|---|---|---|\n`;
  for (const r of list)
    md += `| ${verdict(r)} | \`${r.meta.key}\` | ${cell(r.meta.rule)} | ${cell(r.meta.expected)} | ${cell(outcome(r))} | ${cell([r.issue?.split(" ")[0], ...categories(r)].filter(Boolean).join(" "))} | ${cell(expectOf(r.meta))} |\n`;
}

writeFileSync(join(here, "CASES.md"), md);
console.log(`CASES.md: ${count(r => r.meta)} cases, ${byEndpoint.size} endpoints`);
