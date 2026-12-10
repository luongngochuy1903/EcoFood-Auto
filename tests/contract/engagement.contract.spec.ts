import { contract } from "./lib/contract";
import { MISSING_ID, customerIds } from "./lib/http";
import {
  complaint, complaintBody, customerProfile, firstAuditEvent, notificationRule, notificationRuleBody,
} from "./lib/prepare";

/**
 * Notifications, complaints, audit log, customer self-service and file upload.
 */

// ---------------------------------------------------------------- notifications

// The notification is the one the setup's customer complaint produced in the partner tenant (partner rule on COMPLAINT_CREATED).
const notificationId = (s: Parameters<typeof customerIds>[0]) => ({ id: customerIds(s).notificationId || MISSING_ID });

contract({ id: "NTF-LIST", method: "GET", path: "/api/v1/notifications", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }) });
contract({ id: "NTF-GET", method: "GET", path: "/api/v1/notifications/{id}", as: "partner", status: 200,
  params: notificationId, ids: { id: 404 }, freeFormIds: ["id"] });
contract({ id: "NTF-RETRY", method: "POST", path: "/api/v1/notifications/{id}/retry", as: "partner", status: 200,
  params: notificationId, rejectParams: () => ({ id: MISSING_ID }), body: () => ({ acknowledgeDuplicateRisk: true }), ids: { id: 404 }, freeFormIds: ["id"] });
contract({ id: "NTF-READ", method: "POST", path: "/api/v1/notifications/{id}/read", as: "partner", status: 204,
  params: notificationId, rejectParams: () => ({ id: MISSING_ID }), ids: { id: 404 }, freeFormIds: ["id"] });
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

// Complaints of the run's customer are TENANT complaints queued to the partner tenant: the partner admin handles them.

contract({ id: "CMP-LIST", method: "GET", path: "/api/v1/complaints", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CMP-GET", method: "GET", path: "/api/v1/complaints/{id}", as: "partner", status: 200,
  params: s => ({ id: customerIds(s).complaintId }), ids: { id: 404 } });
contract({ id: "CMP-ACTION", method: "POST", path: "/api/v1/complaints/{id}/{action}", as: "partner", status: 200,
  prepare: complaint, params: (_, p) => ({ id: String(p.complaintId), action: "accept" }),
  body: (_, p) => ({ revision: p.revision, note: "contract" }), ids: { id: 404 },
  rules: [{ key: "rule.unknown-action", rule: "action is accept|respond|transition|request-support", status: 400, prepare: complaint,
    request: (_, p) => ({ params: { id: String(p.complaintId), action: "not-an-action" }, body: { revision: p.revision, note: "contract" } }) }] });
contract({ id: "CMP-CAPABILITIES", method: "GET", path: "/api/v1/complaints/capabilities", as: "enterprise", status: 200 });

// ---------------------------------------------------------------- audit log

contract({ id: "AUD-LIST", method: "GET", path: "/api/v1/audit-events", as: "enterprise", status: 200, query: () => ({ page: 0, size: 20 }),
  rules: [{ key: "rule.size-too-large", rule: "size ≤ 100", status: 400, request: () => ({ query: { size: 100000 } }) }] });
contract({ id: "AUD-GET", method: "GET", path: "/api/v1/audit-events/{id}", as: "enterprise", status: 200,
  prepare: firstAuditEvent, params: (_, p) => ({ id: String(p.auditId) }), ids: { id: 404 } });
contract({ id: "AUD-ACTORS", method: "GET", path: "/api/v1/audit-events/actors", as: "enterprise", status: 200 });

// ---------------------------------------------------------------- customer self-service (customer accounts only)

// The run's customer (contract.setup.ts customer()): signed in to the customer portal. Staff tokens must get 403.
const forStaff = { as: "customer" as const, forbidden: ["enterprise" as const] };

contract({ id: "CUS-ME", method: "GET", path: "/api/v1/customers/me", status: 200, ...forStaff });
contract({ id: "CUS-ME-UPDATE", method: "PUT", path: "/api/v1/customers/me", status: 200, ...forStaff,
  prepare: customerProfile, body: (_, p) => ({ firstName: "Contract", lastName: "Customer", revision: p.revision }) });
contract({ id: "CUS-INVOICES", method: "GET", path: "/api/v1/customers/me/invoices", status: 200, ...forStaff, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CUS-INVOICE", method: "GET", path: "/api/v1/customers/me/invoices/{id}", status: 200, ...forStaff,
  params: s => ({ id: customerIds(s).customerInvoiceId }), ids: { id: 404 } });
contract({ id: "CUS-CLAIM", method: "POST", path: "/api/v1/customers/me/invoices/claim", status: 200, ...forStaff,
  noHappy: "needs a receipt token: receipts need CUSTOMER_RECEIPT_SECRET (not configured on this backend)",
  body: () => ({ token: "not-a-receipt-token" }) });
contract({ id: "CUS-COMPLAINTS", method: "GET", path: "/api/v1/customers/me/complaints", status: 200, ...forStaff, query: () => ({ page: 0, size: 20 }) });
contract({ id: "CUS-COMPLAINT-CREATE", method: "POST", path: "/api/v1/customers/me/complaints", status: 201, ...forStaff,
  body: complaintBody });
contract({ id: "CUS-COMPLAINT", method: "GET", path: "/api/v1/customers/me/complaints/{id}", status: 200, ...forStaff,
  params: s => ({ id: customerIds(s).complaintId }), ids: { id: 404 } });
contract({ id: "CUS-COMPLAINT-REPLY", method: "POST", path: "/api/v1/customers/me/complaints/{id}/replies", status: 200, ...forStaff,
  prepare: complaint, params: (_, p) => ({ id: String(p.complaintId) }), body: (_, p) => ({ revision: p.revision, note: "contract" }), ids: { id: 404 } });
contract({ id: "CUS-COMPLAINT-EVENT-READ", method: "POST", path: "/api/v1/customers/me/complaints/{id}/events/{eventId}/read", status: 204, ...forStaff,
  params: s => ({ id: customerIds(s).complaintId, eventId: customerIds(s).complaintEventId || MISSING_ID }), ids: { id: 404, eventId: 404 } });
contract({ id: "CUS-COMPLAINT-UPDATES", method: "GET", path: "/api/v1/customers/me/complaint-updates/read", status: 200, ...forStaff });

// ---------------------------------------------------------------- files

contract({
  id: "FILE-UPLOAD", method: "POST", path: "/api/v1/files", as: "enterprise", status: 201,
  noHappy: "stores the file in object storage, which the teardown cannot delete",
  rules: [{ key: "rule.no-file", rule: "file part required", status: 400, request: () => ({ multipart: { other: "x" } }) }],
});
