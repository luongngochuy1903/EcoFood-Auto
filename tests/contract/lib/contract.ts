import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";
import {
  type ActorName, type Method, type Query, type State, MALFORMED_ID, MISSING_HASH, MISSING_ID, PLACEHOLDER_STATE, bodyOf, call, state,
} from "./http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Schema, bodyCases, documentedResponse, operation, queryCases, requestSchema, resolve, validate } from "./schema";

/**
 * One declaration per endpoint generates its whole contract:
 *
 *   happy                      valid request → documented status, JSON, X-Request-Id, body matches the OpenAPI schema
 *   happy.extra-field          valid request + an undocumented field → still accepted, field not echoed (tolerant reader)
 *   doc.status                 the success status OpenAPI documents is the one the backend returns
 *   auth.forbidden.<actor>     → 403 (no-token / forged-token 401 cases are intentionally not generated)
 *   path.<p>.malformed / path.<p>.not-found                      → 400 / 404
 *   path.<p>.type              integer path param (e.g. {version}) given "abc" → 400
 *   query.<p>.missing|type|enum|below-min|date-time              → 400
 *   body.empty / body.malformed-json                             → 400 / 400 (no 415 Content-Type case)
 *   body.<field>.missing|null|type|empty|too-long|below-min|above-max|pattern|email|date-time|no-items|enum → 400
 *   rule.<name>                business rule the schema cannot express → documented 4xx
 *
 * Every rejection must use the error contract: JSON {"message": "<non-empty string>"} and nothing else, and the message
 * must tell the client what is wrong (see messageProblems): a generic or technical message, or one that does not name
 * the offending field, fails the case. A case passes only when the backend answers exactly as the contract says;
 * known backend issues are labelled (lib/known-issues.json) but still fail.
 * Request cases come from the OpenAPI request schema (schema.ts), applied one at a time to an otherwise valid request.
 *
 * Rejected requests never use `prepare`d objects: their IDs are replaced by MISSING_ID, so a request the backend
 * wrongly accepts ends in 404 instead of changing data. Choose `rejectAs` the same way for endpoints without IDs.
 */

export interface Ctx { request: APIRequestContext; s: State; meta?: CaseMeta }
export type Multipart = Record<string, string | { name: string; mimeType: string; buffer: Buffer }>;
/** Values `prepare` returns (fresh provider state for one test). */
export type Prepared = Record<string, string | number>;
type Build<T> = (s: State, p: Prepared) => T;

export interface Endpoint {
  /** Short code used in test titles and CASES.md, e.g. PRD-CREATE. */
  id: string;
  method: Method;
  /** OpenAPI path template, e.g. /api/v1/products/{id}. */
  path: string;
  /** Who calls it in the happy case; null = public endpoint (no token). */
  as: ActorName | null;
  /** Status the backend returns on success (compared with the OpenAPI document in doc.status). */
  status: number;
  /** Fresh provider state for a happy/forbidden call (e.g. a new DRAFT product to submit). */
  prepare?: (ctx: Ctx) => Promise<Prepared>;
  params?: Build<Record<string, string>>;
  query?: Build<Query>;
  body?: Build<unknown>;
  /** multipart/form-data body (file uploads). */
  multipart?: Build<Multipart>;
  /** Authorization value for the happy case when it is not an actor's bearer token (e.g. a Catalog credential). */
  credential?: Build<string>;
  /** Why there is no happy case (e.g. needs a customer account). */
  noHappy?: string;
  /** The happy case can be repeated: also send it with an undocumented extra field. */
  repeatable?: boolean;
  /** Response schema when OpenAPI only says "object" (or is wrong on purpose: say why in a comment). */
  response?: Schema;
  /** ObjectId path params: malformed → 400, unknown → this status (usually 404). */
  ids?: Record<string, number>;
  /** Path params of `ids` whose IDs are free-form strings (no malformed case, only not-found). */
  freeFormIds?: string[];
  /** Actors that must get 403 for an otherwise valid request. */
  forbidden?: ActorName[];
  /** Path params for rejected-request cases when the happy params point at shared state (e.g. MISSING_ID). */
  rejectParams?: Build<Record<string, string>>;
  /** Actor for rejected-request cases (path/query/body/rules). Defaults to `as`. */
  rejectAs?: ActorName | null;
  /** Business rules the schema cannot express: request overrides on top of the (rejected) base request. */
  rules?: {
    /** The generic message ("Unauthorized") is the intended answer for this rule. */
    genericMessage?: boolean;
    key: string; rule: string; status: number;
    request: Build<{ params?: Record<string, string>; query?: Query; body?: unknown; multipart?: Multipart }>;
    /** Fresh provider state for this rule (e.g. "submit twice" needs an already submitted product). */
    prepare?: (ctx: Ctx) => Promise<Prepared>;
    as?: ActorName;
    /** The field this rule is about: the error message must then name it (like the generated field cases). */
    field?: string;
  }[];
  /** Case key patterns ("*" wildcard) → known backend issue (label only: the case still fails). */
  known?: Record<string, string>;
  /** Case key patterns not run, with the reason. */
  skip?: Record<string, string>;
}

const matches = (pattern: string, key: string) =>
  new RegExp("^" + pattern.split("*").map(p => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(key);

/**
 * Backend issues confirmed on the current backend (lib/known-issues.json), each with the exact cases it breaks.
 * Only a label for the report: those cases still fail until the backend is fixed (then remove them from `cases`).
 */
interface Issue { code: string; title: string; detail: string; cases: string[] }
const ISSUES: Issue[] = JSON.parse(readFileSync(join(__dirname, "known-issues.json"), "utf8"));
const KNOWN = new Map(ISSUES.flatMap(issue => issue.cases.map(c => [c, `${issue.code} ${issue.title}`] as const)));

/** Known backend issue for this case: lib/known-issues.json first, then the endpoint's own `known` patterns. */
function knownIssue(e: Endpoint, key: string) {
  const listed = KNOWN.get(`${e.id} ${key}`);
  if (listed) return listed;
  return Object.entries(e.known ?? {}).find(([pattern]) => matches(pattern, key))?.[1];
}

const fillPath = (template: string, params: Record<string, string> = {}) =>
  template.replace(/\{(\w+)\}/g, (_, name) => {
    if (!(name in params)) throw new Error(`No value for path param {${name}} in ${template}`);
    return encodeURIComponent(params[name]);
  });

/** Every prepared ID becomes MISSING_ID (and every number 1): used for rejected requests and while collecting. */
const MISSING_PREPARED: Prepared = new Proxy({}, { get: (_, key) => typeof key === "string" && /version|revision/i.test(key) ? 1 : MISSING_ID });

function note(type: string, description: string) {
  test.info().annotations.push({ type, description });
}

/** Messages that say nothing about what is wrong (framework defaults and catch-alls). */
const GENERIC_MESSAGES = [
  /^an unexpected error occurred\.?$/i, /^invalid request content\.?$/i, /^(bad request|unauthorized|forbidden|not found|internal server error)\.?$/i,
  /^\d{3}( [A-Z_]+)+$/, /^invalid filters\.?$/i,
];
/** Internals leaking to the client (exception texts, class names, parser errors). */
const TECHNICAL_MESSAGE = /hexString|exception|java\.|org\.springframework|com\.fasterxml|cannot deserialize|json parse error|failed to convert|stack ?trace|nullpointer/i;
/** Case kinds about one field (body field, query param, path param): the message must name that field. */
const FIELD_KINDS = new Set([
  "missing", "null", "type", "empty", "too-long", "below-min", "above-max", "pattern", "email", "date-time", "no-items", "too-many", "enum",
  "query-missing", "query-type", "query-enum", "query-below-min", "query-date-time", "malformed-id", "path-type",
]);

export interface CaseMeta { kind: string; field?: string; genericMessage?: boolean }

/**
 * What is wrong with an error message, each problem prefixed with its category:
 * [MSG-MISSING] no message · [MSG-GENERIC] says nothing specific · [MSG-TECH] leaks internals ·
 * [MSG-FIELD] a field case whose message does not name the field (last path segment, case-insensitive).
 */
export function messageProblems(message: unknown, meta?: CaseMeta): string[] {
  if (typeof message !== "string" || !/\S/.test(message)) return ["[MSG-MISSING] thiếu message"];
  const problems: string[] = [];
  const text = message.trim();
  if (!meta?.genericMessage && GENERIC_MESSAGES.some(re => re.test(text))) problems.push(`[MSG-GENERIC] message chung chung, không nói rõ lỗi: "${text}"`);
  if (TECHNICAL_MESSAGE.test(text)) problems.push(`[MSG-TECH] message lộ lỗi kỹ thuật: "${text.slice(0, 120)}"`);
  if (meta?.field && (FIELD_KINDS.has(meta.kind) || meta.kind === "rule")) {
    const name = meta.field.split(".").pop()!.replace(/\[\d+\]$/, "");
    if (!text.toLowerCase().includes(name.toLowerCase())) problems.push(`[MSG-FIELD] message không nêu trường \`${name}\`: "${text.slice(0, 120)}"`);
  }
  return problems;
}

/**
 * The error contract: status, JSON content type, X-Request-Id, exactly {"message": "<string>"}, and a message that
 * explains the error (messageProblems). Every problem is collected so the report shows all of them at once.
 */
export async function expectRejection(response: APIResponse, status: number, meta?: CaseMeta) {
  const body = await bodyOf(response);
  const shown = JSON.stringify(body)?.slice(0, 300);
  note("response", `${response.status()} ${shown}`);
  const problems: string[] = [];
  if (response.status() !== status) problems.push(`[STATUS] trả ${response.status()}, contract là ${status}`);
  if (!(response.headers()["content-type"] ?? "").includes("application/json")) problems.push(`[FORMAT] Content-Type không phải JSON: ${response.headers()["content-type"] ?? "(không có)"}`);
  if (!response.headers()["x-request-id"]) problems.push("[FORMAT] thiếu header X-Request-Id");
  const isObject = body !== null && typeof body === "object" && !Array.isArray(body);
  const extra = isObject ? Object.keys(body).filter(k => k !== "message") : [];
  if (!isObject) problems.push(`[FORMAT] body không phải {"message": ...}: ${shown ?? "(rỗng)"}`);
  else if (extra.length) problems.push(`[FORMAT] body có trường ngoài contract: ${extra.join(", ")}`);
  problems.push(...messageProblems(isObject ? (body as Record<string, unknown>).message : undefined, meta));
  if (problems.length) note("problems", problems.join("\n"));
  expect(problems, `error contract (${response.status()} ${shown})`).toEqual([]);
  return body as { message: string };
}

/** The success contract: status, JSON (when there is a body), X-Request-Id, conformance to the OpenAPI schema. */
export async function expectSuccess(response: APIResponse, status: number, schema?: Schema) {
  const body = await bodyOf(response);
  expect(response.status(), `status (body: ${JSON.stringify(body)?.slice(0, 500)})`).toBe(status);
  expect(response.headers()["x-request-id"], "X-Request-Id header").toBeTruthy();
  if (body !== null && resolve(schema ?? {}).type !== "string")
    expect(response.headers()["content-type"] ?? "", "Content-Type").toContain("application/json");
  if (schema) {
    const violations = [...new Set(validate(body, schema).map(v => `${v.kind.padEnd(7)} ${v.path}: ${v.detail}`))];
    if (violations.length) note("violations", violations.join("\n"));
    expect(violations, "response body vs OpenAPI schema").toEqual([]);
  }
  return body;
}

export function contract(e: Endpoint) {
  const documented = documentedResponse(e.method, e.path);
  for (const name of Object.keys(e.ids ?? {}))
    if (!e.path.includes(`{${name}}`)) throw new Error(`${e.id}: ids.${name} is not a path param of ${e.path}`);
  const schema = e.response ?? documented.schema;
  const reqSchema = requestSchema(e.method, e.path);

  const request = (s: State, p: Prepared) =>
    ({ params: e.params?.(s, p), query: e.query?.(s, p), body: e.body?.(s, p), multipart: e.multipart?.(s, p) as Multipart | undefined });
  type Req = ReturnType<typeof request>;
  // Complaint IDs are SHA-256 hex, not ObjectIds: there, "an ID no document has" is MISSING_HASH.
  const missing = e.path.includes("/complaints/") ? MISSING_HASH : MISSING_ID;
  const ownIds = (params?: Record<string, string>) =>
    params && Object.fromEntries(Object.entries(params).map(([k, v]) => [k, v === MISSING_ID ? missing : v]));
  const send = (api: APIRequestContext, as: ActorName | string | null, r: Req, extra: Partial<Parameters<typeof call>[1]> = {}) =>
    call(api, { method: e.method, path: fillPath(e.path, ownIds(r.params)), as, query: r.query, data: r.body, multipart: r.multipart, ...extra });
  const prepared = async (ctx: Ctx) => e.prepare ? await e.prepare(ctx) : MISSING_PREPARED;
  const valid = async (ctx: Ctx) => request(ctx.s, await prepared(ctx));
  const rejected = (ctx: Ctx) => {
    const r = request(ctx.s, MISSING_PREPARED);
    return e.rejectParams ? { ...r, params: { ...r.params, ...e.rejectParams(ctx.s, MISSING_PREPARED) } } : r;
  };
  // Rejected cases authenticate like the happy case (credential endpoints keep their credential), unless rejectAs says otherwise.
  const rejectAs = e.rejectAs !== undefined ? e.rejectAs : e.credential ? e.credential(PLACEHOLDER_STATE, MISSING_PREPARED) : e.as;
  const authFor = (ctx: Ctx) => e.rejectAs === undefined && e.credential ? e.credential(ctx.s, MISSING_PREPARED) : rejectAs;

  function caseTest(key: string, expected: string, meta: CaseMeta & { rule: string }, run: (ctx: Ctx) => Promise<void>) {
    const skipReason = Object.entries(e.skip ?? {}).find(([pattern]) => matches(pattern, key))?.[1];
    test(`${e.id} ${key} → ${expected}`, async ({ request: api }) => {
      note("case", JSON.stringify({ endpoint: `${e.method} ${e.path}`, key, expected, ...meta }));
      test.skip(!!skipReason, skipReason);
      const known = knownIssue(e, key);
      if (known) note("issue", known);
      await run({ request: api, s: state(), meta });
    });
  }

  test.describe(`${e.id} ${e.method} ${e.path}`, () => {
    // ---- happy
    // noHappy: the success call cannot be made safely (the reason is its value), so no happy case is generated.
    if (!e.noHappy) {
      caseTest("happy", `${e.status} + schema`, { rule: "valid request", kind: "happy" }, async ctx => {
        const p = await prepared(ctx);
        const response = await send(ctx.request, e.credential ? e.credential(ctx.s, p) : e.as, request(ctx.s, p));
        // 503 = a dependency/configuration of the backend is missing: not a contract result.
        if (response.status() === 503 && e.status !== 503) test.skip(true, "backend not configured: " + (await response.text()));
        await expectSuccess(response, e.status, schema);
      });
      if (e.repeatable && reqSchema)
        caseTest("happy.extra-field", String(e.status), { rule: "undocumented request field is ignored", kind: "extra-field" }, async ctx => {
          const r = await valid(ctx);
          const body = await expectSuccess(await send(ctx.request, e.as, { ...r, body: { ...(r.body as object), unexpectedField: "x" } }), e.status, schema);
          expect(JSON.stringify(body ?? ""), "undocumented field echoed back").not.toContain("unexpectedField");
        });
    }
    if (documented.status !== e.status)
      caseTest("doc.status", `${e.status} documented`, { rule: `OpenAPI documents ${documented.status}`, kind: "doc-status" }, async () => {
        expect(documented.status, `OpenAPI documents ${documented.status}, the backend returns ${e.status}`).toBe(e.status);
      });

    // ---- authorization
    for (const actor of e.forbidden ?? [])
      caseTest(`auth.forbidden.${actor}`, "403", { rule: `${actor} has no permission`, kind: "forbidden" }, async ctx => {
        await expectRejection(await send(ctx.request, actor, await valid(ctx)), 403, ctx.meta);
      });

    // ---- path params
    for (const [name, status] of Object.entries(e.ids ?? {})) {
      if (!e.freeFormIds?.includes(name)) caseTest(`path.${name}.malformed`, "400", { rule: "ObjectId (24 hex)", kind: "malformed-id", field: name }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, params: { ...r.params, [name]: MALFORMED_ID } }), 400, ctx.meta);
      });
      caseTest(`path.${name}.not-found`, String(status), { rule: "resource exists", kind: "not-found", field: name }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, params: { ...r.params, [name]: MISSING_ID } }), status, ctx.meta);
      });
    }

    // integer path params (e.g. {version}): a non-number must be rejected as a bad request
    for (const p of (operation(e.method, e.path).parameters ?? []).filter(p => p.in === "path" && resolve(p.schema).type === "integer"))
      caseTest(`path.${p.name}.type`, "400", { rule: "type integer", kind: "path-type", field: p.name }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, params: { ...r.params, [p.name]: "abc" } }), 400, ctx.meta);
      });

    // ---- query params
    for (const q of queryCases(e.method, e.path, e.query?.(PLACEHOLDER_STATE, MISSING_PREPARED) ?? {}))
      caseTest(q.key, "400", { rule: q.rule, kind: "query-" + q.kind, field: q.field }, async ctx => {
        const r = rejected(ctx);
        const query = { ...r.query } as Query;
        if (q.drop) delete query[q.drop]; else query[q.field] = q.value as string;
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, query }), 400, ctx.meta);
      });

    // ---- body
    if (reqSchema && e.body) {
      if (resolve(reqSchema).required?.length)
        caseTest("body.empty", "400", { rule: "required fields", kind: "empty-body" }, async ctx => {
          await expectRejection(await send(ctx.request, authFor(ctx), { ...rejected(ctx), body: {} }), 400, ctx.meta);
        });
      caseTest("body.malformed-json", "400", { rule: "body is valid JSON", kind: "malformed-json" }, async ctx => {
        await expectRejection(await send(ctx.request, authFor(ctx), rejected(ctx), { data: undefined, raw: '{"broken": ' }), 400, ctx.meta);
      });
      // Titles come from the placeholder body; the real values are rebuilt per test from the state.
      for (const c of bodyCases(reqSchema, e.body(PLACEHOLDER_STATE, MISSING_PREPARED)))
        caseTest(c.key, "400", { rule: c.rule, kind: c.kind, field: c.field }, async ctx => {
          const r = rejected(ctx);
          const mutated = bodyCases(reqSchema, r.body).find(x => x.key === c.key);
          expect(mutated, `case ${c.key} not derivable from the real body`).toBeTruthy();
          await expectRejection(await send(ctx.request, authFor(ctx), { ...r, body: mutated!.body }), 400, ctx.meta);
        });
    }

    // ---- business rules
    for (const rule of e.rules ?? [])
      caseTest(rule.key, String(rule.status), { rule: rule.rule, kind: "rule", field: rule.field, genericMessage: rule.genericMessage }, async ctx => {
        const p = rule.prepare ? await rule.prepare(ctx) : MISSING_PREPARED;
        await expectRejection(await send(ctx.request, rule.as ?? authFor(ctx), { ...request(ctx.s, p), ...rule.request(ctx.s, p) }), rule.status, ctx.meta);
      });
  });
}
