import { expect, test, type APIRequestContext, type APIResponse } from "@playwright/test";
import {
  type ActorName, type Method, type Query, type State, FORGED_TOKEN, MALFORMED_ID, MISSING_ID, PLACEHOLDER_STATE, bodyOf, call, state,
} from "./http";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type Schema, bodyCases, documentedResponse, queryCases, requestSchema, resolve, validate } from "./schema";

/**
 * One declaration per endpoint generates its whole contract:
 *
 *   happy                      valid request → documented status, JSON, X-Request-Id, body matches the OpenAPI schema
 *   happy.extra-field          valid request + an undocumented field → still accepted, field not echoed (tolerant reader)
 *   doc.status                 the success status OpenAPI documents is the one the backend returns
 *   auth.no-token / auth.forged-token / auth.forbidden.<actor>   → 401 / 401 / 403
 *   path.<p>.malformed / path.<p>.not-found                      → 400 / 404
 *   query.<p>.missing|type|enum|below-min                        → 400
 *   body.empty / body.malformed-json / body.content-type         → 400 / 400 / 415
 *   body.<field>.missing|null|type|empty|too-long|below-min|above-max|pattern|email|date-time|no-items|enum → 400
 *   rule.<name>                business rule the schema cannot express → documented 4xx
 *
 * Every rejection must use the error contract: JSON {"message": "<non-empty string>"} and nothing else.
 * Request cases come from the OpenAPI request schema (schema.ts), applied one at a time to an otherwise valid request.
 *
 * Rejected requests never use `prepare`d objects: their IDs are replaced by MISSING_ID, so a request the backend
 * wrongly accepts ends in 404 instead of changing data. Choose `rejectAs` the same way for endpoints without IDs.
 */

export interface Ctx { request: APIRequestContext; s: State }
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
  /** Actors that must get 403 for an otherwise valid request. */
  forbidden?: ActorName[];
  /** Path params for rejected-request cases when the happy params point at shared state (e.g. MISSING_ID). */
  rejectParams?: Build<Record<string, string>>;
  /** Actor for rejected-request cases (path/query/body/rules). Defaults to `as`. */
  rejectAs?: ActorName | null;
  /** Business rules the schema cannot express: request overrides on top of the (rejected) base request. */
  rules?: {
    key: string; rule: string; status: number;
    request: Build<{ params?: Record<string, string>; query?: Query; body?: unknown; multipart?: Multipart }>;
    /** Fresh provider state for this rule (e.g. "submit twice" needs an already submitted product). */
    prepare?: (ctx: Ctx) => Promise<Prepared>;
    as?: ActorName;
  }[];
  /** Case key patterns ("*" wildcard) → known backend issue: the test is marked test.fail with that reason. */
  known?: Record<string, string>;
  /** Case key patterns not run, with the reason. */
  skip?: Record<string, string>;
}

const matches = (pattern: string, key: string) =>
  new RegExp("^" + pattern.split("*").map(p => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$").test(key);

/**
 * Backend issues confirmed on the current backend (lib/known-issues.json), each with the exact cases it breaks.
 * Those cases run as test.fail(): the suite stays green while the issue exists. When the backend is fixed, Playwright
 * reports the case as "expected to fail" (red): delete it from `cases` (and the issue once `cases` is empty).
 */
interface Issue { code: string; title: string; detail: string; cases: string[] }
const ISSUES: Issue[] = JSON.parse(readFileSync(join(__dirname, "known-issues.json"), "utf8"));
const KNOWN = new Map(ISSUES.flatMap(issue => issue.cases.map(c => [c, `${issue.code} ${issue.title}`] as const)));

/** Known backend issue for this case: lib/known-issues.ts first, then the endpoint's own `known` patterns. */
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

/** The error contract: status, JSON content type, X-Request-Id and exactly {"message": "<non-empty string>"}. */
export async function expectRejection(response: APIResponse, status: number) {
  const body = await bodyOf(response);
  note("response", `${response.status()} ${JSON.stringify(body)?.slice(0, 300)}`);
  expect(response.status(), `status (body: ${JSON.stringify(body)?.slice(0, 300)})`).toBe(status);
  expect(response.headers()["content-type"] ?? "", "Content-Type").toContain("application/json");
  expect(response.headers()["x-request-id"], "X-Request-Id header").toBeTruthy();
  expect(body, "error body").toEqual({ message: expect.stringMatching(/\S/) });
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
  const schema = e.response ?? documented.schema;
  const reqSchema = requestSchema(e.method, e.path);

  const request = (s: State, p: Prepared) =>
    ({ params: e.params?.(s, p), query: e.query?.(s, p), body: e.body?.(s, p), multipart: e.multipart?.(s, p) as Multipart | undefined });
  type Req = ReturnType<typeof request>;
  const send = (api: APIRequestContext, as: ActorName | string | null, r: Req, extra: Partial<Parameters<typeof call>[1]> = {}) =>
    call(api, { method: e.method, path: fillPath(e.path, r.params), as, query: r.query, data: r.body, multipart: r.multipart, ...extra });
  const prepared = async (ctx: Ctx) => e.prepare ? await e.prepare(ctx) : MISSING_PREPARED;
  const valid = async (ctx: Ctx) => request(ctx.s, await prepared(ctx));
  const rejected = (ctx: Ctx) => {
    const r = request(ctx.s, MISSING_PREPARED);
    return e.rejectParams ? { ...r, params: { ...r.params, ...e.rejectParams(ctx.s, MISSING_PREPARED) } } : r;
  };
  // Rejected cases authenticate like the happy case (credential endpoints keep their credential), unless rejectAs says otherwise.
  const rejectAs = e.rejectAs !== undefined ? e.rejectAs : e.credential ? e.credential(PLACEHOLDER_STATE, MISSING_PREPARED) : e.as;
  const authFor = (ctx: Ctx) => e.rejectAs === undefined && e.credential ? e.credential(ctx.s, MISSING_PREPARED) : rejectAs;

  function caseTest(key: string, expected: string, meta: { rule: string; kind: string; field?: string }, run: (ctx: Ctx) => Promise<void>) {
    const skipReason = Object.entries(e.skip ?? {}).find(([pattern]) => matches(pattern, key))?.[1];
    test(`${e.id} ${key} → ${expected}`, async ({ request: api }) => {
      note("case", JSON.stringify({ endpoint: `${e.method} ${e.path}`, key, expected, ...meta }));
      test.skip(!!skipReason, skipReason);
      const known = knownIssue(e, key);
      if (known) { note("issue", known); test.fail(true, known); }
      await run({ request: api, s: state() });
    });
  }

  test.describe(`${e.id} ${e.method} ${e.path}`, () => {
    // ---- happy
    if (e.noHappy) caseTest("happy", String(e.status), { rule: "valid request", kind: "happy" }, async () => { test.skip(true, e.noHappy); });
    else {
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

    // ---- authentication / authorization
    if (e.as !== null) {
      caseTest("auth.no-token", "401", { rule: "Authorization header required", kind: "no-token" }, async ctx => {
        await expectRejection(await send(ctx.request, null, rejected(ctx)), 401);
      });
      caseTest("auth.forged-token", "401", { rule: "token signed by the backend", kind: "forged-token" }, async ctx => {
        await expectRejection(await send(ctx.request, FORGED_TOKEN, rejected(ctx)), 401);
      });
    }
    for (const actor of e.forbidden ?? [])
      caseTest(`auth.forbidden.${actor}`, "403", { rule: `${actor} has no permission`, kind: "forbidden" }, async ctx => {
        await expectRejection(await send(ctx.request, actor, await valid(ctx)), 403);
      });

    // ---- path params
    for (const [name, status] of Object.entries(e.ids ?? {})) {
      caseTest(`path.${name}.malformed`, "400", { rule: "ObjectId (24 hex)", kind: "malformed-id", field: name }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, params: { ...r.params, [name]: MALFORMED_ID } }), 400);
      });
      caseTest(`path.${name}.not-found`, String(status), { rule: "resource exists", kind: "not-found", field: name }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, params: { ...r.params, [name]: MISSING_ID } }), status);
      });
    }

    // ---- query params
    for (const q of queryCases(e.method, e.path, e.query?.(PLACEHOLDER_STATE, MISSING_PREPARED) ?? {}))
      caseTest(q.key, "400", { rule: q.rule, kind: "query-" + q.kind, field: q.field }, async ctx => {
        const r = rejected(ctx);
        const query = { ...r.query } as Query;
        if (q.drop) delete query[q.drop]; else query[q.field] = q.value as string;
        await expectRejection(await send(ctx.request, authFor(ctx), { ...r, query }), 400);
      });

    // ---- body
    if (reqSchema && e.body) {
      if (resolve(reqSchema).required?.length)
        caseTest("body.empty", "400", { rule: "required fields", kind: "empty-body" }, async ctx => {
          await expectRejection(await send(ctx.request, authFor(ctx), { ...rejected(ctx), body: {} }), 400);
        });
      caseTest("body.malformed-json", "400", { rule: "body is valid JSON", kind: "malformed-json" }, async ctx => {
        await expectRejection(await send(ctx.request, authFor(ctx), rejected(ctx), { data: undefined, raw: '{"broken": ' }), 400);
      });
      caseTest("body.content-type", "415", { rule: "Content-Type application/json", kind: "content-type" }, async ctx => {
        const r = rejected(ctx);
        await expectRejection(await send(ctx.request, authFor(ctx), r, { data: undefined, raw: JSON.stringify(r.body), contentType: "text/plain" }), 415);
      });
      // Titles come from the placeholder body; the real values are rebuilt per test from the state.
      for (const c of bodyCases(reqSchema, e.body(PLACEHOLDER_STATE, MISSING_PREPARED)))
        caseTest(c.key, "400", { rule: c.rule, kind: c.kind, field: c.field }, async ctx => {
          const r = rejected(ctx);
          const mutated = bodyCases(reqSchema, r.body).find(x => x.key === c.key);
          expect(mutated, `case ${c.key} not derivable from the real body`).toBeTruthy();
          await expectRejection(await send(ctx.request, authFor(ctx), { ...r, body: mutated!.body }), 400);
        });
    }

    // ---- business rules
    for (const rule of e.rules ?? [])
      caseTest(rule.key, String(rule.status), { rule: rule.rule, kind: "rule" }, async ctx => {
        const p = rule.prepare ? await rule.prepare(ctx) : MISSING_PREPARED;
        await expectRejection(await send(ctx.request, rule.as ?? authFor(ctx), { ...request(ctx.s, p), ...rule.request(ctx.s, p) }), rule.status);
      });
  });
}
