import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:8080";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // report.json feeds tests/contract/cases.mjs (CASES.md).
  reporter: [["list"], ["html", { open: "never" }], ["json", { outputFile: "test-results/report.json" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Without these, waitForResponse/click/goto wait until the whole test times out (15 min for business flows).
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
  },
  projects: [
    // UI end-to-end flows (browser + frontend).
    
{ name: "chromium", testDir: "./tests/e2e", testMatch: "flow-*.spec.ts", use: { ...devices["Desktop Chrome"], channel: "msedge" } },

    // API contract tests (tests/contract): plain HTTP against E2E_API_URL, no browser and no frontend.
    // contract-setup builds provider state through the API, contract-teardown deletes it.
    { name: "contract-setup", testDir: "./tests/contract", testMatch: "contract.setup.ts", teardown: "contract-teardown" },
    { name: "contract-teardown", testDir: "./tests/contract", testMatch: "contract.teardown.ts" },
    { name: "contract", testDir: "./tests/contract", testMatch: "*.contract.spec.ts", dependencies: ["contract-setup"], fullyParallel: true },
  ],
  timeout: 30_000,
  // The SPA bootstraps, resolves the tenant and redirects to a remote Keycloak before its form renders.
  expect: { timeout: 30_000 },
});
