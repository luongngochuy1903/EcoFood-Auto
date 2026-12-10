import { existsSync, readFileSync } from "node:fs";
import { test as teardown } from "@playwright/test";
import { purgeRunCustomer, purgeRunData, purgeRunRealms } from "./lib/fixtures";
import { STATE_FILE, type State, readRequestIds } from "./lib/http";

/**
 * Deletes everything this run created, like the e2e flows do: Mongo documents reachable from the run's tenant,
 * enterprise and user IDs (products, propositions, plans, orchestrators, invoices, rules...), the audit rows of the
 * run's own requests (matched by X-Request-Id, including rows under the ECO tenant), the run's Keycloak realm and the
 * run's customer (its app_user and its Keycloak user in the shared customer-portal realm, matched by run-prefixed email).
 * Only tenants/realms named after the run ID are deleted. Skipped with E2E_KEEP_DATA=1 or outside E2E_ENV_MODE=existing.
 */
teardown("contract · delete this run's data", async ({ request }, info) => {
  teardown.skip(process.env.E2E_ENV_MODE !== "existing" || process.env.E2E_KEEP_DATA === "1",
    "Cleanup only runs with E2E_ENV_MODE=existing and without E2E_KEEP_DATA=1");
  teardown.setTimeout(180_000);
  if (!existsSync(STATE_FILE)) return;
  const { runId, records }: State = JSON.parse(readFileSync(STATE_FILE, "utf8"));
  const [mongo, keycloak, customer] = await Promise.allSettled([
    purgeRunData(runId, records, readRequestIds()),
    purgeRunRealms(request, runId, records),
    purgeRunCustomer(request, runId, records),
  ]);
  await info.attach("cleanup", { contentType: "application/json", body: JSON.stringify({ runId,
    mongo: mongo.status === "fulfilled" ? mongo.value : String(mongo.reason),
    keycloak: keycloak.status === "fulfilled" ? keycloak.value : String(keycloak.reason),
    customer: customer.status === "fulfilled" ? customer.value : String(customer.reason) }, null, 2) });
  for (const result of [mongo, keycloak, customer]) if (result.status === "rejected") throw result.reason;
});
