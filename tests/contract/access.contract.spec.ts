import { contract } from "./lib/contract";
import { uniqueCode, uniqueName } from "./lib/fixtures";
import { MISSING_ID } from "./lib/http";
import { dar, darBody, permission, permissionBody, role, roleBody, user, userBody } from "./lib/prepare";

/**
 * Users, roles, permissions, groups (shared catalogs: everything created here is named after the run ID and deleted by
 * the teardown) and Data Access Rules.
 */

// ---------------------------------------------------------------- users

contract({
  id: "USR-CREATE", method: "POST", path: "/api/v1/users", as: "enterprise", status: 201,
  // A Partner admin may create users in its own tenant (the body assigns the partner tenant).
  body: s => userBody({ s }),
});

contract({
  id: "USR-GET", method: "GET", path: "/api/v1/users/{userId}", as: "enterprise", status: 200,
  params: s => ({ userId: s.partner.userId }), ids: { userId: 404 },
});

contract({ id: "USR-ELIGIBLE-TENANTS", method: "GET", path: "/api/v1/users/eligible-tenants", as: "enterprise", status: 200 });

contract({
  id: "USR-DIRECTORY", method: "GET", path: "/api/v1/users/directory", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20 }),
});

contract({
  id: "USR-ASSIGN", method: "POST", path: "/api/v1/users/{userId}/tenant-assignments", as: "enterprise", status: 200,
  prepare: async ctx => ({ ...await user(ctx), roleId: ctx.s.ids.roleId }),
  params: (_, p) => ({ userId: String(p.userId) }),
  body: (s, p) => ({ tenantAssignments: [{ tenantId: s.partner.tenantId, roleIds: [p.roleId] }] }),
  ids: { userId: 404 },
});

// ---------------------------------------------------------------- roles

contract({
  id: "ROLE-LIST", method: "GET", path: "/api/v1/roles", as: "eco", status: 200,
  query: () => ({ actor: "ECO" }),
  rules: [{ key: "rule.unknown-actor", rule: "actor is a known role actor", status: 400, request: () => ({ query: { actor: "NOT_AN_ACTOR" } }) }],
});

contract({ id: "ROLE-DIRECTORY", method: "GET", path: "/api/v1/roles/directory", as: "eco", status: 200 });

contract({
  id: "ROLE-CREATE", method: "POST", path: "/api/v1/roles", as: "eco", status: 201, repeatable: true,
  body: s => roleBody(s.runId), forbidden: ["partner"], rejectAs: "partner",
});

contract({
  id: "ROLE-GET", method: "GET", path: "/api/v1/roles/{roleId}", as: "eco", status: 200,
  params: s => ({ roleId: s.ids.roleId }), ids: { roleId: 404 },
});

contract({
  id: "ROLE-UPDATE", method: "PUT", path: "/api/v1/roles/{roleId}", as: "eco", status: 200,
  prepare: role, params: (_, p) => ({ roleId: String(p.roleId) }), body: s => roleBody(s.runId),
  ids: { roleId: 404 }, forbidden: ["partner"],
});

contract({
  id: "ROLE-PERMISSIONS", method: "GET", path: "/api/v1/roles/{roleId}/permissions", as: "eco", status: 200,
  params: s => ({ roleId: s.ids.roleId }), ids: { roleId: 404 },
});

contract({
  id: "ROLE-ADD-PERMISSIONS", method: "POST", path: "/api/v1/roles/{roleId}/permissions", as: "eco", status: 200,
  prepare: async ctx => ({ ...await role(ctx), ...await permission(ctx) }),
  params: (_, p) => ({ roleId: String(p.roleId) }), body: (_, p) => ({ permissionIds: [p.permissionId] }),
  ids: { roleId: 404 }, forbidden: ["partner"],
  rules: [{ key: "rule.unknown-permission", rule: "permissions exist", status: 404, prepare: role,
    request: (_, p) => ({ params: { roleId: String(p.roleId) }, body: { permissionIds: [MISSING_ID] } }) }],
});

// ---------------------------------------------------------------- permissions & groups

contract({
  id: "PERM-CREATE-FOR-ROLE", method: "POST", path: "/api/v1/permissions", as: "eco", status: 201,
  prepare: role, body: (s, p) => ({ roleId: p.roleId, permissions: [permissionBody(s.runId)] }), forbidden: ["partner"],
});

contract({
  id: "PERM-CREATE", method: "POST", path: "/api/v1/permissions/standalone", as: "eco", status: 201, repeatable: true,
  body: s => permissionBody(s.runId), forbidden: ["partner"], rejectAs: "partner",
});

contract({
  id: "PERM-GET", method: "GET", path: "/api/v1/permissions/{permissionId}", as: "eco", status: 200,
  params: s => ({ permissionId: s.ids.permissionId }), ids: { permissionId: 404 },
});

contract({
  id: "PERM-UPDATE", method: "PUT", path: "/api/v1/permissions/{permissionId}", as: "eco", status: 200,
  prepare: permission, params: (_, p) => ({ permissionId: String(p.permissionId) }), body: s => permissionBody(s.runId),
  ids: { permissionId: 404 }, forbidden: ["partner"],
});

contract({ id: "PERM-DIRECTORY", method: "GET", path: "/api/v1/permissions/directory", as: "eco", status: 200 });

contract({
  id: "GRP-CREATE", method: "POST", path: "/api/v1/groups", as: "eco", status: 201, repeatable: true,
  body: s => ({ group: { name: uniqueName(s.runId, "grp"), code: uniqueCode(s.runId, "grp"), groupType: "ROLE_GROUP" }, roles: [roleBody(s.runId)] }),
  forbidden: ["partner"], rejectAs: "partner",
});

contract({ id: "GRP-DIRECTORY", method: "GET", path: "/api/v1/groups/directory", as: "eco", status: 200 });

// ---------------------------------------------------------------- data access rules

contract({
  id: "DAR-CREATE", method: "POST", path: "/api/v1/data-access-rules", as: "enterprise", status: 201, repeatable: true,
  body: s => darBody({ s }),
  rules: [
    { key: "rule.entity-out-of-scope", rule: "business entity inside the caller's scope", status: 403, request: s => ({ body: { ...darBody({ s }), businessEntityId: MISSING_ID } }) },
    { key: "rule.user-not-in-tenant", rule: "users belong to the tenant (or its parent)", status: 400, request: s => ({ body: { ...darBody({ s }), userIds: [MISSING_ID] } }) },
    { key: "rule.limited-dashboard", rule: "dashboards are Full Access only", status: 400,
      request: s => ({ body: { ...darBody({ s }), accessLevel: "LIMITED_ACCESS", limitedEntityIds: [] } }) },
  ],
});

contract({
  id: "DAR-GET", method: "GET", path: "/api/v1/data-access-rules/{id}", as: "enterprise", status: 200,
  params: s => ({ id: s.ids.darId }), ids: { id: 404 },
});

contract({
  id: "DAR-UPDATE", method: "PUT", path: "/api/v1/data-access-rules/{id}", as: "enterprise", status: 200,
  prepare: dar, params: (_, p) => ({ id: String(p.darId) }), body: (s, p) => ({ ...darBody({ s }, String(p.ruleName)), description: "updated" }),
  ids: { id: 404 }, forbidden: ["partner"],
});

contract({
  id: "DAR-DELETE", method: "DELETE", path: "/api/v1/data-access-rules/{id}", as: "enterprise", status: 204,
  prepare: dar, params: (_, p) => ({ id: String(p.darId) }), ids: { id: 404 }, forbidden: ["partner"],
});

contract({
  id: "DAR-DIRECTORY", method: "GET", path: "/api/v1/data-access-rules/directory", as: "enterprise", status: 200,
  query: () => ({ page: 0, size: 20 }),
});

contract({ id: "DAR-TENANTS", method: "GET", path: "/api/v1/data-access-rules/tenants", as: "enterprise", status: 200 });

contract({
  id: "DAR-USERS", method: "GET", path: "/api/v1/data-access-rules/users", as: "enterprise", status: 200,
  query: s => ({ tenantId: s.partner.tenantId }),
  rules: [{ key: "rule.tenant-out-of-scope", rule: "tenant inside the caller's scope (unknown tenants too)", status: 403, request: () => ({ query: { tenantId: MISSING_ID } }) }],
});

contract({
  id: "DAR-ENTITIES", method: "GET", path: "/api/v1/data-access-rules/entities", as: "enterprise", status: 200,
  query: s => ({ tenantId: s.partner.tenantId, type: "BUSINESS_DASHBOARD" }),
  rules: [{ key: "rule.tenant-out-of-scope", rule: "tenant inside the caller's scope (unknown tenants too)", status: 403,
    request: () => ({ query: { tenantId: MISSING_ID, type: "BUSINESS_DASHBOARD" } }) }],
});
