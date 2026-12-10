import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { expectRejection } from "./lib/contract";
import { call, env } from "./lib/http";
import { IN_SCOPE } from "./lib/scope";
import { openapi } from "./lib/schema";

/** Conventions every endpoint shares, the OpenAPI snapshot itself, and coverage of this suite (scope: lib/scope.ts). */

test("CONV unknown-route → 404 error contract", async ({ request }) => {
  await expectRejection(await call(request, { path: "/api/v1/does-not-exist", as: "enterprise" }), 404);
});

test("CONV method-not-allowed → 405 error contract", async ({ request }) => {
  await expectRejection(await call(request, { method: "DELETE", path: "/api/v1/tenants/root", as: "enterprise" }), 405);
});

test("CONV request-id → every response carries an X-Request-Id", async ({ request }) => {
  const response = await call(request, { path: "/api/v1/tenants/root", as: null });
  expect(response.headers()["x-request-id"]).toMatch(/\S{8,}/);
});

/**
 * The provider's live document must still describe the contract in tests/contract/openapi.json. Removing an
 * operation, a property or an enum value, or adding a required request field, breaks consumers. Additions are
 * reported too: refresh the snapshot (see README) after reviewing them.
 */
test("CONV openapi-snapshot → live /v3/api-docs matches the snapshot", async ({ request }) => {
  const live = await (await request.get(new URL("/v3/api-docs", env("E2E_API_URL")).href)).json();
  const diff: string[] = [];
  for (const [path, ops] of Object.entries(openapi.paths))
    for (const method of Object.keys(ops))
      if (!live.paths?.[path]?.[method]) diff.push(`BREAKING operation removed: ${method.toUpperCase()} ${path}`);
  for (const [path, ops] of Object.entries(live.paths ?? {}))
    for (const method of Object.keys(ops as object))
      if (!openapi.paths[path]?.[method]) diff.push(`added operation: ${method.toUpperCase()} ${path}`);
  const liveSchemas = live.components?.schemas ?? {};
  for (const [name, schema] of Object.entries(openapi.components.schemas)) {
    const now = liveSchemas[name];
    if (!now) { diff.push(`BREAKING schema removed: ${name}`); continue; }
    for (const key of Object.keys(schema.properties ?? {})) if (!now.properties?.[key]) diff.push(`BREAKING property removed: ${name}.${key}`);
    for (const key of Object.keys(now.properties ?? {})) if (!schema.properties?.[key]) diff.push(`added property: ${name}.${key}`);
    for (const key of now.required ?? []) if (!(schema.required ?? []).includes(key)) diff.push(`BREAKING newly required: ${name}.${key}`);
    for (const [key, prop] of Object.entries(schema.properties ?? {})) {
      const livePropRaw = now.properties?.[key];
      if (!livePropRaw) continue;
      if (JSON.stringify(prop.type) !== JSON.stringify(livePropRaw.type) || prop.$ref !== livePropRaw.$ref)
        diff.push(`BREAKING type changed: ${name}.${key} ${prop.type ?? prop.$ref} → ${livePropRaw.type ?? livePropRaw.$ref}`);
      for (const value of prop.enum ?? []) if (!(livePropRaw.enum ?? []).includes(value)) diff.push(`BREAKING enum value removed: ${name}.${key}=${value}`);
    }
  }
  expect(diff, "differences between the live OpenAPI document and tests/contract/openapi.json").toEqual([]);
});

test("CONV coverage → exactly the FE-called operations and the partner APIs have a contract declaration", () => {
  const declared = new Set<string>();
  for (const file of readdirSync(__dirname).filter(f => f.endsWith(".contract.spec.ts"))) {
    const source = readFileSync(join(__dirname, file), "utf8");
    for (const m of source.matchAll(/id: "[\w-]+", method: "(\w+)", path: "([^"]+)"/g)) declared.add(`${m[1]} ${m[2]}`);
    // The dashboard selection endpoints are declared in one loop: [["DSH-SUMMARY", "summary"], ...].
    for (const m of source.matchAll(/\["DSH-[\w-]+", "([\w-]+)"\]/g)) declared.add(`GET /api/v1/dashboard/${m[1]}`);
  }
  const documented = new Set(Object.entries(openapi.paths).flatMap(([path, ops]) => Object.keys(ops).map(m => `${m.toUpperCase()} ${path}`)));
  expect([...IN_SCOPE].filter(op => !documented.has(op)), "in-scope operations missing from the OpenAPI snapshot").toEqual([]);
  expect([...IN_SCOPE].filter(op => !declared.has(op)), "in-scope operations without a contract() declaration").toEqual([]);
  expect([...declared].filter(op => !IN_SCOPE.has(op)), "declarations outside the scope (not called by the FE)").toEqual([]);
});
