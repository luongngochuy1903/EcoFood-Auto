import { contract } from "./lib/contract";
import { productBody, uniqueName } from "./lib/fixtures";
import { approvedProduct, draftProduct, submittedProduct } from "./lib/prepare";

/** Products (Enterprise catalog): create → submit → approve/reject → new version. */

const product = (s: { ids: { productId: string } }) => ({ id: s.ids.productId });

contract({
  id: "PRD-LIST", method: "GET", path: "/api/v1/products", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20 }),
});

contract({
  id: "PRD-CREATE", method: "POST", path: "/api/v1/products", as: "enterprise", status: 201, repeatable: true,
  body: s => productBody(uniqueName(s.runId, "prd")),
  forbidden: ["partner", "eco"],
  // A Partner is refused anyway (403), so a request the backend wrongly accepts creates nothing.
  rejectAs: "partner",
});

contract({
  id: "PRD-GET", method: "GET", path: "/api/v1/products/{id}", as: "enterprise", status: 200,
  params: product, ids: { id: 404 },
});

contract({
  id: "PRD-UPDATE", method: "PUT", path: "/api/v1/products/{id}", as: "enterprise", status: 200,
  prepare: draftProduct,
  params: (_, p) => ({ id: String(p.productId) }),
  body: (s, p) => ({ ...productBody(uniqueName(s.runId, "prd")), code: p.code, expectedRevision: p.revision }),
  ids: { id: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.stale-revision", rule: "expectedRevision = current revision", status: 409, prepare: draftProduct,
    request: (s, p) => ({ params: { id: String(p.productId) }, body: { ...productBody("x"), code: p.code, expectedRevision: 99 } }) }],
});

contract({
  id: "PRD-VERSIONS", method: "GET", path: "/api/v1/products/{id}/versions", as: "enterprise", status: 200,
  params: product, ids: { id: 404 },
});

contract({
  id: "PRD-NEW-VERSION", method: "POST", path: "/api/v1/products/{id}/versions", as: "enterprise", status: 201,
  prepare: approvedProduct, params: (_, p) => ({ id: String(p.productId) }), ids: { id: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.not-approved", rule: "only an APPROVED product gets a new version", status: 409, prepare: draftProduct,
    request: (_, p) => ({ params: { id: String(p.productId) } }) }],
});

contract({
  id: "PRD-SUBMIT", method: "POST", path: "/api/v1/products/{id}/submit", as: "enterprise", status: 200,
  prepare: draftProduct, params: (_, p) => ({ id: String(p.productId) }), ids: { id: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.submit-twice", rule: "only a DRAFT can be submitted", status: 409, prepare: submittedProduct,
    request: (_, p) => ({ params: { id: String(p.productId) } }) }],
});

contract({
  id: "PRD-PROCESSES", method: "GET", path: "/api/v1/products/{id}/processes", as: "enterprise", status: 200,
  params: product, ids: { id: 404 },
});

contract({
  id: "PRD-PROCESS", method: "GET", path: "/api/v1/products/{id}/processes/{version}", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.productId, version: String(s.ids.productVersion) }), ids: { id: 404 },
  rules: [
    { key: "rule.unknown-version", rule: "version exists", status: 404, request: s => ({ params: { id: s.ids.productId, version: "99" } }) },
    { key: "rule.version-not-a-number", rule: "version is an integer", status: 400, request: s => ({ params: { id: s.ids.productId, version: "abc" } }) },
  ],
});

contract({
  id: "PRD-PENDING-PLANS", method: "GET", path: "/api/v1/products/{id}/processes/{version}/pending-plan-approvals", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.productId, version: String(s.ids.productVersion) }), ids: { id: 404 }, forbidden: ["partner"],
});

contract({
  id: "PRD-APPROVE", method: "POST", path: "/api/v1/products/{id}/processes/{version}/approve", as: "enterprise", status: 200,
  prepare: submittedProduct,
  params: (_, p) => ({ id: String(p.productId), version: String(p.version) }),
  body: () => ({ approvePlanIds: [] }),
  ids: { id: 404 }, forbidden: ["partner"],
  rules: [
    { key: "rule.not-submitted", rule: "only PENDING_REVIEW can be approved", status: 409, prepare: draftProduct,
      request: (_, p) => ({ params: { id: String(p.productId), version: String(p.version) } }) },
    { key: "rule.unknown-version", rule: "version exists", status: 404, prepare: submittedProduct,
      request: (_, p) => ({ params: { id: String(p.productId), version: "99" } }) },
  ],
});

contract({
  id: "PRD-REJECT", method: "POST", path: "/api/v1/products/{id}/processes/{version}/reject", as: "enterprise", status: 200,
  prepare: submittedProduct,
  params: (_, p) => ({ id: String(p.productId), version: String(p.version) }),
  body: () => ({ reason: "contract test" }),
  ids: { id: 404 }, forbidden: ["partner"],
});
