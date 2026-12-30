// Builds tests/e2e/CASES.md from a Playwright JSON report of the E2E (chromium) project:
//   node tests/e2e/cases.mjs [test-results/report.json]
// Flows are often run one at a time, so the latest result of every flow is kept in tests/e2e/results.json
// and merged with the new report: CASES.md always shows the last known result of each flow.
// Each flow lists every `test.step` declared in its spec file, so steps a failing run never reached show as "not run".
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const reportFile = process.argv[2] ?? join(here, "..", "..", "test-results", "report.json");
const storeFile = join(here, "results.json");
const PROJECT = "chromium";

const plain = text => String(text ?? "").replace(/\u001b\[[0-9;]*m/g, "").trim();
const firstLine = text => plain(text).split("\n").find(Boolean) ?? "";
const decode = attachment => attachment?.body ? Buffer.from(attachment.body, "base64").toString("utf8") : undefined;
const parse = text => { try { return text ? JSON.parse(text) : undefined; } catch { return text; } };

// ---------------------------------------------------------------- collect the new report

const store = existsSync(storeFile) ? JSON.parse(readFileSync(storeFile, "utf8")) : {};
let fresh = 0;
if (existsSync(reportFile)) {
  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  (function walk(suite) {
    for (const child of suite.suites ?? []) walk(child);
    for (const spec of suite.specs ?? []) for (const t of spec.tests) {
      if (t.projectName !== PROJECT || !t.results.length) continue; // `playwright test --list` also writes a report, without results
      const result = t.results.at(-1) ?? {};
      const notes = [...(t.annotations ?? []), ...(result.annotations ?? [])];
      const file = spec.file.replace(/\\/g, "/").split("/").pop();
      store[file] = {
        title: spec.title,
        status: t.status, // expected | unexpected | flaky | skipped
        outcome: result.status,
        duration: result.duration ?? 0,
        startTime: result.startTime,
        skip: notes.find(a => a.type === "skip")?.description,
        steps: (result.steps ?? []).map(s => ({ title: s.title, duration: s.duration, error: s.error ? firstLine(s.error.message) : undefined })),
        errors: (result.errors ?? []).map(e => firstLine(e.message)).filter(Boolean),
        resources: parse(decode(result.attachments?.find(a => a.name === "run-resources"))),
        cleanup: parse(decode(result.attachments?.find(a => a.name === "cleanup"))),
      };
      fresh++;
    }
  })(report);
}
// Flows whose spec file was renamed or deleted are dropped.
for (const file of Object.keys(store)) if (!existsSync(join(here, file))) delete store[file];
writeFileSync(storeFile, JSON.stringify(store, null, 2) + "\n");

// ---------------------------------------------------------------- declared flows and steps (from the spec files)

const specs = readdirSync(here).filter(f => /^flow-.*\.spec\.ts$/.test(f)).sort();
const declared = file => {
  const source = readFileSync(join(here, file), "utf8");
  const title = source.match(/\btest\(\s*["'`]([^"'`]+)["'`]/)?.[1] ?? file;
  const steps = [...source.matchAll(/test\.step\(\s*["'`]([^"'`$]+)["'`]/g)].map(m => m[1]);
  return { title, steps };
};

// ---------------------------------------------------------------- render

const cell = text => String(text ?? "").replace(/\|/g, "\\|").replace(/\n/g, "<br>");
const seconds = ms => ms == null ? "" : ms >= 60_000 ? `${Math.floor(ms / 60_000)}m${Math.round((ms % 60_000) / 1000)}s` : `${(ms / 1000).toFixed(1)}s`;
const when = iso => iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "";
const failed = r => r && (r.status === "unexpected" || r.status === "flaky");
const verdict = r => !r ? "⚪" : r.status === "skipped" ? "⏭" : r.status === "expected" ? "✅" : r.status === "flaky" ? "⚠️" : "❌";
const resultText = r => !r ? "chưa chạy" : r.status === "skipped" ? `bỏ qua: ${r.skip ?? ""}` : r.status === "expected" ? "đạt" : r.status === "flaky" ? "flaky (đạt khi chạy lại)" : `không đạt (${r.outcome})`;

/** One row per declared step: passed, failed (with the error) or not reached. */
function stepRows(file, r) {
  const ran = new Map((r?.steps ?? []).map(s => [s.title, s]));
  const titles = [...new Set([...declared(file).steps, ...ran.keys()])];
  if (!titles.length) return [];
  const failedAt = titles.findIndex(t => ran.get(t)?.error);
  return titles.map((title, i) => {
    const s = ran.get(title);
    const mark = !r ? "⚪" : r.status === "skipped" ? "⏭" : s?.error ? "❌" : s ? "✅" : failedAt >= 0 && i > failedAt ? "⚪" : failed(r) ? "⚪" : "✅";
    const note = s?.error ?? (mark === "⚪" && r ? "chưa chạy tới (bước trước bị lỗi)" : "");
    return `| ${mark} | ${cell(title)} | ${seconds(s?.duration)} | ${cell(note)} |`;
  });
}

const cleanupText = c => {
  if (c == null) return "";
  if (typeof c !== "object") return String(c);
  return Object.entries(c).map(([part, value]) => {
    if (typeof value === "string") return `${part}: ❌ ${firstLine(value)}`;
    if (Array.isArray(value)) return `${part}: ${value.length ? value.join(", ") : "không có gì để xóa"}`;
    const total = Object.values(value ?? {}).reduce((a, n) => a + (typeof n === "number" ? n : 0), 0);
    return `${part}: đã xóa ${total} bản ghi${total ? " (" + Object.entries(value).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(", ") + ")" : ""}`;
  }).join("<br>");
};

const rows = specs.map(file => ({ file, decl: declared(file), r: store[file] }));
const count = f => rows.filter(f).length;

let md = `# E2E test — kết quả các flow

> File sinh tự động bởi \`node tests/e2e/cases.mjs\` (\`npm run test:e2e:cases\`) từ \`test-results/report.json\`, gộp với kết quả trước đó trong \`tests/e2e/results.json\`. Mỗi flow giữ kết quả lần chạy gần nhất của nó. Đừng sửa tay: chạy lại flow rồi sinh lại file.

E2E chạy trên giao diện thật (project \`chromium\`, \`tests/e2e/flow-*.spec.ts\`) với FE + backend + Keycloak đang chạy. Các flow chỉ chạy khi \`E2E_BUSINESS=1\`; trên backend có sẵn (\`E2E_ENV_MODE=existing\`) mỗi flow tự xóa dữ liệu Mongo và realm Keycloak của chính nó sau khi chạy.

Tổng: **${rows.length}** flow — ✅ ${count(x => x.r?.status === "expected")} đạt · ❌ ${count(x => x.r?.status === "unexpected")} không đạt · ⚠️ ${count(x => x.r?.status === "flaky")} flaky · ⏭ ${count(x => x.r?.status === "skipped")} bỏ qua · ⚪ ${count(x => !x.r)} chưa chạy.

## Tổng quan

| | Flow | Kết quả | Bước đạt | Thời gian | Lần chạy |
|---|---|---|---|---|---|
${rows.map(({ file, decl, r }) => {
  const total = Math.max(decl.steps.length, r?.steps?.length ?? 0);
  const ok = (r?.steps ?? []).filter(s => !s.error).length;
  return `| ${verdict(r)} | [${cell(r?.title ?? decl.title)}](#${file.replace(/\.spec\.ts$/, "")}) | ${cell(resultText(r))} | ${total ? `${r && r.status !== "skipped" ? ok : 0}/${total}` : "—"} | ${seconds(r?.duration)} | ${when(r?.startTime)} |`;
}).join("\n")}
`;

for (const { file, decl, r } of rows) {
  md += `\n<a id="${file.replace(/\.spec\.ts$/, "")}"></a>\n## ${verdict(r)} ${r?.title ?? decl.title}\n\n`;
  md += `- File: \`tests/e2e/${file}\`\n- Kết quả: ${resultText(r)}${r ? ` · ${seconds(r.duration)} · ${when(r.startTime)}` : ""}\n`;
  if (r?.resources?.runId) md += `- Run ID: \`${r.resources.runId}\`\n`;
  if (r?.cleanup) md += `- Dọn dữ liệu: ${cleanupText(r.cleanup)}\n`;
  if (r?.errors?.length) md += `- Lỗi:\n${[...new Set(r.errors)].map(e => `  - \`${e.replace(/`/g, "'")}\``).join("\n")}\n`;
  const steps = stepRows(file, r);
  if (steps.length) md += `\n| | Bước | Thời gian | Ghi chú |\n|---|---|---|---|\n${steps.join("\n")}\n`;
}

writeFileSync(join(here, "CASES.md"), md);
console.log(`CASES.md: ${rows.length} flows (${fresh} updated from ${reportFile.replace(/\\/g, "/").split("/").slice(-2).join("/")})`);
