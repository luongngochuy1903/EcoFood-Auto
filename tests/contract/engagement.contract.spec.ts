import { randomUUID } from "node:crypto";
import { contract } from "./lib/contract";
import { MISSING_ID } from "./lib/http";
import {
  catalogCredential, catalogDraft, draftCatalog, firstAuditEvent, notificationRule, notificationRuleBody, publishedCatalog, validatedCatalog,
} from "./lib/prepare";

/**
 * Notifications, complaints, audit log, customer self-service, catalog publications (+ the external catalog API),
 * file upload and the core health endpoint.
 */

// ---------------------------------------------------------------- notifications

const NO_NOTIFICATION = "a fresh tenant has no notification (only customer complaints create them)";

contract({ id: "NTF-LIST", method: "GET", path: "/api/v1/notifications", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }) });
contract({ id: "NTF-GET", method: "GET", path: "/api/v1/notifications/{id}", as: "enterprise", status: 200, noHappy: NO_NOTIFICATION,
  params: () => ({ id: MISSING_ID }), ids: { id: 404 } });
contract({ id: "NTF-RETRY", method: "POST", path: "/api/v1/notifications/{id}/retry", as: "enterprise", status: 200, noHappy: NO_NOTIFICATION,
  params: () => ({ id: MISSING_ID }), body: () => ({ acknowledgeDuplicateRisk: true }), ids: { id: 404 } });
contract({ id: "NTF-READ", method: "POST", path: "/api/v1/notifications/{id}/read", as: "enterprise", status: 204, noHappy: NO_NOTIFICATION,
  params: () => ({ id: MISSING_ID }), ids: { id: 404 } });
contract({ id: "NTF-UNREAD-COUNT", method: "GET", path: "/api/v1/notifications/unread-count", as: "enterprise", status: 200,
  response: { type: "object", properties: { count: { type: "integer" } }, "x-non-null": ["count"] } });
contract({ id: "NTF-OPTIONS", method: "GET", path: "/api/v1/notifications/options", as: "enterprise", status: 200,
  response: { type: "object", properties: { roles: { type: "array", items: { type: "string" } }, events: { type: "array", items: { type: "string" } },
    permissions: { type: "array", items: { type: "string" } } } } });
contract({ id: "NTF-CAPABILITIES", method: "GET", path: "/api/v1/notifications/capabilities", as: "enterprise", status: 200,
  response: { type: "object", properties: { read: { type: "boolean" }, retry: { type: "boolean" }, manage: { type: "boolean" } } } });

contract({ id: "NTF-RULES", method: "GET", path: "/api/v1/notifications/rules", as: "enterprise", status: 200 });
contract({
  id: "NTF-RULE-CREATE", method: "POST", path: "/api/v1/notifications/rules", as: "enterprise", status: 201, repeatable: true,
  body: s => notificationRuleBody(s.runId),
  rules: [{ key: "rule.unknown-event", rule: "eventType is one of /notifications/options events", status: 400, as: "enterprise",
    request: s => ({ body: { ...notificationRuleBody(s.runId), eventType: "NOT_AN_EVENT" } }) }],
});
contract({
  id: "NTF-RULE-GET", method: "GET", path: "/api/v1/notifications/rules/{id}", as: "enterprise", status: 200,
  prepare: notificationRule, params: (_, p) => ({ id: String(p.ruleId) }), ids: { id: 404 },
});
contract({
  id: "NTF-RULE-UPDATE", method: "PUT", path: "/api/v1/notifications/rules/{id}", as: "enterprise", status: 200,
  prepare: notificationRule, params: (_, p) => ({ id: String(p.ruleId) }), body: (s, p) => ({ ...notificationRuleBody(s.runId), revision: p.revision }),
  ids: { id: 404 },
  rules: [{ key: "rule.other-tenant", rule: "rule of another tenant is not visible", status: 404, as: "partner", prepare: notificationRule,
    request: (s, p) => ({ params: { id: String(p.ruleId) }, body: { ...notificationRuleBody(s.runId), revision: p.revision } }) }],
});
contract({
  id: "NTF-RULE-ENABLED", method: "PUT", path: "/api/v1/notifications/rules/{id}/enabled", as: "enterprise", status: 200,
  prepare: notificationRule, params: (_, p) => ({ id: String(p.ruleId) }), body: (_, p) => ({ enabled: false, revision: p.revision }),
  ids: { id: 404 },
  rules: [{ key: "rule.other-tenant", rule: "rule of another tenant is not visible", status: 404, as: "partner", prepare: notificationRule,
    request: (_, p) => ({ params: { id: String(p.ruleId) }, body: { enabled: false, revision: p.revision } }) }],
});

// ---------------------------------------------------------------- complaints (staff side)

const NO_COMPLAINT = "complaints are created by customer accounts only";
const action = { revision: 1, note: "contract", status: "IN_PROGRESS" };

contract({ id: "CMP-LIST", method: "GET", path: "/api/v1/complaints", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CMP-GET", method: "GET", path: "/api/v1/complaints/{id}", as: "enterprise", status: 200, noHappy: NO_COMPLAINT,
  params: () => ({ id: MISSING_ID }), ids: { id: 404 } });
contract({ id: "CMP-EVENTS", method: "GET", path: "/api/v1/complaints/{id}/events", as: "enterprise", status: 200, noHappy: NO_COMPLAINT,
  params: () => ({ id: MISSING_ID }), ids: { id: 404 } });
contract({ id: "CMP-ACTION", method: "POST", path: "/api/v1/complaints/{id}/{action}", as: "enterprise", status: 200, noHappy: NO_COMPLAINT,
  params: () => ({ id: MISSING_ID, action: "status" }), body: () => action, ids: { id: 404 } });
contract({ id: "CMP-CAPABILITIES", method: "GET", path: "/api/v1/complaints/capabilities", as: "enterprise", status: 200 });
contract({ id: "CMP-ASSIGNEES", method: "GET", path: "/api/v1/complaints/assignees", as: "eco", status: 200,
  query: () => ({ type: "ECOSYSTEM" }), forbidden: ["enterprise", "partner"] });

// ---------------------------------------------------------------- audit log

contract({ id: "AUD-LIST", method: "GET", path: "/api/v1/audit-events", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }),
  rules: [{ key: "rule.size-too-large", rule: "size ≤ 100", status: 400, request: () => ({ query: { size: 100000 } }) }] });
contract({ id: "AUD-GET", method: "GET", path: "/api/v1/audit-events/{id}", as: "enterprise", status: 200,
  prepare: firstAuditEvent, params: (_, p) => ({ id: String(p.auditId) }), ids: { id: 404 } });
contract({ id: "AUD-ACTORS", method: "GET", path: "/api/v1/audit-events/actors", as: "enterprise", status: 200 });

// ---------------------------------------------------------------- customer self-service (customer accounts only)

const CUSTOMER = "needs a customer account (customer realm); staff tokens must get 403";
const forStaff = { as: "enterprise" as const, noHappy: CUSTOMER, forbidden: ["enterprise" as const] };

contract({ id: "CUS-ME", method: "GET", path: "/api/v1/customers/me", status: 200, ...forStaff });
contract({ id: "CUS-ME-UPDATE", method: "PUT", path: "/api/v1/customers/me", status: 200, ...forStaff,
  body: () => ({ firstName: "Contract", lastName: "Customer", revision: 1 }) });
contract({ id: "CUS-INVOICES", method: "GET", path: "/api/v1/customers/me/invoices", status: 200, ...forStaff, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CUS-INVOICE", method: "GET", path: "/api/v1/customers/me/invoices/{id}", status: 200, ...forStaff,
  params: () => ({ id: MISSING_ID }) });
contract({ id: "CUS-CLAIM", method: "POST", path: "/api/v1/customers/me/invoices/claim", status: 200, ...forStaff,
  body: () => ({ token: "not-a-receipt-token" }) });
contract({ id: "CUS-COMPLAINTS", method: "GET", path: "/api/v1/customers/me/complaints", status: 200, ...forStaff, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CUS-COMPLAINT-CREATE", method: "POST", path: "/api/v1/customers/me/complaints", status: 201, ...forStaff,
  body: s => ({ complaintType: "ECOSYSTEM", invoiceId: s.ids.invoiceId, subject: "Contract", description: "Contract test", requestId: randomUUID() }) });
contract({ id: "CUS-COMPLAINT", method: "GET", path: "/api/v1/customers/me/complaints/{id}", status: 200, ...forStaff,
  params: () => ({ id: MISSING_ID }) });
contract({ id: "CUS-COMPLAINT-EVENTS", method: "GET", path: "/api/v1/customers/me/complaints/{id}/events", status: 200, ...forStaff,
  params: () => ({ id: MISSING_ID }) });
contract({ id: "CUS-COMPLAINT-REPLY", method: "POST", path: "/api/v1/customers/me/complaints/{id}/replies", status: 200, ...forStaff,
  params: () => ({ id: MISSING_ID }), body: () => ({ revision: 1, note: "contract" }) });
contract({ id: "CUS-COMPLAINT-EVENT-READ", method: "POST", path: "/api/v1/customers/me/complaints/{id}/events/{eventId}/read", status: 204, ...forStaff,
  params: () => ({ id: MISSING_ID, eventId: MISSING_ID }) });
contract({ id: "CUS-COMPLAINT-UPDATES", method: "GET", path: "/api/v1/customers/me/complaint-updates/read", status: 200, ...forStaff });

// ---------------------------------------------------------------- catalog publications (Enterprise)

const cid = (_: unknown, p: Record<string, string | number>) => ({ id: String(p.catalogId) });

contract({ id: "CAT-LIST", method: "GET", path: "/api/v1/catalog-publications", as: "enterprise", status: 200,
  query: () => ({ type: "PRODUCT", page: 0, size: 20 }), forbidden: ["eco"] });
contract({ id: "CAT-CAPABILITIES", method: "GET", path: "/api/v1/catalog-publications/capabilities", as: "enterprise", status: 200, forbidden: ["eco"] });
contract({ id: "CAT-OPTIONS", method: "GET", path: "/api/v1/catalog-publications/options", as: "enterprise", status: 200,
  query: () => ({ type: "PRODUCT" }), forbidden: ["eco"] });
contract({ id: "CAT-PLANS", method: "GET", path: "/api/v1/catalog-publications/plans", as: "enterprise", status: 200,
  query: () => ({ type: "PRODUCT", page: 0, size: 20 }), forbidden: ["eco"] });
contract({
  id: "CAT-CREATE", method: "POST", path: "/api/v1/catalog-publications", as: "enterprise", status: 201, repeatable: true,
  body: s => catalogDraft(s), forbidden: ["eco"], rejectAs: "eco",
  rules: [{ key: "rule.api-key-format", rule: "apiKey matches [a-z][a-z0-9-]{2,59}", status: 400, as: "enterprise",
    request: s => ({ body: { ...catalogDraft(s), apiKey: "Bad Key!" } }) },
  { key: "rule.max-page-size-required", rule: "policy.maxPageSize 1..100 (0 when omitted; not marked required in OpenAPI)", status: 400, as: "enterprise",
    request: s => { const d = catalogDraft(s); return { body: { ...d, policy: { ...d.policy, maxPageSize: undefined } } }; } }],
});
contract({ id: "CAT-GET", method: "GET", path: "/api/v1/catalog-publications/{id}", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.catalogId }), ids: { id: 404 } });
contract({ id: "CAT-UPDATE", method: "PUT", path: "/api/v1/catalog-publications/{id}", as: "enterprise", status: 200,
  prepare: draftCatalog, params: cid, ids: { id: 404 },
  // The apiKey of a publication cannot change; rejected requests (no prepared draft) keep a well-formed one.
  body: (s, p) => ({ ...catalogDraft(s), ...(p.apiKey === MISSING_ID ? {} : { apiKey: p.apiKey }), revision: p.revision }) });
contract({ id: "CAT-VALIDATE", method: "POST", path: "/api/v1/catalog-publications/{id}/validate", as: "enterprise", status: 200,
  prepare: draftCatalog, params: cid, body: (_, p) => ({ revision: p.revision }), ids: { id: 404 },
  rules: [{ key: "rule.stale-revision", rule: "revision = current revision", status: 409, prepare: draftCatalog,
    request: (s, p) => ({ params: cid(s, p), body: { revision: 99 } }) }] });
contract({ id: "CAT-PUBLISH", method: "POST", path: "/api/v1/catalog-publications/{id}/publish", as: "enterprise", status: 200,
  prepare: validatedCatalog, params: cid, body: (_, p) => ({ revision: p.revision }), ids: { id: 404 },
  rules: [{ key: "rule.not-validated", rule: "only a VALIDATED catalog can be published", status: 409, prepare: draftCatalog,
    request: (s, p) => ({ params: cid(s, p), body: { revision: p.revision } }) }] });
contract({ id: "CAT-RETIRE", method: "POST", path: "/api/v1/catalog-publications/{id}/retire", as: "enterprise", status: 200,
  prepare: publishedCatalog, params: cid, body: (_, p) => ({ revision: p.revision }), ids: { id: 404 } });
contract({ id: "CAT-GRANT", method: "POST", path: "/api/v1/catalog-publications/{id}/partners", as: "enterprise", status: 200,
  prepare: publishedCatalog, params: cid,
  body: (s, p) => ({ revision: p.revision, partnerId: s.partner.tenantId, expiresAt: new Date(Date.now() + 864e5).toISOString() }), ids: { id: 404 } });
contract({ id: "CAT-REVOKE", method: "POST", path: "/api/v1/catalog-publications/{id}/partners/{partnerId}/revoke", as: "enterprise", status: 200,
  prepare: catalogCredential, params: (s, p) => ({ ...cid(s, p), partnerId: s.partner.tenantId }), body: (_, p) => ({ revision: p.revision }), ids: { id: 404 } });
contract({ id: "CAT-VERSIONS", method: "GET", path: "/api/v1/catalog-publications/{id}/versions", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.catalogId }), query: () => ({ page: 0, size: 20 }), ids: { id: 404 } });
contract({ id: "CAT-PARTNER-OPTIONS", method: "GET", path: "/api/v1/catalog-publications/{id}/partner-options", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.catalogId }), ids: { id: 404 } });
contract({ id: "CAT-AUDIT", method: "GET", path: "/api/v1/catalog-publications/{id}/audit", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.catalogId }), ids: { id: 404 } });

// ---------------------------------------------------------------- external catalog API (Partner credential)

contract({ id: "EXT-CATALOG", method: "GET", path: "/api/external/v1/catalog/{id}/versions/{version}", as: "partner", status: 200,
  credential: s => s.ids.catalogCredential, params: s => ({ id: s.ids.catalogId, version: String(s.ids.catalogVersion) }),
  query: () => ({ page: 0, size: 20 }) });
contract({ id: "EXT-SESSION", method: "GET", path: "/api/external/v1/catalog/session", as: "partner", status: 200,
  credential: s => s.ids.catalogCredential });

// ---------------------------------------------------------------- files & health

contract({
  id: "FILE-UPLOAD", method: "POST", path: "/api/v1/files", as: "enterprise", status: 201,
  noHappy: "stores the file in object storage, which the teardown cannot delete",
  rules: [{ key: "rule.no-file", rule: "file part required", status: 400, request: () => ({ multipart: { other: "x" } }) }],
});
contract({ id: "CORE-TEST", method: "GET", path: "/api/test/core", as: "eco", status: 200 });
