import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { expect, test as setup } from "@playwright/test";
import {
  activateAdmin, apiLogin, createApprovedPlan, createApprovedProduct, createProposition, ecoAdminLogin, onboard, saleBody, uniqueName,
} from "./lib/fixtures";
import { catalogDraft } from "./lib/prepare";
import { REQUEST_IDS_FILE, STATE_FILE, type State, call, expectStatus, saveState } from "./lib/http";

/**
 * Provider state for the contract suite, created through the API by the current code (Mongo may hold legacy data
 * that no longer matches it): a fresh Enterprise (onboarded by the ECO Admin) with its Ecosystem Partner, an APPROVED
 * product, a proposition with an APPROVED plan, a sale orchestrator, one invoice and one Data Access Rule.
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
    // One catalog publication only: Mongo still has the old unique index uq_catalog_endpoint (one per tenant).
    const catalog = await expectStatus(await call(request, { method: "POST", path: "catalog-publications", as: s.enterprise.accessToken,
      data: catalogDraft({ ...s, ids: { propositionId: proposition.id, planId: plan.id } } as State) }), 201);
    const step = async (name: string, revision: number) => (await expectStatus(await call(request, { method: "POST", as: s.enterprise.accessToken,
      path: `catalog-publications/${catalog.id}/${name}`, data: { revision } }), 200)).revision as number;
    const published = await step("publish", await step("validate", catalog.revision));
    const grant = await expectStatus(await call(request, { method: "POST", as: s.enterprise.accessToken, path: `catalog-publications/${catalog.id}/partners`,
      data: { revision: published, partnerId: partner.tenantId, expiresAt: new Date(Date.now() + 864e5).toISOString() } }), 200);
    const roles = await expectStatus(await call(request, { path: "roles/directory", as: s.eco.accessToken }), 200);
    const permissions = await expectStatus(await call(request, { path: "permissions/directory", as: s.eco.accessToken }), 200);
    s.ids = {
      productId: product.id, productVersion: product.version, propositionId: proposition.id, planId: plan.id,
      orchestratorId: orchestrator.id, invoiceId: invoices.content[0].id, darId: dar.id,
      roleId: roles[0].id, permissionId: permissions[0].id,
      catalogId: catalog.id, catalogVersion: catalog.version, catalogCredential: grant.credential,
    };
  } finally {
    saveState(s);
  }
});
