import { randomUUID } from "node:crypto";
import { contract } from "./lib/contract";
import { CURRENCY, QUARTER, saleBody } from "./lib/fixtures";
import { MISSING_ID, env } from "./lib/http";

/** Sale submission and customer creation (Partner APIs), invoices and the Business Dashboard. */

/** A plan ID placeholder for item rules: the rule is rejected before the plan is looked up. */
const PLAN = "000000000000000000000000";
/** One rule per invalid item: a single invoice with that one item. */
const itemRules = (cases: [string, string, string, Record<string, unknown>][]) => cases.map(([key, rule, field, item]) => ({
  key: `rule.${key}`, rule, field, status: 400, request: () => ({ body: { transaction: { invoices: [{ items: [item] }] } } }),
}));

contract({
  id: "SALE-SUBMIT", method: "POST", path: "/api/v1/sales/transactions", as: "partner", status: 200, repeatable: true,
  body: s => saleBody(s.ids.planId),
  // OpenAPI documents the invoice as the wrong schema (name clash), so the item rules of BatchTransactionDtos are
  // written here by hand: planId @NotBlank @Size(max=100); quantity @NotNull 1..1000000, integer; actualPrice ≥ 0.
  rules: [
    { key: "rule.no-invoices", rule: "invoices: at least 1", field: "invoices", status: 400, request: () => ({ body: { transaction: { invoices: [] } } }) },
    { key: "rule.too-many-invoices", rule: "invoices: at most 100", field: "invoices", status: 400,
      request: s => ({ body: { transaction: { invoices: Array.from({ length: 101 }, () => saleBody(s.ids.planId).transaction.invoices[0]) } } }) },
    { key: "rule.invoice-null", rule: "invoices[i] not null", field: "invoices", status: 400, request: () => ({ body: { transaction: { invoices: [null] } } }) },
    { key: "rule.no-items", rule: "items: at least 1", field: "items", status: 400, request: () => ({ body: { transaction: { invoices: [{ items: [] }] } } }) },
    { key: "rule.items-missing", rule: "items required", field: "items", status: 400, request: () => ({ body: { transaction: { invoices: [{}] } } }) },
    { key: "rule.item-null", rule: "items[i] not null", field: "items", status: 400, request: () => ({ body: { transaction: { invoices: [{ items: [null] }] } } }) },
    { key: "rule.invoiceHolder-type", rule: "invoiceHolder is an object", field: "invoiceHolder", status: 400,
      request: s => ({ body: { transaction: { invoices: [{ invoiceHolder: "x", items: [{ planId: s.ids.planId, quantity: 1 }] }] } } }) },
    ...itemRules([
      ["planId-missing", "planId required", "planId", { quantity: 1 }],
      ["planId-blank", "planId not blank", "planId", { planId: "", quantity: 1 }],
      ["planId-too-long", "planId ≤ 100 chars", "planId", { planId: "p".repeat(101), quantity: 1 }],
      ["planId-type", "planId is a string", "planId", { planId: { id: 1 }, quantity: 1 }],
      ["quantity-missing", "quantity required", "quantity", { planId: PLAN }],
      ["quantity-zero", "quantity ≥ 1", "quantity", { planId: PLAN, quantity: 0 }],
      ["quantity-negative", "quantity ≥ 1", "quantity", { planId: PLAN, quantity: -1 }],
      ["quantity-too-large", "quantity ≤ 1000000", "quantity", { planId: PLAN, quantity: 1000001 }],
      ["quantity-fraction", "quantity is a whole number", "quantity", { planId: PLAN, quantity: 1.5 }],
      ["quantity-type", "quantity is a number", "quantity", { planId: PLAN, quantity: "abc" }],
      ["actualPrice-negative", "actualPrice ≥ 0", "actualPrice", { planId: PLAN, quantity: 1, actualPrice: -1 }],
      ["actualPrice-type", "actualPrice is a number", "actualPrice", { planId: PLAN, quantity: 1, actualPrice: "abc" }],
    ]),
  ],
});

const csv = (text: string) => ({ file: { name: "sales.csv", mimeType: "text/csv", buffer: Buffer.from(text) } });

contract({
  id: "SALE-CSV", method: "POST", path: "/api/v1/sales/transactions/csv", as: "partner", status: 200,
  // Columns are not documented in OpenAPI (BatchTransactionCsvParser): invoiceRef, planId, quantity, invoiceHolder.*, item.*
  multipart: s => csv(`invoiceRef,planId,quantity\nr1,${s.ids.planId},1\n`),
  rules: [
    { key: "rule.no-file", rule: "file part required", status: 400, request: () => ({ multipart: { other: "x" } }) },
    { key: "rule.missing-column", rule: "columns invoiceRef, planId, quantity required", status: 400, request: () => ({ multipart: csv("invoiceRef,quantity\nr1,1\n") }) },
    { key: "rule.unknown-column", rule: "only documented columns", status: 400, request: s => ({ multipart: csv(`invoiceRef,planId,quantity,bogus\nr1,${s.ids.planId},1,x\n`) }) },
  ],
});

contract({
  id: "TRX-LIST", method: "GET", path: "/api/v1/transactions", as: "partner", status: 200,
  query: () => ({ page: 0, size: 20 }),
  rules: [{ key: "rule.negative-size", rule: "size ≥ 1", status: 400, request: () => ({ query: { size: -1 } }) }],
});

contract({
  id: "TRX-GET", method: "GET", path: "/api/v1/transactions/{id}", as: "partner", status: 200,
  params: s => ({ id: s.ids.invoiceId }), ids: { id: 404 },
  rules: [{ key: "rule.other-tenant", rule: "invoice of another tenant is not visible", status: 404, as: "enterprise",
    request: s => ({ params: { id: s.ids.invoiceId } }) }],
});

contract({
  id: "RCPT-EXTERNAL", method: "POST", path: "/api/v1/external/customer", as: "partner", status: 200,
  // A distribution partner identifies a customer by email: creates the account under the customer-portal tenant.
  // The email starts with the run ID, so the teardown deletes the account (Mongo + Keycloak).
  repeatable: true,
  body: s => ({ email: `${s.runId}x${randomUUID().slice(0, 8)}@${env("E2E_MAIL_DOMAIN")}`.toLowerCase() }),
  // OpenAPI documents the body as IssueRequest {requestId} (name clash with the receipt API); the real body is
  // ExternalCustomerDtos.IssueRequest: email @NotBlank @Email @Size(max = 320).
  rules: [
    { key: "rule.email-missing", rule: "email required", field: "email", status: 400, request: () => ({ body: {} }) },
    { key: "rule.email-null", rule: "email required", field: "email", status: 400, request: () => ({ body: { email: null } }) },
    { key: "rule.email-blank", rule: "email not blank", field: "email", status: 400, request: () => ({ body: { email: "  " } }) },
    { key: "rule.email-invalid", rule: "email is an email address", field: "email", status: 400, request: () => ({ body: { email: "not-an-email" } }) },
    { key: "rule.email-too-long", rule: "email ≤ 320 chars", field: "email", status: 400,
      request: () => ({ body: { email: `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.${"e".repeat(63)}.com` } }) },
    { key: "rule.email-type", rule: "email is a string", field: "email", status: 400, request: () => ({ body: { email: { unexpected: "object" } } }) },
  ],
});

// ---------------------------------------------------------------- dashboard

const selection = (s: { ids: { propositionId: string } }) => ({
  currency: CURRENCY, year: QUARTER.year, period: "QUARTERLY", quarter: QUARTER.quarter, propositionId: s.ids.propositionId,
});
const selectionRules = [
  { key: "rule.unknown-currency", rule: "currency is ISO 4217 and enabled", status: 400, request: (s: never) => ({ query: { ...selection(s), currency: "ZZZ" } }) },
  { key: "rule.quarter-out-of-range", rule: "quarter 1..4", status: 400, request: (s: never) => ({ query: { ...selection(s), quarter: 9 } }) },
  { key: "rule.monthly-unsupported", rule: "period MONTHLY is not supported", status: 400, request: (s: never) => ({ query: { ...selection(s), period: "MONTHLY", month: 13 } }) },
  { key: "rule.tenant-out-of-scope", rule: "tenantId inside the caller's scope", status: 403, request: (s: never) => ({ query: { ...selection(s), tenantId: MISSING_ID } }) },
];

for (const [id, path] of [["DSH-SUMMARY", "summary"], ["DSH-WIDGET", "widget-data"], ["DSH-TRENDS", "trends"], ["DSH-COMPARISON", "comparison"]])
  contract({
    id, method: "GET", path: "/api/v1/dashboard/" + path, as: "enterprise", status: 200,
    query: selection, rules: selectionRules,
  });

contract({
  id: "DSH-FILTERS", method: "GET", path: "/api/v1/dashboard/filters", as: "enterprise", status: 200,
});

contract({
  id: "DSH-ACCESS", method: "GET", path: "/api/v1/dashboard/access", as: "enterprise", status: 200,
  query: () => ({ type: "BUSINESS_DASHBOARD" }),
  response: { type: "object", properties: { allowed: { type: "boolean" } }, "x-non-null": ["allowed"] },
});

contract({
  id: "DSH-INVOICES", method: "GET", path: "/api/v1/dashboard/invoices", as: "partner", status: 200,
  query: () => ({ page: 0, size: 20 }),
  rules: [{ key: "rule.tenant-out-of-scope", rule: "tenantId inside the caller's scope", status: 403, request: () => ({ query: { tenantId: MISSING_ID } }) }],
});

contract({
  id: "DSH-INVOICE-GET", method: "GET", path: "/api/v1/dashboard/invoices/{id}", as: "partner", status: 200,
  params: s => ({ id: s.ids.invoiceId }), ids: { id: 404 },
});

contract({
  id: "DSH-INVOICE-TENANTS", method: "GET", path: "/api/v1/dashboard/invoices/tenants", as: "enterprise", status: 200,
});
