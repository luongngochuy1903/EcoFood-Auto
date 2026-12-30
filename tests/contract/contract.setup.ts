import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type APIRequestContext, expect, test as setup } from "@playwright/test";
import {
  activateAdmin, apiLogin, createApprovedPlan, activateCustomer, createApprovedProduct, createProposition, customerEmail, customerLogin, customerPortal, ecoAdminLogin, onboard,
  saleBody, uniqueName,
} from "./lib/fixtures";
import { REQUEST_IDS_FILE, STATE_FILE, type State, call, expectStatus, saveState } from "./lib/http";

/**
 * Provider state for the contract suite, created through the API by the current code (Mongo may hold legacy data
 * that no longer matches it): a fresh Enterprise (onboarded by the ECO Admin) with its Ecosystem Partner, an APPROVED
 * product, a proposition with an APPROVED plan, a sale orchestrator, one invoice and one Data Access Rule.
 * Then a customer account (see customer()), its invoice, a TENANT complaint on it and the notification it produces.
 * The state is saved after every step so the teardown also deletes a partial run.
 */
setup("contract · provider state", async ({ request }) => {
  setup.setTimeout(240_000);
  const runId = "e2e" + randomUUID().slice(0, 8);
  const s = { runId, records: { runId } } as State;
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(REQUEST_IDS_FILE, "");
  saveState(s);
  try {
    s.eco = { ...await ecoAdminLogin(request) };
    const root = await expectStatus(await call(request, { path: "tenants/root", as: null }), 200);

    const enterprise = await onboard(request, s.eco.accessToken, runId, "ENTERPRISE", `${runId}.${root.domainUrl}`);
    Object.assign(s.records, { enterpriseTenantId: enterprise.tenantId, enterpriseRealm: enterprise.realm });
    saveState(s);
    const enterprisePassword = await activateAdmin(request, runId, enterprise);
    const enterpriseActor = await apiLogin(request, enterprise.realm, enterprise.clientId, enterprise.email, enterprisePassword);
    const detail = await expectStatus(await call(request, { path: "tenants/" + enterprise.tenantId, as: s.eco.accessToken }), 200);
    s.records.enterpriseId = detail.enterpriseId;
    s.enterprise = { ...enterpriseActor, ...enterprise, password: enterprisePassword, enterpriseId: detail.enterpriseId };
    expect(enterpriseActor.roles).toContain("ENTERPRISE_ADMIN");
    saveState(s);

    const partner = await onboard(request, s.enterprise.accessToken, runId + "p", "ECOSYSTEM_PARTNER",
      `${enterprise.domainUrl}/${runId}p`, enterprise.tenantId);
    Object.assign(s.records, { partnerTenantId: partner.tenantId, partnerRealm: partner.realm });
    saveState(s);
    const partnerPassword = await activateAdmin(request, runId, partner);
    s.partner = { ...await apiLogin(request, partner.realm, partner.clientId, partner.email, partnerPassword), ...partner, password: partnerPassword };
    saveState(s);

    const who = { request, as: s.enterprise.accessToken, runId };
    const product = await createApprovedProduct(who);
    const proposition = await createProposition(who, product.id, partner.tenantId);
    const plan = await createApprovedPlan(who, proposition.id, product.id, product.version, partner.tenantId);
    const orchestrator = await expectStatus(await call(request, { method: "POST", as: s.partner.accessToken,
      path: `propositions/${proposition.id}/sale-orchestrators`, data: { name: uniqueName(runId, "orc"), planIds: [plan.id] } }), 201);
    await expectStatus(await call(request, { method: "POST", path: "sales/transactions", as: s.partner.accessToken, data: saleBody(plan.id) }), 200);
    const invoices = await expectStatus(await call(request, { path: "transactions", as: s.partner.accessToken, query: { size: 1 } }), 200);
    const dar = await expectStatus(await call(request, { method: "POST", path: "data-access-rules", as: s.enterprise.accessToken, data: {
      ruleName: uniqueName(runId, "dar"), description: "contract", businessEntityId: partner.tenantId, accessLevel: "FULL_ACCESS",
      accessEntityTypes: ["BUSINESS_DASHBOARD", "INVOICE_DASHBOARD"], userIds: [s.enterprise.userId, s.partner.userId] } }), 201);
    const roles = await expectStatus(await call(request, { path: "roles/directory", as: s.eco.accessToken }), 200);
    const permissions = await expectStatus(await call(request, { path: "permissions/directory", as: s.eco.accessToken }), 200);
    s.ids = {
      productId: product.id, productVersion: product.version, propositionId: proposition.id, planId: plan.id,
      orchestratorId: orchestrator.id, invoiceId: invoices.content[0].id, darId: dar.id,
      // Not an ECO role: USR-ASSIGN grants it as the Enterprise admin, who may not grant platform roles.
      roleId: roles.find((r: { code: string }) => !r.code.startsWith("ECO_")).id, permissionId: permissions[0].id,
      customerInvoiceId: "", complaintId: "", complaintEventId: "", notificationId: "",
    };
    saveState(s);
    try {
      await customer(request, s, { proposition: proposition.id, product: product.id, version: product.version });
    } catch (error) {
      // Customer cases then fail with this reason; every other case still runs.
      s.customerError = String(error instanceof Error ? error.message : error).slice(0, 500);
    }
  } finally {
    saveState(s);
  }
});

/**
 * The customer flow a distribution partner drives: a sale on a Sale Orchestrator with createCustomer whose
 * invoiceHolder.email is the customer's email (the backend creates the Customer, links the invoice to it and queues the
 * invitation), then the customer signs in to the customer portal and files a TENANT complaint on that invoice. A TENANT
 * complaint is queued to the invoice's tenant (the run's partner), never to ECO.
 * COMPLAINT_CREATED notifies the partner Admins without any configuration, so that complaint produces a notification.
 */
async function customer(request: APIRequestContext, s: State, from: { proposition: string; product: string; version: number }) {
  const who = { request, as: s.partner.accessToken, runId: s.runId };
  const email = customerEmail(s.runId);
  // Recorded before the account exists, so that the teardown finds it even if a later step fails.
  Object.assign(s.records, { customerEmail: email, customerRealmName: (await customerPortal(request)).realm });
  saveState(s);
  const plan = await createApprovedPlan({ ...who, as: s.enterprise.accessToken }, from.proposition, from.product, from.version, s.partner.tenantId);
  await expectStatus(await call(request, { method: "POST", as: s.partner.accessToken, path: `propositions/${from.proposition}/sale-orchestrators`,
    data: { name: uniqueName(s.runId, "orc"), planIds: [plan.id], createCustomer: true } }), 201);
  await expectStatus(await call(request, { method: "POST", path: "sales/transactions", as: s.partner.accessToken,
    data: saleBody(plan.id, 1, { email, firstName: "Contract", lastName: "Customer" }) }), 200);
  const created = await activateCustomer(request, email);
  s.records.customerKeycloakId = created.keycloakId;
  s.customer = { ...created, ...await customerLogin(request, created) };
  s.records.customerUserId = s.customer.userId;
  saveState(s);

  const items = (body: any) => (Array.isArray(body) ? body : body?.content ?? body?.items ?? []) as { id: string }[];
  const invoices = items(await expectStatus(await call(request, { path: "customers/me/invoices", as: s.customer.accessToken, query: { page: 0, size: 20 } }), 200));
  expect(invoices.length, "the sale with invoiceHolder.email is linked to the customer").toBeGreaterThan(0);
  s.ids.customerInvoiceId = invoices[0].id;
  const complaint = await expectStatus(await call(request, { method: "POST", path: "customers/me/complaints", as: s.customer.accessToken,
    data: { complaintType: "TENANT", invoiceId: s.ids.customerInvoiceId, subject: "Contract", description: "Contract test", requestId: randomUUID() } }), 201);
  s.ids.complaintId = (complaint.complaint ?? complaint).id;
  const events = items(await expectStatus(await call(request, { path: `customers/me/complaints/${s.ids.complaintId}/events`, as: s.customer.accessToken }), 200));
  s.ids.complaintEventId = events[0]?.id ?? "";
  saveState(s);
  // Notifications are generated asynchronously from the complaint's submission.
  const deadline = Date.now() + 30_000;
  while (!s.ids.notificationId && Date.now() < deadline) {
    const page = items(await expectStatus(await call(request, { path: "notifications", as: s.partner.accessToken, query: { page: 0, size: 20 } }), 200));
    s.ids.notificationId = page[0]?.id ?? "";
    if (!s.ids.notificationId) await new Promise(resolve => setTimeout(resolve, 2_000));
  }
}
