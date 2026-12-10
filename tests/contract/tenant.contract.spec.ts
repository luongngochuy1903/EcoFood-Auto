import { randomUUID } from "node:crypto";
import { contract } from "./lib/contract";
import { newEmail, onboardPayload } from "./lib/fixtures";
import { MISSING_ID } from "./lib/http";

/** Tenants (onboarding, lookups, directory) and enterprises. */

contract({ id: "TEN-ROOT", method: "GET", path: "/api/v1/tenants/root", as: null, status: 200 });

contract({
  id: "TEN-LOGIN-INFO", method: "GET", path: "/api/v1/tenants/login-info", as: null, status: 200,
  query: s => ({ domain: s.enterprise.domainUrl }),
  rules: [{ key: "rule.unknown-domain", rule: "domain belongs to a tenant", status: 404, request: () => ({ query: { domain: "contract-unknown.invalid" } }) }],
});

contract({
  id: "TEN-DOMAIN", method: "GET", path: "/api/v1/tenants/domain-availability", as: null, status: 200,
  query: s => ({ domainUrl: s.enterprise.domainUrl }),
});

contract({
  id: "TEN-LIST", method: "GET", path: "/api/v1/tenants", as: "enterprise", status: 200,
  query: () => ({ tenantType: "SUB_TENANT" }),
});

contract({
  id: "TEN-DIRECTORY", method: "GET", path: "/api/v1/tenants/directory", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20, includeRegional: true }),
});

contract({
  id: "TEN-GET", method: "GET", path: "/api/v1/tenants/{id}", as: "enterprise", status: 200,
  params: s => ({ id: s.partner.tenantId }), ids: { id: 404 },
});

/** Full contact with the country: propositions need the partner's onboarding country. */
const contact = () => onboardPayload("x", "ECOSYSTEM_PARTNER", "x", "x@example.com").contact;

contract({
  id: "TEN-UPDATE", method: "PUT", path: "/api/v1/tenants/{id}", as: "enterprise", status: 200, repeatable: true,
  params: s => ({ id: s.partner.tenantId }), body: s => ({ tenantName: s.partner.name, contact: contact() }), ids: { id: 404 },
  // Rejected requests target a tenant that does not exist, so a wrongly accepted one changes nothing.
  rejectParams: () => ({ id: MISSING_ID }),
});

contract({
  id: "TEN-ONBOARD", method: "POST", path: "/api/v1/tenants", as: "enterprise", status: 201,
  // A sub-tenant (Ecosystem Partner) of the run's Enterprise, named after the run so the teardown deletes it.
  body: s => onboardPayload(`${s.runId}-ten-${randomUUID().slice(0, 6)}`, "ECOSYSTEM_PARTNER",
    `${s.enterprise.domainUrl}/${randomUUID().slice(0, 8)}`, newEmail(), s.enterprise.tenantId),
  forbidden: ["partner"],
  rules: [{ key: "rule.domain-taken", rule: "domainUrl not used by another tenant", status: 409,
    request: s => ({ body: onboardPayload(`${s.runId}-dup`, "ECOSYSTEM_PARTNER", s.partner.domainUrl, newEmail(), s.enterprise.tenantId) }) }],
});

contract({
  id: "ENT-LIST", method: "GET", path: "/api/v1/enterprises", as: "eco", status: 200,
  query: () => ({ enterpriseCategoryCode: "ENTERPRISE" }),
});
