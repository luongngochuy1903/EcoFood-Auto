import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type APIRequestContext, type APIResponse } from "@playwright/test";

/**
 * Plain HTTP to the backend (E2E_API_URL). No browser, no frontend: the contract suite talks to the provider only.
 * Every response's X-Request-Id is recorded so the teardown can delete the audit_events rows this run produced.
 */

const AUTH_DIR = join(__dirname, "..", "..", "..", ".auth");
export const STATE_FILE = join(AUTH_DIR, "contract-state.json");
export const REQUEST_IDS_FILE = join(AUTH_DIR, "contract-request-ids.txt");

export function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing test configuration: ${name}`);
  return value;
}

export type ActorName = "eco" | "enterprise" | "partner" | "customer";

export interface Actor {
  accessToken: string;
  refreshToken: string;
  userId: string;
  tenantId: string;
  roles: string[];
}

/** Provider state the setup creates through the API; every ID here belongs to this run. */
export interface State {
  runId: string;
  /** Why the customer part of the setup failed (customer cases then fail with it). */
  customerError?: string;
  /** Tenant / enterprise IDs and Keycloak realms of the run: the teardown deletes everything that hangs off them. */
  records: Record<string, string>;
  eco: Actor;
  enterprise: Actor & { enterpriseId: string; name: string; domainUrl: string; email: string; realm: string; clientId: string; password: string };
  partner: Actor & { name: string; domainUrl: string; email: string; realm: string; clientId: string; password: string };
  /**
   * A customer account created by a sale of the setup (invoiceHolder.email on an orchestrator with createCustomer), under the
   * backend's customer-portal onboarding tenant. tenantId is that tenant; realm/clientId are its Keycloak login.
   */
  customer: Actor & { email: string; realm: string; clientId: string; password: string; keycloakId: string };
  ids: {
    productId: string; productVersion: number; propositionId: string; planId: string;
    orchestratorId: string; invoiceId: string; darId: string; roleId: string; permissionId: string;
    /** The customer's invoice (sold by the partner with invoiceHolder.email = the customer's email), its TENANT
     * complaint (queued to the partner tenant) and the notification that complaint produced ("" if none arrived). */
    customerInvoiceId: string; complaintId: string; complaintEventId: string; notificationId: string;
  };
}

const actor = { accessToken: "placeholder", refreshToken: "placeholder", userId: "000000000000000000000001", tenantId: "000000000000000000000002", roles: [] };
const login = { name: "placeholder", domainUrl: "placeholder.localhost", email: "placeholder@example.com", realm: "placeholder", clientId: "placeholder", password: "placeholder" };
/**
 * Same shape as the real state, used while Playwright collects tests (before the setup has run) so request bodies can
 * be built to enumerate their cases. Never sent to the backend.
 */
export const PLACEHOLDER_STATE: State = {
  runId: "placeholder", records: {},
  eco: actor, enterprise: { ...actor, ...login, enterpriseId: "000000000000000000000003" }, partner: { ...actor, ...login },
  customer: { ...actor, email: login.email, realm: login.realm, clientId: login.clientId, password: login.password, keycloakId: "placeholder" },
  ids: {
    productId: "000000000000000000000004", productVersion: 1, propositionId: "000000000000000000000005",
    planId: "000000000000000000000006", orchestratorId: "000000000000000000000007", invoiceId: "000000000000000000000008",
    darId: "000000000000000000000009", roleId: "00000000000000000000000a", permissionId: "00000000000000000000000b",
    customerInvoiceId: "00000000000000000000000d", complaintId: "00000000000000000000000e", complaintEventId: "00000000000000000000000f",
    notificationId: "000000000000000000000010",
  },
};

export function state(): State {
  if (!existsSync(STATE_FILE)) throw new Error("Run the contract-setup project first (no " + STATE_FILE + ")");
  return JSON.parse(readFileSync(STATE_FILE, "utf8"));
}

export function saveState(value: Partial<State>) {
  writeFileSync(STATE_FILE, JSON.stringify(value, null, 2));
}

export function tokenOf(actor: ActorName | null | string): string | null {
  if (actor === null) return null;
  if (actor === "customer") {
    const s = state();
    if (!s.customer?.accessToken) throw new Error("Customer setup failed: " + (s.customerError ?? "no customer account"));
    return s.customer.accessToken;
  }
  if (actor === "eco" || actor === "enterprise" || actor === "partner") return state()[actor].accessToken;
  return actor;
}

export function readRequestIds() {
  return existsSync(REQUEST_IDS_FILE)
    ? [...new Set(readFileSync(REQUEST_IDS_FILE, "utf8").split(/\r?\n/).filter(Boolean))] : [];
}

/** The customer-side IDs of the state; fails the case with the setup's reason when the customer setup did not finish. */
export function customerIds(s: State) {
  if (s.customerError || (s.runId !== "placeholder" && !s.customer?.accessToken))
    throw new Error("Customer setup failed: " + (s.customerError ?? "no customer account"));
  return s.ids;
}

/** A well-formed ObjectId that no document has. */
export const MISSING_ID = "000000000000000000000000";
export const MALFORMED_ID = "not-an-object-id";
/** Complaints (and their events) are identified by a SHA-256 hex string: the well-formed ID no complaint has. */
export const MISSING_HASH = "0".repeat(64);
/** A JWT with a valid shape whose signature the backend never issued. */
export const FORGED_TOKEN = [
  Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
  Buffer.from(JSON.stringify({ sub: MISSING_ID, tenantId: MISSING_ID, exp: 4102444800 })).toString("base64url"),
  "c2lnbmF0dXJl",
].join(".");

export type Method = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
export type Query = Record<string, string | number | boolean | (string | number)[]>;

export interface Call {
  method?: Method;
  /** Absolute API path, e.g. /api/v1/products/123 (a path without leading slash is taken under /api/v1/). */
  path: string;
  /** Actor name, raw bearer token, or null for no Authorization header. */
  as: ActorName | string | null;
  query?: Query;
  /** JSON body. */
  data?: unknown;
  /** Raw body sent as-is with `contentType` (default application/json). */
  raw?: string;
  contentType?: string;
  multipart?: Record<string, string | { name: string; mimeType: string; buffer: Buffer }>;
}

export async function call(request: APIRequestContext, c: Call): Promise<APIResponse> {
  const url = new URL(c.path.startsWith("/") ? c.path : "/api/v1/" + c.path, env("E2E_API_URL"));
  for (const [key, value] of Object.entries(c.query ?? {}))
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(key, String(item));
  const headers: Record<string, string> = {};
  const token = tokenOf(c.as);
  // A value with a scheme (e.g. "Catalog <credential>" for the external catalog API) is sent as-is.
  if (token) headers.Authorization = token.includes(" ") ? token : `Bearer ${token}`;
  if (c.raw !== undefined) headers["Content-Type"] = c.contentType ?? "application/json";
  const response = await request.fetch(url.href, {
    method: c.method ?? "GET", headers, maxRedirects: 0, failOnStatusCode: false,
    data: c.raw ?? c.data, multipart: c.multipart,
  });
  const id = response.headers()["x-request-id"];
  if (id) appendFileSync(REQUEST_IDS_FILE, id + "\n");
  return response;
}

/** Parsed JSON body (null when empty, raw text when not JSON). */
export async function bodyOf(response: APIResponse) {
  const text = await response.text();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}

/** Asserts the status (fixtures only) and returns the parsed body. */
export async function expectStatus(response: APIResponse, status: number | number[]) {
  const text = await response.text();
  const allowed = Array.isArray(status) ? status : [status];
  expect(allowed, `${response.url()} → ${response.status()}: ${text.slice(0, 500)}`).toContain(response.status());
  if (!text) return null;
  try { return JSON.parse(text); } catch { return text; }
}
