import { randomUUID } from "node:crypto";
import { contract } from "./lib/contract";
import { CURRENCY, QUARTER, saleBody } from "./lib/fixtures";
import { MISSING_ID } from "./lib/http";
import { receipt } from "./lib/prepare";

/** Sale submission (Partner), invoices, customer receipts and the Business Dashboard. */

contract({
  id: "SALE-SUBMIT", method: "POST", path: "/api/v1/sales/transactions", as: "partner", status: 200, repeatable: true,
  body: s => saleBody(s.ids.planId),
  rules: [{ key: "rule.no-invoices", rule: "at least one invoice", status: 400, request: () => ({ body: { transaction: { invoices: [] } } }) },
    { key: "rule.no-items", rule: "at least one item per invoice", status: 400, request: () => ({ body: { transaction: { invoices: [{ items: [] }] } } }) }],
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
  id: "RCPT-ISSUE", method: "POST", path: "/api/v1/transactions/{invoiceId}/customer-receipt", as: "partner", status: 200,
  params: s => ({ invoiceId: s.ids.invoiceId }), body: () => ({ requestId: randomUUID() }), ids: { invoiceId: 404 },
  rules: [{ key: "rule.requestId-required", rule: "requestId required (not marked required in OpenAPI)", status: 400,
    request: s => ({ params: { invoiceId: s.ids.invoiceId }, body: {} }) }],
});

contract({
  id: "RCPT-REVOKE", method: "DELETE", path: "/api/v1/transactions/{invoiceId}/customer-receipt", as: "partner", status: 204,
  prepare: receipt, params: s => ({ invoiceId: s.ids.invoiceId }), ids: { invoiceId: 404 },
});

contract({
  id: "RCPT-EXTERNAL", method: "POST", path: "/api/v1/external/customer", as: "partner", status: 200,
  noHappy: "called by the external POS integration with its own credential",
  body: () => ({ requestId: randomUUID() }),
});

// ---------------------------------------------------------------- dashboard

const selection = (s: { ids: { propositionId: string } }) => ({
  currency: CURRENCY, year: QUARTER.year, period: "QUARTERLY", quarter: QUARTER.quarter, propositionId: s.ids.propositionId,
});
const selectionRules = [
  { key: "rule.unknown-currency", rule: "currency is ISO 4217 and enabled", status: 400, request: (s: never) => ({ query: { ...selection(s), currency: "ZZZ" } }) },
  { key: "rule.quarter-out-of-range", rule: "quarter 1..4", status: 400, request: (s: never) => ({ query: { ...selection(s), quarter: 9 } }) },
  { key: "rule.month-out-of-range", rule: "month 1..12", status: 400, request: (s: never) => ({ query: { ...selection(s), period: "MONTHLY", month: 13 } }) },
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
