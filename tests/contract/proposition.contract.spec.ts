import { contract } from "./lib/contract";
import { CURRENCY, planBody, propositionDefinition, uniqueName } from "./lib/fixtures";
import { MISSING_ID } from "./lib/http";
import { approvedPlan, approvedProduct, draftPlan, orchestrator, proposition, submittedPlan } from "./lib/prepare";

/** Propositions, their Plans and Sale Orchestrators. Mutations always run on a proposition created for the test. */

const pid = (_: unknown, p: Record<string, string | number>) => String(p.propositionId);

contract({
  id: "PRO-LIST", method: "GET", path: "/api/v1/propositions", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20 }),
});

contract({
  id: "PRO-CREATE", method: "POST", path: "/api/v1/propositions", as: "enterprise", status: 201, repeatable: true,
  body: s => ({ productIds: [s.ids.productId], definition: propositionDefinition(uniqueName(s.runId, "pro"), s.partner.tenantId) }),
  forbidden: ["partner", "eco"], rejectAs: "partner",
  rules: [
    { key: "rule.unknown-product", rule: "products exist and belong to the Enterprise", status: 404, as: "enterprise",
      request: s => ({ body: { productIds: [MISSING_ID], definition: propositionDefinition(uniqueName(s.runId, "pro"), s.partner.tenantId) } }) },
    { key: "rule.profit-share-over-100", rule: "profit shares add up to 100", status: 400, as: "enterprise",
      request: s => ({ body: { productIds: [s.ids.productId], definition: {
        ...propositionDefinition(uniqueName(s.runId, "pro"), s.partner.tenantId), enterpriseProfitShare: 90 } } }) },
  ],
});

contract({
  id: "PRO-GET", method: "GET", path: "/api/v1/propositions/{id}", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.propositionId }), ids: { id: 404 },
});

contract({
  id: "PRO-UPDATE", method: "PUT", path: "/api/v1/propositions/{id}", as: "enterprise", status: 200,
  prepare: proposition, params: (_, p) => ({ id: pid(_, p) }),
  body: (s, p) => ({ expectedRevision: p.revision, definition: propositionDefinition(uniqueName(s.runId, "pro"), s.partner.tenantId) }),
  ids: { id: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.stale-revision", rule: "expectedRevision = current revision", status: 409, prepare: proposition,
    request: (s, p) => ({ params: { id: pid(s, p) }, body: { expectedRevision: 99, definition: propositionDefinition("x", s.partner.tenantId) } }) }],
});

contract({
  id: "PRO-ADD-PRODUCT", method: "POST", path: "/api/v1/propositions/{id}/products", as: "enterprise", status: 200,
  prepare: async ctx => ({ ...await proposition(ctx), newProductId: (await approvedProduct(ctx)).productId }),
  params: (_, p) => ({ id: pid(_, p) }), body: (_, p) => ({ productId: p.newProductId }),
  ids: { id: 404 }, forbidden: ["partner"],
});

contract({
  id: "PRO-SETTINGS-GET", method: "GET", path: "/api/v1/propositions/settings", as: "enterprise", status: 200,
  forbidden: ["partner", "eco"],
});

contract({
  id: "PRO-SETTINGS-PUT", method: "PUT", path: "/api/v1/propositions/settings", as: "enterprise", status: 200,
  prepare: async ctx => {
    const current = await (await ctx.request.get(new URL("/api/v1/propositions/settings", process.env.E2E_API_URL).href,
      { headers: { Authorization: "Bearer " + ctx.s.enterprise.accessToken } })).json();
    return { revision: current.revision ?? -1 };
  },
  // A tenant that never saved settings has revision null: then expectedRevision is omitted.
  body: (_, p) => ({ ...(p.revision === -1 ? {} : { expectedRevision: p.revision }), availableCurrencies: [CURRENCY, "VND"], defaultCurrency: CURRENCY }),
  forbidden: ["partner"], rejectAs: "partner",
});

contract({
  id: "PRO-OPTIONS", method: "GET", path: "/api/v1/propositions/options", as: "enterprise", status: 200,
});

contract({
  id: "PRO-APPROVED-PROCESSES", method: "GET", path: "/api/v1/propositions/approved-processes", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20 }), forbidden: ["partner", "eco"],
});

// ---------------------------------------------------------------- plans

contract({
  id: "PLAN-CREATE", method: "POST", path: "/api/v1/propositions/{id}/plans", as: "enterprise", status: 201,
  prepare: proposition, params: (_, p) => ({ id: pid(_, p) }),
  body: (s, p) => planBody(uniqueName(s.runId, "plan"), String(p.productId), Number(p.productVersion), s.partner.tenantId, Number(p.revision)),
  ids: { id: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.product-not-in-proposition", rule: "plan product belongs to the proposition", status: 400, prepare: proposition,
    request: (s, p) => ({ params: { id: pid(s, p) }, body: planBody("x", MISSING_ID, 1, s.partner.tenantId, Number(p.revision)) }) }],
});

contract({
  id: "PLAN-GET", method: "GET", path: "/api/v1/propositions/{id}/plans/{planId}", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.propositionId, planId: s.ids.planId }), ids: { id: 404, planId: 404 },
});

contract({
  id: "PLAN-DIRECTORY", method: "GET", path: "/api/v1/propositions/{id}/plans/directory", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.propositionId }), query: () => ({ page: 0, size: 20 }), ids: { id: 404 },
});

contract({
  id: "PLAN-UPDATE", method: "PUT", path: "/api/v1/propositions/{id}/plans/{planId}", as: "enterprise", status: 200,
  prepare: draftPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }),
  body: (s, p) => planBody(uniqueName(s.runId, "plan"), String(p.productId), Number(p.productVersion), s.partner.tenantId, Number(p.revision)),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
});

contract({
  id: "PLAN-DELETE", method: "DELETE", path: "/api/v1/propositions/{id}/plans/{planId}", as: "enterprise", status: 200,
  prepare: draftPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }), body: (_, p) => ({ expectedRevision: p.revision }),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
});

contract({
  id: "PLAN-SUBMIT", method: "POST", path: "/api/v1/propositions/{id}/plans/{planId}/submit", as: "enterprise", status: 200,
  prepare: draftPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }), body: (_, p) => ({ expectedRevision: p.revision }),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.submit-twice", rule: "only a DRAFT plan can be submitted", status: 409, prepare: submittedPlan,
    request: (s, p) => ({ params: { id: pid(s, p), planId: String(p.planId) }, body: { expectedRevision: p.revision } }) }],
});

contract({
  id: "PLAN-APPROVE", method: "POST", path: "/api/v1/propositions/{id}/plans/{planId}/approve", as: "enterprise", status: 200,
  prepare: submittedPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }), body: (_, p) => ({ expectedRevision: p.revision }),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.not-submitted", rule: "only a PENDING_REVIEW plan can be approved", status: 409, prepare: draftPlan,
    request: (s, p) => ({ params: { id: pid(s, p), planId: String(p.planId) }, body: { expectedRevision: p.revision } }) }],
});

contract({
  id: "PLAN-REJECT", method: "POST", path: "/api/v1/propositions/{id}/plans/{planId}/reject", as: "enterprise", status: 200,
  prepare: submittedPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }),
  body: (_, p) => ({ expectedRevision: p.revision, reason: "contract test" }),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
});

contract({
  id: "PLAN-NEW-VERSION", method: "POST", path: "/api/v1/propositions/{id}/plans/{planId}/versions", as: "enterprise", status: 201,
  prepare: approvedPlan, params: (_, p) => ({ id: pid(_, p), planId: String(p.planId) }), body: (_, p) => ({ expectedRevision: p.revision }),
  ids: { id: 404, planId: 404 }, forbidden: ["partner"],
});

// ---------------------------------------------------------------- sale orchestrators (Partner)

const orcBody = (s: { runId: string }, planId: unknown) => ({ name: uniqueName(s.runId, "orc"), planIds: [planId] });

contract({
  id: "ORC-CREATE", method: "POST", path: "/api/v1/propositions/{propositionId}/sale-orchestrators", as: "partner", status: 201,
  prepare: approvedPlan, params: (_, p) => ({ propositionId: pid(_, p) }), body: (s, p) => orcBody(s, p.planId),
  ids: { propositionId: 404 }, forbidden: ["eco"],
  rules: [{ key: "rule.unknown-plan", rule: "plans exist in the proposition", status: 400,
    request: s => ({ params: { propositionId: s.ids.propositionId }, body: orcBody(s, MISSING_ID) }) },
  { key: "rule.plan-already-orchestrated", rule: "a plan belongs to one orchestrator", status: 400,
    request: s => ({ params: { propositionId: s.ids.propositionId }, body: orcBody(s, s.ids.planId) }) }],
});

contract({
  id: "ORC-GET", method: "GET", path: "/api/v1/propositions/{propositionId}/sale-orchestrators/{id}", as: "partner", status: 200,
  params: s => ({ propositionId: s.ids.propositionId, id: s.ids.orchestratorId }), ids: { propositionId: 404, id: 404 }, forbidden: ["eco"],
});

contract({
  id: "ORC-DIRECTORY", method: "GET", path: "/api/v1/propositions/{propositionId}/sale-orchestrators/directory", as: "partner", status: 200,
  params: s => ({ propositionId: s.ids.propositionId }), query: () => ({ page: 0, size: 20 }), ids: { propositionId: 404 }, forbidden: ["eco"],
});

contract({
  id: "ORC-UPDATE", method: "PUT", path: "/api/v1/propositions/{propositionId}/sale-orchestrators/{id}", as: "partner", status: 200,
  prepare: orchestrator, params: (_, p) => ({ propositionId: pid(_, p), id: String(p.orchestratorId) }),
  body: (s, p) => ({ ...orcBody(s, p.planId), expectedRevision: p.revision }),
  ids: { propositionId: 404, id: 404 }, forbidden: ["eco"],
  rules: [{ key: "rule.stale-revision", rule: "expectedRevision = current revision", status: 409, prepare: orchestrator,
    request: (s, p) => ({ params: { propositionId: pid(s, p), id: String(p.orchestratorId) }, body: { ...orcBody(s, p.planId), expectedRevision: 99 } }) }],
});
