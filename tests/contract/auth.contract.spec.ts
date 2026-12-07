import { contract } from "./lib/contract";
import { keycloakLogin } from "./lib/fixtures";
import { FORGED_TOKEN, MISSING_ID } from "./lib/http";
import type { Schema } from "./lib/schema";
import { receipt } from "./lib/prepare";

/**
 * /api/v1/auth/**. OpenAPI documents these responses as a bare "object", so the token pair schema is declared here.
 * Logout is only called with junk tokens: a real logout invalidates every token of that user (global logout).
 */

const tokenPair: Schema = {
  type: "object", "x-non-null": ["accessToken", "refreshToken"],
  properties: { accessToken: { type: "string" }, refreshToken: { type: "string" }, keycloakClaims: { type: "object" } },
  "x-optional": ["keycloakClaims"],
};

contract({
  id: "AUTH-EXCHANGE", method: "POST", path: "/api/v1/auth/exchange", as: null, status: 200, response: tokenPair,
  prepare: async ctx => ({ token: await keycloakLogin(ctx.request, ctx.s.partner.realm, ctx.s.partner.clientId, ctx.s.partner.email, ctx.s.partner.password) }),
  body: (_, p) => ({ accessToken: p.token }),
  rules: [{ key: "rule.not-a-keycloak-token", rule: "token issued by Keycloak", status: 401, request: () => ({ body: { accessToken: FORGED_TOKEN } }) }],
});

contract({
  id: "AUTH-REFRESH", method: "POST", path: "/api/v1/auth/refresh-token", as: null, status: 200, response: tokenPair,
  body: s => ({ refreshToken: s.partner.refreshToken }),
  rules: [
    { key: "rule.invalid-token", rule: "refresh token issued by the backend", status: 401, request: () => ({ body: { refreshToken: "not-a-token" } }) },
    { key: "rule.access-token-as-refresh", rule: "token type is refresh", status: 401, request: s => ({ body: { refreshToken: s.partner.accessToken } }) },
  ],
});

contract({
  id: "AUTH-SWITCH", method: "POST", path: "/api/v1/auth/switch-tenant", as: "enterprise", status: 200, response: tokenPair,
  body: s => ({ tenantId: s.enterprise.tenantId }),
  rules: [{ key: "rule.not-a-member", rule: "user belongs to the tenant", status: 403, request: () => ({ body: { tenantId: MISSING_ID } }) }],
});

contract({
  id: "AUTH-LOGOUT", method: "POST", path: "/api/v1/auth/logout", as: null, status: 200,
  response: { type: "object", properties: { message: { type: "string" } }, "x-non-null": ["message"] },
  body: () => ({ accessToken: "junk", refreshToken: FORGED_TOKEN }),
});

contract({
  id: "AUTH-CUSTOMER-BOOTSTRAP", method: "POST", path: "/api/v1/auth/customers/bootstrap", as: null, status: 200,
  noHappy: "needs a Keycloak token of a customer account (customer realm)",
  body: s => ({ accessToken: FORGED_TOKEN, tenantId: s.enterprise.tenantId, register: false }),
  rules: [{ key: "rule.accessToken-required", rule: "accessToken required (not marked required in OpenAPI)", status: 400, request: () => ({ body: {} }) }],
});

contract({
  id: "AUTH-CUSTOMER-TENANT", method: "GET", path: "/api/v1/auth/customers/default-tenant", as: null, status: 200,
  response: { type: "object", properties: { tenantId: { type: "string" } }, "x-non-null": ["tenantId"] },
});

contract({
  id: "AUTH-CUSTOMER-CONFIG", method: "GET", path: "/api/v1/auth/customers/config", as: null, status: 200,
  query: s => ({ tenantId: s.enterprise.tenantId }),
  rules: [{ key: "rule.unknown-tenant", rule: "tenant exists", status: 404, request: () => ({ query: { tenantId: MISSING_ID } }) }],
});

contract({
  id: "AUTH-RECEIPT-VIEW", method: "POST", path: "/api/v1/auth/customer-receipts/view", as: null, status: 200,
  prepare: receipt, body: (_, p) => ({ token: p.token }),
  rules: [{ key: "rule.unknown-token", rule: "receipt token issued and not revoked", status: 404, request: () => ({ body: { token: "not-a-receipt-token" } }) }],
});
