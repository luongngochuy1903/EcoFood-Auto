import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The contract is the backend's OpenAPI document, snapshotted in tests/contract/openapi.json
 * (GET {E2E_API_URL}/v3/api-docs). Response bodies are validated against its schemas; request cases are derived from
 * its request schemas (required, type, enum, minLength, maxLength, minimum, maximum, pattern, email, minItems), which
 * springdoc generates from the DTO validation annotations.
 */

export interface Schema {
  $ref?: string;
  type?: string;
  format?: string;
  enum?: unknown[];
  properties?: Record<string, Schema>;
  additionalProperties?: Schema | boolean;
  items?: Schema;
  required?: string[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
  oneOf?: Schema[];
  /** Overlay only: fields that must never be null in this object. */
  "x-non-null"?: string[];
  /** Overlay only: fields that may be absent from the response. */
  "x-optional"?: string[];
}

interface OpenApi {
  paths: Record<string, Record<string, {
    parameters?: { name: string; in: string; required?: boolean; schema: Schema }[];
    requestBody?: { content: Record<string, { schema: Schema }> };
    responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
  }>>;
  components: { schemas: Record<string, Schema> };
}

export const SNAPSHOT_FILE = join(__dirname, "..", "openapi.json");
export const openapi: OpenApi = JSON.parse(readFileSync(SNAPSHOT_FILE, "utf8"));

export function resolve(schema: Schema): Schema {
  let current = schema;
  for (let i = 0; current.$ref && i < 10; i++) current = openapi.components.schemas[current.$ref.split("/").pop()!];
  return current;
}

export const ref = (name: string): Schema => ({ $ref: "#/components/schemas/" + name });

export function operation(method: string, path: string) {
  const op = openapi.paths[path]?.[method.toLowerCase()];
  if (!op) throw new Error(`${method} ${path} is not in the OpenAPI snapshot`);
  return op;
}

/** The success status and response schema the OpenAPI document declares for an operation. */
export function documentedResponse(method: string, path: string) {
  const op = operation(method, path);
  const [status, response] = Object.entries(op.responses).find(([code]) => code.startsWith("2")) ?? ["200", {}];
  const content = response.content && Object.values(response.content)[0];
  return { status: Number(status), schema: content?.schema };
}

export function requestSchema(method: string, path: string) {
  const content = operation(method, path).requestBody?.content;
  return content?.["application/json"]?.schema;
}

export function queryParameters(method: string, path: string) {
  return (operation(method, path).parameters ?? []).filter(p => p.in === "query");
}

// ---------------------------------------------------------------- response validation

export type ViolationKind = "missing" | "extra" | "type" | "enum" | "format" | "null";
export interface Violation { path: string; kind: ViolationKind; detail: string }

const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const typeOf = (v: unknown) => v === null ? "null" : Array.isArray(v) ? "array" : typeof v;

/**
 * Response rules (strict, the provider must send exactly what it documents):
 * - every documented property is present (null is allowed, except `id` and overlay x-non-null fields);
 * - no undocumented property (additive changes must be documented first);
 * - JSON type matches (integer = whole number), enum values are documented, date-time/date/int32/int64 formats hold.
 */
export function validate(value: unknown, schema: Schema, path = "$", out: Violation[] = []): Violation[] {
  const s = resolve(schema);
  if (s.oneOf) {
    if (!s.oneOf.some(option => validate(value, option, path).length === 0))
      out.push({ path, kind: "type", detail: "matches none of oneOf" });
    return out;
  }
  if (value === null || value === undefined) return out;
  const actual = typeOf(value);
  const expected = s.type ?? (s.properties || s.additionalProperties ? "object" : undefined);
  if (!expected) return out;
  const ok = expected === "integer" ? actual === "number" && Number.isInteger(value)
    : expected === "number" ? actual === "number" : expected === actual;
  if (!ok) {
    out.push({ path, kind: "type", detail: `expected ${expected}${s.format ? "/" + s.format : ""}, got ${actual} ${JSON.stringify(value).slice(0, 40)}` });
    return out;
  }
  if (s.enum && !s.enum.includes(value)) out.push({ path, kind: "enum", detail: `${JSON.stringify(value)} not in [${s.enum.join(", ")}]` });
  if (actual === "string" && s.format === "date-time" && !DATE_TIME.test(value as string))
    out.push({ path, kind: "format", detail: `not a date-time: ${value}` });
  if (actual === "string" && s.format === "date" && !DATE.test(value as string))
    out.push({ path, kind: "format", detail: `not a date: ${value}` });
  if (expected === "integer" && s.format === "int32" && Math.abs(value as number) > 2 ** 31)
    out.push({ path, kind: "format", detail: `out of int32: ${value}` });
  if (expected === "array") (value as unknown[]).forEach((item, i) => s.items && validate(item, s.items, `${path}[${i}]`, out));
  if (expected === "object") {
    const object = value as Record<string, unknown>;
    const properties = s.properties ?? {};
    // A resource (the body, a list item, a page item) always has an id; embedded sub-objects may not.
    const isResource = /^\$(\.content)?(\[\d+\])?$/.test(path);
    const nonNull = new Set([...(isResource ? ["id"] : []), ...(s["x-non-null"] ?? [])]);
    const optional = new Set(s["x-optional"] ?? []);
    for (const [key, child] of Object.entries(properties)) {
      if (!(key in object)) { if (!optional.has(key)) out.push({ path: `${path}.${key}`, kind: "missing", detail: "documented field absent" }); continue; }
      if (object[key] === null) { if (nonNull.has(key)) out.push({ path: `${path}.${key}`, kind: "null", detail: "must not be null" }); continue; }
      validate(object[key], child, `${path}.${key}`, out);
    }
    for (const key of Object.keys(object)) {
      if (key in properties) continue;
      if (s.additionalProperties && typeof s.additionalProperties === "object") validate(object[key], s.additionalProperties, `${path}.${key}`, out);
      else if (s.properties) out.push({ path: `${path}.${key}`, kind: "extra", detail: `undocumented field (${typeOf(object[key])})` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- request cases

export interface BodyCase {
  /** e.g. body.contact.contactPartyName.missing */
  key: string;
  field: string;
  kind: "missing" | "null" | "type" | "empty" | "too-long" | "below-min" | "above-max" | "pattern" | "email" | "date-time" | "no-items" | "too-many" | "enum";
  /** What makes the value wrong, e.g. "maxLength 200". */
  rule: string;
  body: unknown;
}

const clone = <T>(v: T): T => structuredClone(v);

function setAt(root: unknown, path: (string | number)[], mutate: (parent: Record<string | number, unknown>, key: string | number) => void) {
  const copy = clone(root) as Record<string | number, unknown>;
  let parent = copy;
  for (const key of path.slice(0, -1)) parent = parent[key] as Record<string | number, unknown>;
  mutate(parent, path[path.length - 1]);
  return copy;
}

/** A value of the wrong JSON type that Jackson cannot coerce into the documented type. */
function wrongType(s: Schema): unknown {
  // Decimals travel as strings but must still hold a number.
  if (s.format === "decimal") return "not-a-number";
  switch (s.type) {
    case "string": return { unexpected: "object" };
    case "integer": case "number": return "not-a-number";
    case "boolean": return "not-a-boolean";
    case "array": return "not-an-array";
    default: return "not-an-object";
  }
}

/** A string that violates the documented pattern (both patterns in the API: \S+ and ^[a-zA-Z][a-zA-Z0-9]*$). */
const PATTERN_BREAKER = "1 bad value#";

/**
 * One case per rule the request schema documents, each applied to an otherwise valid body so the backend has exactly
 * one reason to reject it. Fields are visited when required or present in the valid body; nested objects and the
 * first element of arrays of objects are visited too.
 */
export function bodyCases(schema: Schema, valid: unknown, prefix: (string | number)[] = [], depth = 0): BodyCase[] {
  const s = resolve(schema);
  const cases: BodyCase[] = [];
  if (!s.properties || depth > 3) return cases;
  const current = valid as Record<string, unknown>;
  const required = new Set(s.required ?? []);
  for (const [name, raw] of Object.entries(s.properties)) {
    const field = resolve(raw);
    const path = [...prefix, name];
    const label = path.join(".").replace(/\.(\d+)/g, "[$1]");
    const present = current && name in current;
    if (!present && !required.has(name)) continue;
    const add = (kind: BodyCase["kind"], rule: string, value?: unknown) => cases.push({
      key: `body.${label}.${kind}`, field: label, kind, rule,
      body: kind === "missing" ? setAt(valid, path, (p, k) => { delete p[k]; }) : setAt(valid, path, (p, k) => { p[k] = value; }),
    });
    if (required.has(name)) { add("missing", "required"); add("null", "required"); }
    add("type", `type ${field.type ?? "object"}`, wrongType(field));
    if (field.enum) add("enum", `enum [${field.enum.join(", ")}]`, "NOT_A_DOCUMENTED_VALUE");
    if (field.type === "string") {
      if ((field.minLength ?? 0) >= 1) add("empty", `minLength ${field.minLength}`, "");
      if (field.maxLength !== undefined) add("too-long", `maxLength ${field.maxLength}`, "a".repeat(field.maxLength + 1));
      if (field.pattern) add("pattern", `pattern ${field.pattern}`, PATTERN_BREAKER);
      if (field.format === "email") add("email", "format email", "not-an-email");
      if (field.format === "date-time") add("date-time", "format date-time", "not-a-date");
    }
    if (field.type === "integer" || field.type === "number" || field.format === "decimal") {
      if (field.minimum !== undefined) add("below-min", `minimum ${field.minimum}`, field.minimum - 1);
      if (field.maximum !== undefined) add("above-max", `maximum ${field.maximum}`, field.maximum + 1);
    }
    if (field.type === "array" && (field.minItems ?? 0) >= 1) add("no-items", `minItems ${field.minItems}`, []);
    if (!present) continue;
    const value = current[name];
    if (field.type === "array" && field.maxItems !== undefined && Array.isArray(value) && value.length)
      add("too-many", `maxItems ${field.maxItems}`, Array.from({ length: field.maxItems + 1 }, () => clone(value[0])));
    if (field.type === "array" && Array.isArray(value) && value.length && typeOf(value[0]) === "object" && field.items)
      cases.push(...bodyCases(field.items, valid, [...path, 0], depth + 1));
    else if (typeOf(value) === "object" && field.properties)
      cases.push(...bodyCases(field, valid, path, depth + 1));
  }
  return cases;
}

export interface QueryCase { key: string; field: string; kind: "missing" | "type" | "enum" | "below-min" | "date-time"; rule: string; drop?: string; value?: unknown }

/** Required query parameters must be enforced; typed ones must reject unconvertible values. */
export function queryCases(method: string, path: string, valid: Record<string, unknown>): QueryCase[] {
  const cases: QueryCase[] = [];
  for (const p of queryParameters(method, path)) {
    if (p.schema.$ref) continue; // springdoc's Pageable object: page/size/sort are plain params at runtime
    const s = resolve(p.schema);
    if (p.required) cases.push({ key: `query.${p.name}.missing`, field: p.name, kind: "missing", rule: "required", drop: p.name });
    if (s.enum) cases.push({ key: `query.${p.name}.enum`, field: p.name, kind: "enum", rule: `enum [${s.enum.join(", ")}]`, value: "NOT_A_DOCUMENTED_VALUE" });
    else if (s.type === "integer" || s.type === "boolean") cases.push({ key: `query.${p.name}.type`, field: p.name, kind: "type", rule: `type ${s.type}`, value: "abc" });
    if (s.type === "string" && s.format === "date-time")
      cases.push({ key: `query.${p.name}.date-time`, field: p.name, kind: "date-time", rule: "format date-time", value: "not-a-date" });
    if (s.type === "integer" && s.minimum !== undefined && p.name in valid)
      cases.push({ key: `query.${p.name}.below-min`, field: p.name, kind: "below-min", rule: `minimum ${s.minimum}`, value: s.minimum - 1 });
  }
  return cases;
}
