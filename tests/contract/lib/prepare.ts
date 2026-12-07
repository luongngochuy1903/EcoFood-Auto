import { randomUUID } from "node:crypto";
import { test } from "@playwright/test";
import type { Ctx, Prepared } from "./contract";
import {
  createApprovedPlan, createApprovedProduct, createPlan, createProduct, createProposition, newEmail, submitPlan, submitProduct,
  uniqueCode, uniqueName,
} from "./fixtures";
import { type ActorName, call, expectStatus } from "./http";

/** Fresh provider state for one test (used as Endpoint.prepare), always owned by this run's tenants. */

export const who = (ctx: Ctx, actor: ActorName = "enterprise") => ({ request: ctx.request, as: ctx.s[actor].accessToken, runId: ctx.s.runId });

export const draftProduct = async (ctx: Ctx): Promise<Prepared> => {
  const p = await createProduct(who(ctx));
  return { productId: p.id, code: p.code, revision: p.revision, version: p.version };
};

export const submittedProduct = async (ctx: Ctx): Promise<Prepared> => {
  const p = await createProduct(who(ctx));
  const submitted = await submitProduct(who(ctx), p.id);
  return { productId: p.id, version: submitted.version };
};

export const approvedProduct = async (ctx: Ctx): Promise<Prepared> => {
  const p = await createApprovedProduct(who(ctx));
  return { productId: p.id, version: p.version };
};

/** A new proposition on a new APPROVED product, distributed by the run's partner. */
export const proposition = async (ctx: Ctx): Promise<Prepared> => {
  const product = await createApprovedProduct(who(ctx));
  const created = await createProposition(who(ctx), product.id, ctx.s.partner.tenantId);
  return { propositionId: created.id, revision: created.revision, productId: product.id, productVersion: product.version };
};

export const draftPlan = async (ctx: Ctx): Promise<Prepared> => {
  const p = await proposition(ctx);
  const plan = await createPlan(who(ctx), p.propositionId as string, p.productId as string, p.productVersion as number, ctx.s.partner.tenantId);
  return { ...p, planId: plan.id, revision: await revisionOf(ctx, p.propositionId as string) };
};

export const submittedPlan = async (ctx: Ctx): Promise<Prepared> => {
  const p = await draftPlan(ctx);
  const submitted = await submitPlan(who(ctx), p.propositionId as string, p.planId as string);
  return { ...p, revision: submitted.revision };
};

export const approvedPlan = async (ctx: Ctx): Promise<Prepared> => {
  const p = await proposition(ctx);
  const plan = await createApprovedPlan(who(ctx), p.propositionId as string, p.productId as string, p.productVersion as number, ctx.s.partner.tenantId);
  return { ...p, planId: plan.id, revision: await revisionOf(ctx, p.propositionId as string) };
};

export async function revisionOf(ctx: Ctx, propositionId: string) {
  return (await expectStatus(await call(ctx.request, { path: "propositions/" + propositionId, as: "enterprise" }), 200)).revision as number;
}

/** A sale orchestrator (Partner) on a new APPROVED plan. */
export const orchestrator = async (ctx: Ctx): Promise<Prepared> => {
  const p = await approvedPlan(ctx);
  const created = await expectStatus(await call(ctx.request, { method: "POST", as: "partner", path: `propositions/${p.propositionId}/sale-orchestrators`,
    data: { name: uniqueName(ctx.s.runId, "orc"), planIds: [p.planId] } }), 201);
  return { ...p, orchestratorId: created.id, revision: created.revision };
};

export const darBody = (ctx: { s: Ctx["s"] }, ruleName = uniqueName(ctx.s.runId, "dar")) => ({
  ruleName, description: "contract", businessEntityId: ctx.s.partner.tenantId, accessLevel: "FULL_ACCESS",
  accessEntityTypes: ["BUSINESS_DASHBOARD"], userIds: [ctx.s.enterprise.userId],
});

export const dar = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "data-access-rules", as: "enterprise", data: darBody(ctx) }), 201);
  return { darId: created.id, ruleName: created.ruleName };
};

export const roleBody = (runId: string) => ({ name: uniqueName(runId, "role"), code: uniqueCode(runId, "role"), roleType: "Functional" });
export const permissionBody = (runId: string) => ({ name: uniqueName(runId, "perm"), code: uniqueCode(runId, "perm"), description: "contract" });

export const role = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "roles", as: "eco", data: roleBody(ctx.s.runId) }), [200, 201]);
  return { roleId: created.id };
};

export const permission = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "permissions/standalone", as: "eco",
    data: permissionBody(ctx.s.runId) }), [200, 201]);
  return { permissionId: created.id };
};

/** A user in the run's partner tenant (created by the Enterprise admin). */
export const userBody = (ctx: { s: Ctx["s"] }) => {
  const email = newEmail();
  return { username: email, email, firstName: "Contract", lastName: "User", tenantAssignments: [{ tenantId: ctx.s.partner.tenantId }] };
};

export const user = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "users", as: "enterprise", data: userBody(ctx) }), [200, 201]);
  return { userId: created.userId ?? created.id };
};

/** A customer receipt token for the run's invoice (issued by the Partner that sold it). */
export const receipt = async (ctx: Ctx): Promise<Prepared> => {
  const response = await call(ctx.request, { method: "POST", as: "partner",
    path: `transactions/${ctx.s.ids.invoiceId}/customer-receipt`, data: { requestId: randomUUID() } });
  if (response.status() === 503) test.skip(true, "backend not configured: " + (await response.text()));
  const issued = await expectStatus(response, [200, 201]);
  return { token: issued.token };
};

// ---------------------------------------------------------------- catalog publications (Enterprise)

export const catalogDraft = (s: Ctx["s"]) => {
  const now = Date.now();
  return {
    apiKey: `${s.runId}-${randomUUID().slice(0, 8)}`, name: uniqueName(s.runId, "cat"), catalogType: "PRODUCT", version: 1,
    selections: [{ propositionId: s.ids.propositionId, planId: s.ids.planId }], partnerIds: [s.partner.tenantId],
    policy: { startsAt: new Date(now - 60_000).toISOString(), expiresAt: new Date(now + 30 * 864e5).toISOString(), maxPageSize: 50 },
  };
};

const catalogStep = async (ctx: Ctx, id: string, step: string, revision: number) =>
  expectStatus(await call(ctx.request, { method: "POST", as: "enterprise", path: `catalog-publications/${id}/${step}`, data: { revision } }), 200);

export const draftCatalog = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "catalog-publications", as: "enterprise", data: catalogDraft(ctx.s) }), 201);
  return { catalogId: created.id, revision: created.revision, apiKey: created.apiKey, version: created.version };
};

export const validatedCatalog = async (ctx: Ctx): Promise<Prepared> => {
  const p = await draftCatalog(ctx);
  return { ...p, revision: (await catalogStep(ctx, String(p.catalogId), "validate", Number(p.revision))).revision };
};

export const publishedCatalog = async (ctx: Ctx): Promise<Prepared> => {
  const p = await validatedCatalog(ctx);
  return { ...p, revision: (await catalogStep(ctx, String(p.catalogId), "publish", Number(p.revision))).revision };
};

/** A published catalog plus the Partner's credential ("Catalog <token>") for the external API. */
export const catalogCredential = async (ctx: Ctx): Promise<Prepared> => {
  const p = await publishedCatalog(ctx);
  const grant = await expectStatus(await call(ctx.request, { method: "POST", as: "enterprise", path: `catalog-publications/${p.catalogId}/partners`,
    data: { revision: p.revision, partnerId: ctx.s.partner.tenantId, expiresAt: new Date(Date.now() + 864e5).toISOString() } }), 200);
  return { ...p, credential: grant.credential, revision: p.revision as number + 1 };
};

export const notificationRuleBody = (runId: string) => ({
  name: uniqueName(runId, "rule"), eventType: "COMPLAINT_CREATED", enabled: true,
  // Every recipients list must be sent: the backend cannot read a partial recipients object.
  recipients: { userIds: [], roles: [], permissions: ["COMPLAINT_MANAGE"], invoiceCustomer: false, emails: [], complaintCustomer: false },
  subject: "Contract {complaintId}", content: "Contract test rule",
});

export const notificationRule = async (ctx: Ctx): Promise<Prepared> => {
  const created = await expectStatus(await call(ctx.request, { method: "POST", path: "notifications/rules", as: "enterprise",
    data: notificationRuleBody(ctx.s.runId) }), 201);
  return { ruleId: created.id, revision: created.revision };
};

export const firstAuditEvent = async (ctx: Ctx): Promise<Prepared> => {
  const page = await expectStatus(await call(ctx.request, { path: "audit-events", as: "enterprise", query: { size: 1 } }), 200);
  return { auditId: page.content[0].id };
};
