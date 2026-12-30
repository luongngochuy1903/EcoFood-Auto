import { randomUUID } from "node:crypto";
import { MongoClient, ObjectId, type Document } from "mongodb";
import { expect, type APIRequestContext } from "@playwright/test";
import { type Actor, call, env, expectStatus } from "./http";

/**
 * Provider state for the contract suite, built through the API only (no browser, no frontend, no mailbox):
 * onboarding uses the same POST /api/v1/tenants payload as the frontend; instead of the verification email the
 * Keycloak Admin API marks the new admin verified and sets a password — only in realms named after the run.
 * These helpers set up state; they assert nothing about the contract (that is lib/contract.ts).
 */

export interface Onboarded { tenantId: string; realm: string; clientId: string; domainUrl: string; email: string; name: string }

/** POST /tenants exactly like TenantOnboardingPage.buildPayload; a sub-tenant hangs under `master`. */
export function onboardPayload(name: string, partnerTypeCode: string, domainUrl: string, email: string, masterTenantId?: string) {
  return {
    tenantName: name, username: email, email, firstName: "Contract", lastName: "Admin", domainUrl, partnerTypeCode,
    tenantType: masterTenantId ? "SUB_TENANT" : "MASTER_TENANT",
    partyRelationships: masterTenantId ? [{ toTenantId: masterTenantId, relationshipTypeCode: "MASTER_TENANT" }] : [],
    contact: { contactPartyName: "Contract", contactPartyLastName: "Admin", communications: [{
      communicationChannelName: "PRIMARY", preferred: true,
      communicationDetails: [{ locationType: "OFFICE", preferred: true, isoCountryCode: "VN" }] }] },
  };
}

export const newEmail = () => randomUUID().replaceAll("-", "") + "@" + env("E2E_MAIL_DOMAIN");

export async function onboard(request: APIRequestContext, as: string, name: string, partnerTypeCode: string,
  domainUrl: string, masterTenantId?: string): Promise<Onboarded> {
  const email = newEmail();
  const created = await expectStatus(await call(request, { method: "POST", path: "tenants", as,
    data: onboardPayload(name, partnerTypeCode, domainUrl, email, masterTenantId) }), [200, 201]);
  const info = await expectStatus(await call(request, { path: "tenants/login-info", as: null, query: { domain: domainUrl } }), 200);
  expect(info.tenantId).toBe(created.tenantId);
  return { tenantId: created.tenantId, realm: info.realm, clientId: info.clientId, domainUrl, email, name };
}

/** Keycloak password grant on the tenant's public client (direct access grants are enabled on every tenant client). */
export async function keycloakLogin(request: APIRequestContext, realm: string, clientId: string, username: string, password: string) {
  const response = await request.post(new URL(`/realms/${encodeURIComponent(realm)}/protocol/openid-connect/token`,
    env("E2E_KEYCLOAK_URL")).href, { form: { grant_type: "password", client_id: clientId, username, password, scope: "openid email" } });
  expect(response.status(), `Keycloak login ${username} @ ${realm}`).toBe(200);
  return (await response.json()).access_token as string;
}

/** Keycloak login → POST /api/v1/auth/exchange, the exchange the frontend does after its own login. */
export async function apiLogin(request: APIRequestContext, realm: string, clientId: string, username: string, password: string): Promise<Actor> {
  const keycloakToken = await keycloakLogin(request, realm, clientId, username, password);
  const body = await expectStatus(await call(request, { method: "POST", path: "auth/exchange", as: null, data: { accessToken: keycloakToken } }), 200);
  const claims = JSON.parse(Buffer.from(body.accessToken.split(".")[1], "base64url").toString());
  return { accessToken: body.accessToken, refreshToken: body.refreshToken, userId: claims.sub, tenantId: claims.tenantId, roles: claims.roles ?? [] };
}

/** The ECO Admin (E2E_ADMIN_EMAIL) through the ECO root tenant's realm. */
export async function ecoAdminLogin(request: APIRequestContext) {
  const root = await expectStatus(await call(request, { path: "tenants/root", as: null }), 200);
  const info = await expectStatus(await call(request, { path: "tenants/login-info", as: null, query: { domain: root.domainUrl } }), 200);
  return apiLogin(request, info.realm, info.clientId, env("E2E_ADMIN_EMAIL"), env("E2E_ADMIN_PASSWORD"));
}

export async function keycloakAdminToken(request: APIRequestContext) {
  const response = await request.post(new URL("/realms/master/protocol/openid-connect/token", env("E2E_KEYCLOAK_URL")).href, {
    form: { grant_type: "password", client_id: "admin-cli",
      username: env("E2E_KEYCLOAK_ADMIN_USERNAME"), password: env("E2E_KEYCLOAK_ADMIN_PASSWORD") },
  });
  expect(response.status(), "Keycloak admin login (realm master, admin-cli)").toBe(200);
  return (await response.json()).access_token as string;
}

/** Replaces "click the verification link + set a password": verified email, no required actions, a known password. */
export async function activateAdmin(request: APIRequestContext, runId: string, tenant: Onboarded) {
  if (!tenant.realm.startsWith(runId)) throw new Error(`Refusing to touch realm ${tenant.realm}: not owned by run ${runId}`);
  const token = await keycloakAdminToken(request);
  const admin = (path: string) => new URL(`/admin/realms/${encodeURIComponent(tenant.realm)}${path}`, env("E2E_KEYCLOAK_URL")).href;
  const headers = { Authorization: `Bearer ${token}` };
  let userId = "";
  await expect.poll(async () => {
    const users = await (await request.get(admin("/users"), { headers, params: { email: tenant.email, exact: "true" } })).json();
    userId = users[0]?.id ?? "";
    return userId;
  }, { message: "Keycloak user of " + tenant.email, timeout: 30_000 }).not.toBe("");
  expect((await request.put(admin(`/users/${userId}`), { headers, data: { emailVerified: true, requiredActions: [] } })).status()).toBe(204);
  const password = randomUUID() + "aB9!";
  expect((await request.put(admin(`/users/${userId}/reset-password`), { headers,
    data: { type: "password", value: password, temporary: false } })).status()).toBe(204);
  return password;
}

// ---------------------------------------------------------------- customer account

export interface CustomerLogin { email: string; password: string; tenantId: string; realm: string; clientId: string; keycloakId: string }

/** The customer portal's login configuration: its tenant (default-tenant) and that tenant's Keycloak realm/client. */
export async function customerPortal(request: APIRequestContext): Promise<{ tenantId: string; realm: string; clientId: string }> {
  const { tenantId } = await expectStatus(await call(request, { path: "auth/customers/default-tenant", as: null }), 200);
  const config = await expectStatus(await call(request, { path: "auth/customers/config", as: null, query: { tenantId } }), 200);
  return { tenantId, realm: config.realm, clientId: config.clientId };
}

/** An email recognised as this run's by the teardown: it starts with the run ID. */
export const customerEmail = (runId: string) => `${runId}c${randomUUID().slice(0, 8)}@${env("E2E_MAIL_DOMAIN")}`.toLowerCase();

/**
 * Makes the customer account created by a sale usable. A sale on a Sale Orchestrator with createCustomer, whose
 * invoiceHolder.email is `email`, creates the Customer under the backend's customer-portal onboarding tenant and queues
 * an invitation; the backend then provisions the Keycloak user asynchronously. Instead of the verification email +
 * first-login password change, the Keycloak Admin API marks only this user verified and sets a password.
 * The email must start with the run ID (see customerEmail): that is how the teardown recognises the account as this run's.
 */
export async function activateCustomer(request: APIRequestContext, email: string): Promise<CustomerLogin> {
  const { tenantId, ...config } = await customerPortal(request);
  const token = await keycloakAdminToken(request);
  const admin = (path: string) => new URL(`/admin/realms/${encodeURIComponent(config.realm)}${path}`, env("E2E_KEYCLOAK_URL")).href;
  const headers = { Authorization: `Bearer ${token}` };
  let keycloakId = "";
  await expect.poll(async () => {
    const users = await (await request.get(admin("/users"), { headers, params: { email, exact: "true" } })).json();
    keycloakId = users[0]?.id ?? "";
    return keycloakId;
  }, { message: "Keycloak user of " + email, timeout: 60_000, intervals: [1000, 2000, 5000] }).not.toBe("");
  // The customer-portal realm's user profile requires firstName/lastName: without them Keycloak refuses the login
  // ("account is not fully set up"). The portal collects them on first login; the test sets them here.
  expect((await request.put(admin(`/users/${keycloakId}`), { headers,
    data: { email, firstName: "Contract", lastName: "Customer", emailVerified: true, requiredActions: [] } })).status()).toBe(204);
  const password = randomUUID() + "aB9!";
  expect((await request.put(admin(`/users/${keycloakId}/reset-password`), { headers,
    data: { type: "password", value: password, temporary: false } })).status()).toBe(204);
  return { email, password, tenantId, realm: config.realm, clientId: config.clientId, keycloakId };
}

/** The customer portal's login: Keycloak password grant → POST /auth/customers/bootstrap → POST /auth/exchange. */
export async function customerLogin(request: APIRequestContext, c: CustomerLogin): Promise<Actor> {
  const keycloakToken = await keycloakLogin(request, c.realm, c.clientId, c.email, c.password);
  await expectStatus(await call(request, { method: "POST", path: "auth/customers/bootstrap", as: null,
    data: { accessToken: keycloakToken, tenantId: c.tenantId, register: false } }), 200);
  const body = await expectStatus(await call(request, { method: "POST", path: "auth/exchange", as: null, data: { accessToken: keycloakToken } }), 200);
  const claims = JSON.parse(Buffer.from(body.accessToken.split(".")[1], "base64url").toString());
  return { accessToken: body.accessToken, refreshToken: body.refreshToken, userId: claims.sub, tenantId: claims.tenantId, roles: claims.roles ?? [] };
}

// ---------------------------------------------------------------- business fixtures

let counter = 0;
/** A name unique within the run, recognisable as test data (starts with the run ID). */
export const uniqueName = (runId: string, label: string) => `${runId}-${label}-${++counter}-${randomUUID().slice(0, 4)}`;
/** A code (UPPER_SNAKE) unique within the run, starting with the run ID: the teardown deletes shared catalog entries by it. */
export const uniqueCode = (runId: string, label: string) => `${runId}_${label}_${++counter}_${randomUUID().slice(0, 4)}`.toUpperCase();

export const CURRENCY = "USD";
export const QUARTER = (() => { const now = new Date(); return { year: now.getFullYear(), quarter: Math.floor(now.getMonth() / 3) + 1 }; })();

export const productBody = (name: string) => ({ type: "STANDALONE", name, category: "Main dishes" });

export function propositionDefinition(name: string, partnerId: string) {
  return {
    name, currency: CURRENCY, distributionPartnerIds: [partnerId],
    expectMetrics: [{ year: QUARTER.year, quarter: QUARTER.quarter, revenue: 1000 }],
    partnerMetrics: [{ tenantId: partnerId, expectMetrics: [{ year: QUARTER.year, quarter: QUARTER.quarter, revenue: 400 }] }],
    enterpriseProfitShare: 60, platformProfitShare: 10, distributionProfitShare: 30,
  };
}

export function planBody(name: string, productId: string, productVersion: number, partnerId: string, expectedRevision: number) {
  return {
    expectedRevision, productId, productVersion, name, regionIds: ["VN"], tenantIds: [partnerId],
    costing: { ingredientCost: 1, packagingCost: 1, laborCost: 1, operationCost: 1, marketingFee: 1, currency: CURRENCY },
    pricing: { sellingPrice: 100, currency: CURRENCY },
  };
}

export const saleBody = (planId: string, quantity = 1, invoiceHolder?: Record<string, string>) => ({
  transaction: { invoices: [{ ...(invoiceHolder ? { invoiceHolder } : {}), items: [{ planId, quantity }] }] },
});

type Who = { request: APIRequestContext; as: string; runId: string };

export async function createProduct({ request, as, runId }: Who) {
  return expectStatus(await call(request, { method: "POST", path: "products", as, data: productBody(uniqueName(runId, "prd")) }), 201);
}

export async function submitProduct({ request, as }: Who, id: string) {
  return expectStatus(await call(request, { method: "POST", path: `products/${id}/submit`, as }), 200);
}

/** DRAFT → submit → approve; returns the APPROVED product. */
export async function createApprovedProduct(who: Who) {
  const product = await createProduct(who);
  const submitted = await submitProduct(who, product.id);
  return expectStatus(await call(who.request, { method: "POST", as: who.as,
    path: `products/${product.id}/processes/${submitted.version}/approve`, data: {} }), 200);
}

export async function createProposition(who: Who, productId: string, partnerId: string) {
  return expectStatus(await call(who.request, { method: "POST", path: "propositions", as: who.as,
    data: { productIds: [productId], definition: propositionDefinition(uniqueName(who.runId, "pro"), partnerId) } }), 201);
}

export async function propositionRevision({ request, as }: Who, propositionId: string) {
  return (await expectStatus(await call(request, { path: "propositions/" + propositionId, as }), 200)).revision as number;
}

/** Adds a DRAFT plan to the proposition; returns the plan. */
export async function createPlan(who: Who, propositionId: string, productId: string, productVersion: number, partnerId: string) {
  const name = uniqueName(who.runId, "plan");
  const proposition = await expectStatus(await call(who.request, { method: "POST", path: `propositions/${propositionId}/plans`, as: who.as,
    data: planBody(name, productId, productVersion, partnerId, await propositionRevision(who, propositionId)) }), 201);
  return proposition.plans.find((p: { name: string }) => p.name === name) as { id: string; version: number };
}

export async function submitPlan(who: Who, propositionId: string, planId: string) {
  return expectStatus(await call(who.request, { method: "POST", as: who.as, path: `propositions/${propositionId}/plans/${planId}/submit`,
    data: { expectedRevision: await propositionRevision(who, propositionId) } }), 200);
}

/** DRAFT plan → submit → approve; returns the APPROVED plan. */
export async function createApprovedPlan(who: Who, propositionId: string, productId: string, productVersion: number, partnerId: string) {
  const plan = await createPlan(who, propositionId, productId, productVersion, partnerId);
  const submitted = await submitPlan(who, propositionId, plan.id);
  const approved = await expectStatus(await call(who.request, { method: "POST", as: who.as,
    path: `propositions/${propositionId}/plans/${plan.id}/approve`, data: { expectedRevision: submitted.revision } }), 200);
  return approved.plans.find((p: { id: string }) => p.id === plan.id) as { id: string; version: number };
}

// ---------------------------------------------------------------- cleanup

/**
 * Ecofood collections a flow writes to, each with the stored field names (snake_case or camelCase, as persisted)
 * through which a document points at a tenant, user, product, plan... of this run. Shared catalogs (role,
 * permission, sequence) are never touched.
 */
const RUN_REFERENCES: Record<string, string[]> = {
  tenant: ["_id", "party_to_party_relation.to_party_identifier"],
  enterprise: ["_id"],
  app_user: ["_id", "party_to_party_relation.to_party_identifier"],
  user_role: ["user_identifier", "tenant_identifier"],
  user_group_entity: ["user_identifier"],
  group: ["_id", "party_to_party_relation.to_party_identifier"],
  group_entity: ["group_identifier"],
  group_role: ["group_identifier"],
  product: ["_id", "enterprise_identifier"],
  product_process: ["product_identifier"],
  product_version: ["product_identifier"],
  product_audit: ["product_identifier"],
  product_costing_attribute: ["productProcessId"],
  product_definition_attribute: ["productProcessId"],
  product_overview_attribute: ["productProcessId"],
  proposition: ["_id", "enterpriseId", "owningTenantId"],
  orchestrator: ["_id", "tenantId", "propositionId"],
  invoice: ["_id", "tenantId", "distributionPartnerId"],
  submission: ["tenantId"],
  actual_metrics: ["tenantId", "propositionId"],
  notification: ["tenantId", "recipientUserId", "submissionId"],
  notification_read: ["tenantId", "userId", "notificationId"],
  complaint: ["tenantId", "invoiceId"],
  file: ["tenant_id"],
  audit_events: ["tenantId"],
};

/**
 * E2E_ENV_MODE=existing: deletes what this run created in Mongo. Starts from the IDs in records, then follows
 * references (tenant → users, products, propositions, invoices...) until nothing new matches. Only documents
 * pointing at this run's own fresh IDs can match. Keycloak: see purgeRunRealms.
 */
export async function purgeRunData(runId: string, records: Record<string, string>, requestIds: string[]) {
  const ids = new Set(Object.entries(records)
    .filter(([key, value]) => key !== "runId" && OBJECT_ID.test(value)).map(([, value]) => value.toLowerCase()));
  const deleted: Record<string, number> = {};
  if (!ids.size && !requestIds.length) return deleted;
  const client = await MongoClient.connect(env("E2E_MONGO_URI"));
  try {
    const db = client.db(env("E2E_MONGO_DATABASE"));
    // Tenants named after the run (e.g. sub-tenants onboarded by a test) are the run's too, even if not in records:
    // a rerun after an interrupted cleanup still finds their users.
    const named = await db.collection("tenant").find({ tenant_name: new RegExp("^" + runId) }).project({ _id: 1 }).limit(501).toArray();
    if (named.length > 500) throw new Error(`Cleanup refused: over 500 tenants named after run ${runId}`);
    named.forEach(doc => ids.add(String(doc._id).toLowerCase()));
    // Customer accounts of the run (shared customer-portal tenant): their email starts with the run ID.
    const customers = await db.collection("app_user").find({ email: new RegExp("^" + runId, "i") }).project({ _id: 1 }).limit(101).toArray();
    if (customers.length > 100) throw new Error(`Cleanup refused: over 100 customer accounts match run ${runId}`);
    customers.forEach(doc => ids.add(String(doc._id).toLowerCase()));
    for (let pass = 0, before = -1; pass < 8 && ids.size !== before; pass++) {
      before = ids.size;
      const values = [...ids].flatMap(id => [id, new ObjectId(id)]);
      for (const [name, fields] of Object.entries(RUN_REFERENCES)) {
        // Safety cap: a run only creates a handful of documents per collection, except audit rows (one per request).
        const cap = name === "audit_events" ? 20_000 : 500;
        const docs = await db.collection(name)
          .find({ $or: fields.map(field => ({ [field]: { $in: values } })) }).limit(cap + 1).toArray();
        if (docs.length > cap) throw new Error(`Cleanup refused: over ${cap} ${name} documents match run ${runId}`);
        const owned = docs.filter(doc => ownedByRun(name, doc, ids, runId));
        if (!owned.length) continue;
        owned.forEach(doc => { if (OBJECT_ID.test(String(doc._id))) ids.add(String(doc._id).toLowerCase()); });
        const result = await db.collection(name).deleteMany({ _id: { $in: owned.map(doc => doc._id) } });
        deleted[name] = (deleted[name] ?? 0) + result.deletedCount;
      }
    }
    // Shared catalogs: only roles/permissions/groups whose name or code starts with the run ID (created by this run).
    const prefix = new RegExp("^" + runId, "i");
    const catalog: [string, string, string][] = [["role", "role_name", "role_code"], ["permission", "permission_name", "permission_code"],
      ["group", "group_name", "group_code"], ["group_role", "name", "code"]];
    const catalogIds: ObjectId[] = [];
    for (const [name, nameField, codeField] of catalog) {
      const docs = await db.collection(name).find({ $or: [{ [nameField]: prefix }, { [codeField]: prefix }] }).limit(501).toArray();
      if (docs.length > 500) throw new Error(`Cleanup refused: over 500 ${name} documents match run ${runId}`);
      if (!docs.length) continue;
      catalogIds.push(...docs.map(doc => doc._id));
      deleted[name] = (deleted[name] ?? 0) + (await db.collection(name).deleteMany({ _id: { $in: docs.map(doc => doc._id) } })).deletedCount;
    }
    if (catalogIds.length) {
      const refs = [...catalogIds, ...catalogIds.map(String)];
      for (const [name, field] of [["role_permission", "role_identifier"], ["group_role", "group_identifier"], ["group_entity", "group_identifier"]]) {
        const result = await db.collection(name).deleteMany({ [field]: { $in: refs } });
        if (result.deletedCount) deleted[name] = (deleted[name] ?? 0) + result.deletedCount;
      }
    }
    // Audit rows of this run's own requests, including those logged under the ECO tenant (e.g. onboarding).
    if (requestIds.length) {
      const audit = await db.collection("audit_events").deleteMany({ requestId: { $in: requestIds } });
      deleted.audit_events = (deleted.audit_events ?? 0) + audit.deletedCount;
    }
  } finally {
    await client.close();
  }
  return deleted;
}

/**
 * Deletes the run's Keycloak realm(s): the Enterprise realm, which a sub-tenant partner shares, plus the partner's
 * own realm when it has one. Deleting a realm removes its users and client too. Only realms named after runId.
 */
export async function purgeRunRealms(request: APIRequestContext, runId: string, records: Record<string, string>) {
  const realms = [...new Set(Object.entries(records).filter(([key]) => key.endsWith("Realm")).map(([, realm]) => realm).filter(Boolean))];
  const deleted: Record<string, number> = {};
  if (!realms.length) return deleted;
  const keycloak = env("E2E_KEYCLOAK_URL");
  const login = await request.post(new URL("/realms/master/protocol/openid-connect/token", keycloak).href, {
    form: { grant_type: "password", client_id: "admin-cli",
      username: env("E2E_KEYCLOAK_ADMIN_USERNAME"), password: env("E2E_KEYCLOAK_ADMIN_PASSWORD") },
  });
  expect(login.status(), "Keycloak admin login (realm master, admin-cli)").toBe(200);
  const { access_token: token } = await login.json();
  for (const realm of realms) {
    if (!realm.startsWith(runId) || realm === "master")
      throw new Error(`Cleanup refused: realm ${realm} does not belong to run ${runId}`);
    const response = await request.delete(new URL("/admin/realms/" + encodeURIComponent(realm), keycloak).href,
      { headers: { Authorization: `Bearer ${token}` } });
    expect([204, 404], `DELETE Keycloak realm ${realm}`).toContain(response.status());
    deleted["keycloak realm " + realm] = response.status() === 204 ? 1 : 0;
  }
  return deleted;
}

/**
 * The run's customer accounts (created by the sales of the setup) live in the shared
 * customer-portal realm, which must stay: only users whose username starts with the run ID are deleted.
 */
export async function purgeRunCustomer(request: APIRequestContext, runId: string, records: Record<string, string>) {
  const realm = records.customerRealmName;
  if (!realm) return {};
  const token = await keycloakAdminToken(request);
  const base = new URL(`/admin/realms/${encodeURIComponent(realm)}/users`, env("E2E_KEYCLOAK_URL")).href;
  const headers = { Authorization: `Bearer ${token}` };
  const found: { id: string; username?: string }[] = await (await request.get(base, { headers, params: { search: runId, max: 101 } })).json();
  const owned = found.filter(user => String(user.username ?? "").toLowerCase().startsWith(runId.toLowerCase()));
  if (owned.length > 100) throw new Error(`Cleanup refused: over 100 customer users match run ${runId} in ${realm}`);
  let deleted = 0;
  for (const user of owned) {
    const response = await request.delete(`${base}/${encodeURIComponent(user.id)}`, { headers });
    expect([204, 404], `DELETE Keycloak customer ${user.username}`).toContain(response.status());
    if (response.status() === 204) deleted++;
  }
  return { ["keycloak customer " + realm]: deleted };
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Tenants: only this run's (named after runId), never ECO. Users: only those whose every tenant is this run's. */
function ownedByRun(collection: string, doc: Document, ids: Set<string>, runId: string) {
  if (collection === "tenant")
    return doc.partner_type?.partner_type_code !== "ECO" && String(doc.tenant_name ?? "").startsWith(runId);
  // The run's customer lives under the shared customer-portal tenant: recognised by its email, which starts with the run ID.
  if (collection === "app_user" && String(doc.email ?? "").toLowerCase().startsWith(runId.toLowerCase())) return true;
  if (collection === "app_user")
    return (doc.party_to_party_relation ?? []).every((r: { to_party_identifier?: unknown }) =>
      r.to_party_identifier == null || ids.has(String(r.to_party_identifier)));
  return true;
}
