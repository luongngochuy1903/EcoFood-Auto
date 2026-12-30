import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { MongoClient, ObjectId, type Document } from "mongodb";
import { expect, test as base, type APIRequestContext, type Browser, type Locator, type Page } from "@playwright/test";

/**
 * Flow 02 → Submit Transaction (200) → Data Access Rules → Verify Dashboard
 * (Enterprise: Proposition-level target; Ecosystem Partner: partner target).
 * Self-contained: every helper this flow needs lives in this file.
 */

interface Journey {
  browser: Browser;
  page: Page;
  request: APIRequestContext;
  enterprisePage: Page;
  partnerPage: Page;
  records: Record<string, string>;
  runId: string;
  verify(action: string): void;
}

type Tenant = Awaited<ReturnType<typeof onboard>>;

type Session = Tenant & { password: string; accessToken: string };

/** Expected values entered on the Proposition (current quarter, in the Proposition currency). */
const TARGETS = { propositionRevenue: 1000, partnerRevenue: 400, salePrice: 100, unitCost: 1 } as const;

const test = base.extend<{ journey: Journey }>({
  journey: async ({ browser, page, request }, use, info) => {
    test.setTimeout(900_000);
    const runId = "e2e" + randomUUID().slice(0, 8);
    const existingBackend = process.env.E2E_ENV_MODE === "existing";
    for (const key of ["E2E_ADMIN_URL", "E2E_ADMIN_EMAIL", "E2E_ADMIN_PASSWORD",
      "E2E_API_URL", "E2E_KEYCLOAK_URL", "E2E_TEMPMAIL_URL", "E2E_MAIL_DOMAIN"]) env(key);
    // On an existing backend the run deletes its own data afterwards (E2E_KEEP_DATA=1 keeps it for debugging).
    const purge = existingBackend && process.env.E2E_KEEP_DATA !== "1";
    if (purge) for (const key of ["E2E_MONGO_URI", "E2E_MONGO_DATABASE",
      "E2E_KEYCLOAK_ADMIN_USERNAME", "E2E_KEYCLOAK_ADMIN_PASSWORD"]) env(key);
    const records: Record<string, string> = { runId };
    REQUEST_IDS.clear();
    const enterpriseContext = await browser.newContext();
    const partnerContext = await browser.newContext();
    const enterprisePage = await enterpriseContext.newPage();
    const partnerPage = await partnerContext.newPage();
    // A frontend compiled against another backend must never submit data there.
    for (const context of [page.context(), enterpriseContext, partnerContext]) {
      await context.route("**/api/v1/**", route =>
        new URL(route.request().url()).origin === new URL(env("E2E_API_URL")).origin
          ? route.continue() : route.abort("blockedbyclient"));
      context.on("response", response => {
        if (new URL(response.url()).origin === new URL(env("E2E_API_URL")).origin) trackRequestId(response.headers());
      });
    }
    if (!existingBackend) runLifecycle("verify-environment", runId, {});
    try {
      await use({ browser, page, request, enterprisePage, partnerPage, records, runId,
        verify: (action) => { if (!existingBackend) runLifecycle(action, runId, records); } });
    } finally {
      try {
        if (info.status !== info.expectedStatus) {
          for (const [name, activePage] of [["eco", page], ["enterprise", enterprisePage], ["partner", partnerPage]] as const) {
            if (!activePage.isClosed() && activePage.url() !== "about:blank") await info.attach(name + "-failure", {
              body: await activePage.screenshot({ fullPage: true, mask: [activePage.locator('input[type="password"]')] }),
              contentType: "image/png",
            });
          }
        }
        await info.attach("run-resources", { body: JSON.stringify(records, null, 2), contentType: "application/json" });
        await Promise.all([enterpriseContext.close(), partnerContext.close()]);
      } finally {
        if (!existingBackend) runLifecycle("cleanup", runId, records);
        else if (purge) {
          // Mongo and Keycloak are cleaned independently, so one failing still lets the other run.
          const [mongo, keycloak] = await Promise.allSettled([purgeRunData(runId, records), purgeRunRealms(request, runId, records)]);
          await info.attach("cleanup", { contentType: "application/json", body: JSON.stringify({
            mongo: mongo.status === "fulfilled" ? mongo.value : String(mongo.reason),
            keycloak: keycloak.status === "fulfilled" ? keycloak.value : String(keycloak.reason) }, null, 2) });
          for (const result of [mongo, keycloak]) if (result.status === "rejected") throw result.reason;
        }
      }
    }
  },
});

test.describe.configure({ retries: 0 });
test.skip(process.env.E2E_BUSINESS !== "1", "Business test environment required (E2E_BUSINESS=1)");

test("Flow 03 · Sale transaction, data access rules and Business Dashboard", async ({ journey }) => {
  const enterprise = await onboardEnterprise(journey);
  const partner = await onboardPartner(journey, enterprise);
  await createCatalog(journey, enterprise, partner);
  await submitTransaction(journey, partner);
  await createDataAccessRules(journey, enterprise, partner);
  await verifyDashboards(journey, enterprise, partner);
});

/** ECO Admin onboards an Enterprise; its admin verifies the email, sets a password and logs in. */
async function onboardEnterprise(journey: Journey): Promise<Session> {
  return test.step("01 · Onboard Enterprise → Verify Email → Admin Login", async () => {
    const admin = await loginEcoAdmin(journey.page);
    const tenant = await onboard(journey.page, "Enterprise", journey.runId);
    const { records } = journey;
    Object.assign(records, { enterpriseTenantId: tenant.tenantId, enterpriseDomain: tenant.url, enterpriseAdminEmail: tenant.email,
      enterpriseRealm: tenant.realm });
    const detail = await api(journey.request, admin.accessToken, "tenants/" + tenant.tenantId);
    expect(detail.enterpriseId).toMatch(/^[a-f\d]{24}$/i);
    records.enterpriseId = detail.enterpriseId;
    journey.verify("verify-enterprise");

    const password = await activate(journey.browser, journey.request, tenant);
    const session = await login(journey.enterprisePage, tenant.url, tenant.email, password);
    expectClaims(session, tenant.tenantId, "ENTERPRISE_ADMIN");
    return { ...tenant, password, accessToken: session.accessToken };
  });
}

/** Enterprise Admin onboards an Ecosystem Partner under itself; the partner admin verifies and logs in. */
async function onboardPartner(journey: Journey, enterprise: Session): Promise<Session> {
  return test.step("01b · Onboard Ecosystem Partner → Verify Email → Partner Admin Login", async () => {
    await journey.enterprisePage.goto(new URL("/", enterprise.url).href);
    const tenant = await onboard(journey.enterprisePage, "Ecosystem Partner", journey.runId + "p");
    Object.assign(journey.records, { partnerId: tenant.tenantId, partnerDomain: tenant.url, partnerAdminEmail: tenant.email,
      partnerRealm: tenant.realm });
    const password = await activate(journey.browser, journey.request, tenant);
    const session = await login(journey.partnerPage, tenant.url, tenant.email, password);
    expectClaims(session, tenant.tenantId, "TENANT_ADMIN");
    return { ...tenant, password, accessToken: session.accessToken };
  });
}

/** Create Product → Approve Product → Create Proposition → Create Plan (Enterprise), Sale Orchestrator (partner). */
async function createCatalog(journey: Journey, enterprise: Session, partner: Session) {
  const { enterprisePage: page, records, request } = journey;
  const period = currentQuarter();

  await test.step("02 · Create Product and submit it for review", async () => {
    await page.goto(new URL("/product-library/products/new", enterprise.url).href);
    await page.locator('input[name="productType"][value="STANDALONE"]').check();
    await click(page, "Next");
    await page.getByLabel(/^Product name/).fill(journey.runId);
    const category = page.getByRole("combobox", { name: /^Category/ });
    await category.fill("Main dishes");
    await category.press("Escape");
    await click(page, "Next");
    await click(page, "Skip ingredients");
    await click(page, "Skip recipe");
    const submitted = await clickAndWait(page, "Submit for review", "POST", /\/products\/[a-f\d]{24}\/submit$/);
    expect(submitted.status).toBe("PENDING_REVIEW");
    records.productId = submitted.id;
    records.productVersion = String(submitted.version);
  });

  await test.step("03 · Approve Product", async () => {
    await page.goto(new URL("/product-library/products/" + records.productId, enterprise.url).href);
    await nextUntil(page, page.getByRole("button", { name: "Approve", exact: true }));
    const approved = await clickAndWait(page, "Approve", "POST",
      new RegExp(`/products/${records.productId}/processes/${records.productVersion}/approve$`));
    expect(approved.status).toBe("APPROVED");
    const product = await api(request, enterprise.accessToken, "products/" + records.productId);
    expect(product).toMatchObject({ id: records.productId, status: "APPROVED" });
  });

  await test.step("04 · Create Proposition with general and partner revenue targets", async () => {
    const createProposition = page.getByRole("button", { name: "Create Proposition", exact: true });
    await nextUntil(page, createProposition);
    await createProposition.click();
    await expect(page).toHaveURL(/\/product-library\/propositions\/new$/);
    await page.getByLabel(/^Proposition name/).fill(journey.runId);
    await multiPick(page, /^Distribution partners/, new RegExp(escape(partner.name)));
    await click(page, "Next");
    // Business Targets: quarterly revenue for the Proposition, then the partner's own indicators.
    const revenueLabel = new RegExp(`^Revenue Q${period.quarter}/${period.year} `);
    await page.getByLabel(revenueLabel).first().fill(String(TARGETS.propositionRevenue));
    for (const [kind, value] of [["enterprise", "60"], ["platform", "10"], ["Partner", "30"]])
      await page.getByLabel(new RegExp(`^${kind} profit share`)).fill(value);
    await page.getByRole("button", { name: /^\+ Indicators:/ }).first().click();
    await page.getByLabel(revenueLabel).nth(1).fill(String(TARGETS.partnerRevenue));
    await click(page, "Next");
    const proposition = await clickAndWait(page, "Create Draft Proposition", "POST", /\/api\/v1\/propositions$/, 201);
    records.propositionId = proposition.id;
    records.currency = proposition.definition.currency;
    expect(proposition.productIds).toContain(records.productId);
    expect(proposition.definition.distributionPartnerIds).toEqual([partner.tenantId]);
    expect(Number(quarterRow(proposition.definition.expectMetrics, period)?.revenue)).toBe(TARGETS.propositionRevenue);
    const partnerTargets = proposition.definition.partnerMetrics.find((m: { tenantId: string }) => m.tenantId === partner.tenantId);
    expect(Number(quarterRow(partnerTargets?.expectMetrics, period)?.revenue)).toBe(TARGETS.partnerRevenue);
    await expect(page).toHaveURL(new RegExp(`/product-library/propositions/${proposition.id}$`));
  });

  await test.step("05 · Create Plan, submit and approve it", async () => {
    const propositionUrl = (path = "") => new URL(`/product-library/propositions/${records.propositionId}${path}`, enterprise.url).href;
    await page.goto(propositionUrl("/plans/new"));
    // A Proposition can hold several products: pick the source product first, which loads its versions.
    await page.locator("main").getByLabel(/^Source product \*/).click();
    await page.locator(".fe-select__panel").getByRole("option", { name: new RegExp(`^${journey.runId}( \\(|$)`) }).click();
    await page.getByLabel(/^Source product version/).click(); // The picker button is named by its enclosing <label>.
    await page.getByRole("option", { name: new RegExp(`^v${records.productVersion} ·`) }).click();
    await page.getByLabel(/^Plan name/).fill(journey.runId);
    // Plans tick Sub-Tenants (checkbox "<name> (<country>)") instead of a Country of Sale.
    await page.locator("fieldset.prop-tenant-picker").getByRole("checkbox", { name: new RegExp("^" + escape(partner.name) + " \\(") }).check();
    await click(page, "Next");
    await click(page, "Skip ingredients");
    await click(page, "Skip recipe");
    for (const label of ["Ingredient cost", "Packaging cost", "Labor cost", "Operation cost", "Marketing fee"])
      await page.getByLabel(new RegExp(`^${label} \\(`)).fill(String(TARGETS.unitCost));
    await page.getByLabel("Selling price", { exact: true }).fill(String(TARGETS.salePrice));
    const saved = await clickAndWait(page, "Save Plan", "POST", new RegExp(`/propositions/${records.propositionId}/plans$`), 201);
    const plan = saved.plans.find((p: { name: string }) => p.name === journey.runId);
    expect(plan).toMatchObject({ status: "DRAFT", tenantIds: [partner.tenantId] });
    records.planId = plan.id;
    records.planCurrency = plan.costing.currency;
    expect(records.planCurrency).toBe(records.currency);

    await page.goto(propositionUrl("/plans/" + plan.id));
    await nextUntil(page, page.getByRole("button", { name: "Submit Plan for Review" }));
    await clickAndWait(page, "Submit Plan for Review", "POST", new RegExp(`/plans/${plan.id}/submit$`));
    await page.goto(propositionUrl("/plans/" + plan.id));
    await nextUntil(page, page.getByRole("button", { name: "Approve Plan" }));
    const approved = await clickAndWait(page, "Approve Plan", "POST", new RegExp(`/plans/${plan.id}/approve$`));
    expect(approved.plans.find((p: { id: string }) => p.id === plan.id)).toMatchObject({ status: "APPROVED", active: true });
    const assigned = await api(request, partner.accessToken, `propositions/${records.propositionId}/plans/${plan.id}`);
    expect(assigned).toMatchObject({ id: plan.id, status: "APPROVED", active: true, tenantIds: [partner.tenantId] });
  });

  await test.step("06 · Partner creates the Sale Orchestrator", async () => {
    const partnerPage = journey.partnerPage;
    await partnerPage.goto(new URL(`/product-library/propositions/${records.propositionId}?tab=orchestrator`, partner.url).href);
    await click(partnerPage, "Create Sale Orchestrator");
    await partnerPage.locator("form.sale-form").getByLabel(/^Name/).fill(journey.runId + " sales");
    await partnerPage.locator(".sale-plan-picker").getByRole("button").first().click();
    await partnerPage.getByRole("option", { name: new RegExp("^" + escape(journey.runId)) }).click();
    await partnerPage.keyboard.press("Escape");
    const orchestrator = await clickAndWait(partnerPage, "Save", "POST",
      new RegExp(`/propositions/${records.propositionId}/sale-orchestrators$`), 201);
    records.saleOrchestratorId = orchestrator.id;
    const saved = await api(request, partner.accessToken,
      `propositions/${records.propositionId}/sale-orchestrators/${orchestrator.id}`);
    expect(saved.plans.map((p: { planId: string }) => p.planId)).toEqual([records.planId]);
  });
}

/** Partner submits one unit of the Plan through the sales API; the invoice is accepted. */
async function submitTransaction(journey: Journey, partner: Session) {
  return test.step("07 · Submit Transaction (200)", async () => {
    const { records, request } = journey;
    const response = await request.post(new URL("/api/v1/sales/transactions", env("E2E_API_URL")).href, {
      headers: { Authorization: `Bearer ${partner.accessToken}` }, maxRedirects: 0,
      data: { transaction: { invoices: [{ items: [{ planId: records.planId, quantity: 1 }] }] } },
    });
    trackRequestId(response.headers());
    expect(response.status(), "POST /api/v1/sales/transactions").toBe(200);
    const body = await response.json();
    expect(body.transaction.invoices).toHaveLength(1);
    expect(body.transaction.invoices[0], JSON.stringify(body.transaction.invoices[0].error)).toMatchObject({ result: "ACCEPTED" });

    // Sales-API invoices carry plan/proposition/orchestrator on each planLines[] entry, not on the invoice.
    type PlanLine = { planId: string };
    const invoices = async () => (await api(request, partner.accessToken, "transactions?size=100")).content
      .filter((invoice: { planLines?: PlanLine[] }) => (invoice.planLines ?? []).some(line => line.planId === records.planId));
    await expect.poll(async () => (await invoices()).length, { timeout: 60_000 }).toBe(1);
    const [invoice] = await invoices();
    expect(invoice).toMatchObject({ tenantId: partner.tenantId, distributionPartnerId: partner.tenantId,
      currency: records.currency, status: "ACCEPTED" });
    expect(invoice.planLines).toHaveLength(1);
    expect(invoice.planLines[0]).toMatchObject({ planId: records.planId, orchestratorId: records.saleOrchestratorId,
      quantity: 1, snapshot: { propositionId: records.propositionId, productId: records.productId } });
    expect(Number(invoice.totalAmount)).toBe(Number(invoice.planLines[0].amount));
    records.transactionId = invoice.id;
    records.invoiceAmount = String(invoice.totalAmount);
    journey.verify("verify-invoice");
  });
}

/**
 * Enterprise Admin grants Business Dashboard access through Data Access Rules: one rule on its own
 * tenant (itself) and one on the partner tenant (itself + the partner admin).
 */
async function createDataAccessRules(journey: Journey, enterprise: Session, partner: Session) {
  return test.step("08 · Data Access Rules for the Business Dashboard", async () => {
    const page = journey.enterprisePage;
    const rules: [Tenant, string, string[]][] = [
      [enterprise, "enterprise", [enterprise.email]],
      [partner, "ecosystem partner", [enterprise.email, partner.email]],
    ];
    for (const [tenant, type, emails] of rules) {
      await page.goto(new URL("/users/data-access-rules/new", enterprise.url).href);
      await expect(page.getByRole("heading", { name: "New Data Access Rule" })).toBeVisible();
      await pick(page, /^Business Entity/, `${tenant.name} - ${type}`);
      await page.getByLabel(/^Rule Name/).fill(`${journey.runId} ${type}`);
      await page.getByLabel(/^Description/).fill("E2E Business Dashboard access");
      await multiPick(page, /^Entity Type/, "Business Dashboard");
      await click(page, "Next");
      for (const email of emails) await multiPick(page, /^Users/, new RegExp(escape(`(${email})`)));
      const rule = await clickAndWait(page, "Save", "POST", /\/api\/v1\/data-access-rules$/, 201);
      expect(rule).toMatchObject({ businessEntityId: tenant.tenantId, accessLevel: "FULL_ACCESS",
        accessEntityTypes: ["BUSINESS_DASHBOARD"], assignedUserCount: emails.length });
      journey.records[`dataAccessRule-${tenant.tenantId}`] = rule.id;
    }
  });
}

/**
 * Enterprise view uses the Proposition-level target; the Ecosystem Partner view (selected by the
 * Enterprise, or the partner's own session) uses the partner target configured on the Proposition.
 */
async function verifyDashboards(journey: Journey, enterprise: Session, partner: Session) {
  const { records, request } = journey;
  const period = currentQuarter();
  const revenue = Number(records.invoiceAmount);
  const query = (tenantIds: string[]) => new URLSearchParams({ tenantIds: tenantIds.join(","),
    propositionId: records.propositionId, currency: records.currency, year: String(period.year),
    period: "QUARTERLY", quarter: String(period.quarter) });
  const summary = async (token: string, tenantIds: string[]) =>
    (await api(request, token, "dashboard/summary?" + query(tenantIds))).metrics;

  await test.step("09 · Verify Dashboard as Enterprise (Proposition target)", async () => {
    await expect.poll(async () => Number((await summary(enterprise.accessToken, [enterprise.tenantId])).totalSalesVolume.actual),
      { timeout: 90_000, intervals: [1000, 3000] }).toBe(1);
    const own = await summary(enterprise.accessToken, [enterprise.tenantId]);
    expect(Number(own.revenue.actual)).toBe(revenue);
    expect(Number(own.revenue.expected)).toBe(TARGETS.propositionRevenue);
    expect(own.revenue.expectedStatus).toBe("CONFIGURED");
    expect(Number(own.revenue.variance)).toBe(revenue - TARGETS.propositionRevenue);

    const page = journey.enterprisePage;
    await openDashboard(page, enterprise.url);
    await filterDashboard(page, records, period);
    await expectKpi(page, "revenue", revenue, TARGETS.propositionRevenue, records.currency);
    await expectKpi(page, "totalSalesVolume", 1, null, "PLAN");

    // Same Enterprise session, partner tenant selected: the partner's own target applies.
    const partnerOnly = await summary(enterprise.accessToken, [partner.tenantId]);
    expect(Number(partnerOnly.revenue.expected)).toBe(TARGETS.partnerRevenue);
    await selectDashboardTenants(page, [`${partner.name} - ecosystem partner`], [`${enterprise.name} - enterprise`]);
    await filterDashboard(page, records, period); // Changing tenants clears the Proposition filter.
    await expectKpi(page, "revenue", revenue, TARGETS.partnerRevenue, records.currency);
  });

  await test.step("10 · Verify Dashboard as Ecosystem Partner (partner target)", async () => {
    const own = await summary(partner.accessToken, [partner.tenantId]);
    expect(Number(own.totalSalesVolume.actual)).toBe(1);
    expect(Number(own.revenue.actual)).toBe(revenue);
    expect(Number(own.revenue.expected)).toBe(TARGETS.partnerRevenue);
    expect(Number(own.revenue.achievementPercent)).toBeCloseTo(revenue * 100 / TARGETS.partnerRevenue, 2);

    const page = journey.partnerPage;
    await openDashboard(page, partner.url);
    await filterDashboard(page, records, period);
    await expectKpi(page, "revenue", revenue, TARGETS.partnerRevenue, records.currency);
    records.dashboardValidationResult = "PASS";
  });
}

async function openDashboard(page: Page, url: string) {
  await page.goto(new URL("/manager", url).href);
  await expect(page.getByRole("heading", { name: "Business Dashboard", exact: true })).toBeVisible();
  await expect(page.locator(".dashboard-tenant-picker").getByRole("button").first()).toBeVisible();
}

async function filterDashboard(page: Page, records: Record<string, string>, period: { year: number; quarter: number }) {
  await pick(page, /^Proposition$/, records.runId); // The Proposition is named after the run.
  // Currency is locked to the viewing Tenant's currency (read-only input), not a filter any more.
  await expect(page.locator(".business-filters").getByLabel(/^Currency/)).toHaveValue(records.currency);
  await pick(page, /^Year$/, String(period.year));
  await pick(page, /^Period type$/, "Quarterly");
  await pick(page, /^Quarter$/, String(period.quarter));
}

/** The tenant filter is a CoreMultiSelect without an accessible label, so multiPick cannot find it. */
async function selectDashboardTenants(page: Page, check: string[], uncheck: string[]) {
  const panel = page.locator(".fe-multiselect__panel");
  await page.locator(".dashboard-tenant-picker").getByRole("button").first().click();
  await expect(panel).toBeVisible();
  for (const name of check) await panel.getByRole("checkbox", { name, exact: true }).check();
  for (const name of uncheck) await panel.getByRole("checkbox", { name, exact: true }).uncheck();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
}

async function expectKpi(page: Page, kpi: string, actual: number, expected: number | null, unit: string) {
  const card = page.getByTestId("kpi-" + kpi);
  await expect(card.locator("strong")).toHaveText(dashboardValue(actual, unit), { timeout: 120_000 });
  await expect(card).toContainText("Expected: " + (expected == null ? "Expected values are not configured" : dashboardValue(expected, unit)));
}

/** Mirrors formatDashboardValue in EcoFood-FE businessDashboard.js. */
function dashboardValue(value: number, unit: string) {
  const options: Intl.NumberFormatOptions = unit === "PLAN" ? { maximumFractionDigits: 4 } : { style: "currency", currency: unit };
  return new Intl.NumberFormat("vi-VN", options).format(value);
}

function loginEcoAdmin(page: Page) {
  return login(page, env("E2E_ADMIN_URL"), env("E2E_ADMIN_EMAIL"), env("E2E_ADMIN_PASSWORD"));
}

function expectClaims(session: { accessToken: string; keycloakClaims: Record<string, unknown> }, tenantId: string, role: string) {
  expect(session.keycloakClaims.email_verified).toBe(true);
  const claims = JSON.parse(Buffer.from(session.accessToken.split(".")[1], "base64url").toString());
  expect(claims.tenantId).toBe(tenantId);
  expect(claims.roles).toContain(role);
}

async function login(page: Page, url: string, email: string, password: string) {
  await page.goto(url);
  await expect(page.locator("#username")).toBeVisible();
  expect(new URL(page.url()).origin).toBe(new URL(env("E2E_KEYCLOAK_URL")).origin);
  await page.locator("#username").fill(email);
  const passwordField = page.locator("#password");
  if (!(await passwordField.isVisible())) {
    await page.locator("#username").press("Enter");
    await expect(passwordField).toBeVisible();
  }
  await passwordField.fill(password);
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === new URL("/api/v1/auth/exchange", env("E2E_API_URL")).href && r.request().method() === "POST"),
    passwordField.press("Enter"),
  ]);
  expect(response.status()).toBe(200);
  const session = await response.json();
  await expect(page).toHaveURL(u => u.host === new URL(url).host && !u.pathname.includes("callback"));
  return session;
}

/** Tenant Onboarding page: Partner type and Country are CoreSelect (button + listbox), not native selects. */
async function onboard(page: Page, partnerType: string, name: string) {
  const email = randomUUID().replaceAll("-", "") + "@" + env("E2E_MAIL_DOMAIN");
  await page.goto(new URL("/partner/tenants/onboarding", page.url()).href);
  await expect(page.getByRole("heading", { name: "Tenant Onboarding" })).toBeVisible();
  await pick(page, /^Partner type \*/, partnerType);
  await page.getByLabel(/^Tenant name/).fill(name);
  await page.getByLabel(/^(Subdomain|Domain path)/).fill(name);
  await expect(page.getByText("This domain is available.")).toBeVisible();
  await page.getByLabel(/^Email \*/).fill(email);
  await page.getByLabel(/^First name/).fill("Test");
  await page.getByLabel(/^Last name/).fill("Admin");
  await page.getByLabel(/^Contact first name/).fill("Test");
  await page.getByLabel(/^Contact last name/).fill("Admin");
  await pick(page, /^Country \*/, "Vietnam", "Vietnam");
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === new URL("/api/v1/tenants", env("E2E_API_URL")).href && r.request().method() === "POST"),
    click(page, "Create tenant"),
  ]);
  expect(response.status()).toBe(201);
  const tenant = await response.json();
  expect(tenant.tenantId).toMatch(/^[a-f\d]{24}$/i);
  const domain = response.request().postDataJSON().domainUrl as string;
  return { ...tenant as { tenantId: string; realm: string }, email, name, url: new URL(page.url()).protocol + "//" + domain };
}

async function activate(browser: Browser, request: APIRequestContext, tenant: Tenant) {
  const context = await browser.newContext();
  try {
    return await setPassword(await context.newPage(), request, tenant);
  } finally {
    await context.close();
  }
}

async function setPassword(page: Page, request: APIRequestContext, tenant: Tenant) {
  const password = randomUUID() + "aB9!";
  const verification = await actionLink(request, tenant.email, tenant.realm);
  await page.goto(verification.url);
  const confirm = page.getByRole("link", { name: /proceed/i })
    .or(page.locator("form").getByRole("button", { name: /proceed|continue/i })).first();
  if (await confirm.isVisible()) await confirm.click();
  const newPassword = page.locator("#password-new");
  if (!(await newPassword.isVisible())) {
    // sendVerifyEmail can finish verification without setting the user's first credential.
    await page.goto(tenant.url);
    await page.locator('a[href*="reset-credentials"]').click();
    await page.locator("#username").fill(tenant.email);
    await page.locator("form input[type=submit], form button[type=submit]").first().click();
    await page.goto((await actionLink(request, tenant.email, tenant.realm, verification.id)).url);
    if (await confirm.isVisible()) await confirm.click();
  }
  await newPassword.fill(password);
  await page.locator("#password-confirm").fill(password);
  await page.locator("form input[type=submit], form button[type=submit]").first().click();
  await expect(newPassword).toBeHidden();
  return password;
}

async function actionLink(request: APIRequestContext, email: string, realm: string, previousId = "") {
  const inbox = new URL("/api/mails", env("E2E_TEMPMAIL_URL"));
  const idp = new URL(env("E2E_KEYCLOAK_URL"));
  let result = { id: "", url: "" };
  await expect.poll(async () => {
    const search = await request.get(inbox.href, { params: { email } });
    expect(search.status()).toBe(200);
    const list = await search.json();
    expect(list.result, "TempMail.Plus inbox read").toBe(true);
    for (const message of list.mail_list) {
      const id = String(message.mail_id);
      if (id === previousId) continue;
      const detail = await request.get(inbox.href + "/" + encodeURIComponent(id), { params: { email } });
      expect(detail.status()).toBe(200);
      const body = await detail.json();
      for (const raw of (String(body.html || "") + "\n" + String(body.text || "")).match(/https?:\/\/[^\s<>"']+/g) || []) {
        let link = new URL(raw.replace(/&amp;/g, "&"));
        if (link.pathname.startsWith("/tr/cl/")) { // Brevo click tracking: read the real link without opening it.
          const target = (await request.get(link.href, { maxRedirects: 0 })).headers().location;
          if (!target) continue;
          link = new URL(target, link);
        }
        if (link.origin === idp.origin && link.pathname.endsWith("/realms/" + realm + "/login-actions/action-token")) {
          result = { id, url: link.href };
          return true;
        }
      }
    }
    return false;
  }, { timeout: 90_000, intervals: [2000, 5000] }).toBe(true);
  return result;
}

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

/** Clicks a button and returns the JSON of the API call it triggers (method + URL pattern). */
async function clickAndWait(page: Page, name: string, method: string, url: RegExp, status = 200) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method() === method && url.test(new URL(r.url()).pathname)
      && new URL(r.url()).origin === new URL(env("E2E_API_URL")).origin),
    click(page, name),
  ]);
  expect(response.status(), `${method} ${new URL(response.url()).pathname}: ${await response.text()}`).toBe(status);
  return response.json();
}

/** Wizards (Product/Plan detail) only show lifecycle actions on their last step. */
async function nextUntil(page: Page, target: Locator) {
  for (let i = 0; i < 6 && !(await target.isVisible()); i++) {
    await click(page, "Next");
  }
  await expect(target).toBeVisible();
}

/** fe-core CoreSelect: a trigger button inside the field label, then a listbox of option buttons. */
async function pick(page: Page, label: RegExp, option: string, search?: string) {
  await page.locator("main").getByLabel(label).first().click(); // Sidebar links carry aria-labels too (e.g. "Users").
  const panel = page.locator(".fe-select__panel");
  await expect(panel).toBeVisible();
  if (search) await panel.locator(".fe-select__search").fill(search);
  await panel.getByRole("option", { name: option, exact: true }).click();
  await expect(panel).toBeHidden();
}

/** fe-core CoreMultiSelect: a trigger button, then a panel of checkboxes; closed with Escape. */
async function multiPick(page: Page, label: RegExp, option: string | RegExp) {
  const panel = page.locator(".fe-multiselect__panel");
  await page.locator("main").getByLabel(label).first().click(); // Sidebar links carry aria-labels too (e.g. "Users").
  await expect(panel).toBeVisible();
  await panel.getByRole("checkbox", { name: option }).check();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
}

function env(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing test configuration: ${name}`);
  return value;
}

async function api(request: APIRequestContext, token: string, path: string,
  method: "GET" | "POST" = "GET", status = 200, data?: unknown) {
  const url = new URL("/api/v1/" + path, env("E2E_API_URL"));
  const response = await request.fetch(url.href, { method, data, maxRedirects: 0, headers: { Authorization: `Bearer ${token}` } });
  trackRequestId(response.headers());
  expect(response.status(), `${method} ${url.pathname}${url.search}: ${await response.text()}`).toBe(status);
  return response.json();
}

/** Calendar quarter of "now" in the dashboard's actual-period timezone. */
function currentQuarter() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "numeric" }).formatToParts(new Date());
  const year = Number(parts.find(p => p.type === "year")!.value);
  const month = Number(parts.find(p => p.type === "month")!.value);
  return { year, quarter: Math.ceil(month / 3) };
}

function quarterRow(rows: { year: number; quarter?: number; revenue?: string | number }[] | undefined, period: { year: number; quarter: number }) {
  return (rows ?? []).find(row => Number(row.year) === period.year && Number(row.quarter) === period.quarter);
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Ecofood collections a flow writes to, each with the stored field names (snake_case or camelCase, as persisted)
 * through which a document points at a tenant, user, product, plan... of this run. Shared catalogs (role,
 * permission, sequence) are never touched.
 */
const RUN_REFERENCES: Record<string, string[]> = {
  tenant: ["_id", "party_to_party_relation.to_party_identifier"],
  enterprise: ["_id"],
  app_user: ["party_to_party_relation.to_party_identifier"],
  user_role: ["user_identifier", "tenant_identifier"],
  user_group_entity: ["user_identifier"],
  group: ["_id", "party_to_party_relation.to_party_identifier"],
  group_entity: ["group_identifier"],
  group_role: ["group_identifier"],
  product: ["_id", "enterprise_identifier"],
  product_process: ["product_identifier"],
  product_audit: ["product_identifier"],
  product_costing_attribute: ["productProcessId"],
  product_definition_attribute: ["productProcessId"],
  product_overview_attribute: ["productProcessId"],
  proposition: ["_id", "enterpriseId", "owningTenantId"],
  proposition_currency_settings: ["enterpriseId", "enterprise_identifier"],
  orchestrator: ["_id", "tenantId", "propositionId"],
  invoice: ["_id", "tenantId", "distributionPartnerId"],
  submission: ["tenantId"],
  actual_metrics: ["tenantId", "propositionId"],
  notification: ["tenantId", "recipientUserId", "submissionId"],
  notification_read: ["tenantId", "userId", "notificationId"],
  notification_rule: ["tenantId"],
  receipt_access: ["tenantId", "invoiceId"],
  customer_invoice_link: ["tenant_identifier", "invoice_identifier"],
  service_feedback: ["tenant_identifier", "invoice_identifier"],
  complaint: ["tenantId", "invoiceId"],
  file: ["tenant_id"],
  audit_events: ["tenantId"],
};

/**
 * E2E_ENV_MODE=existing: deletes what this run created in Mongo. Starts from the IDs in records, then follows
 * references (tenant → users, products, propositions, invoices...) until nothing new matches. Only documents
 * pointing at this run's own fresh IDs can match. Keycloak: see purgeRunRealms.
 */
async function purgeRunData(runId: string, records: Record<string, string>) {
  const ids = new Set(Object.entries(records)
    .filter(([key, value]) => key !== "runId" && OBJECT_ID.test(value)).map(([, value]) => value.toLowerCase()));
  const deleted: Record<string, number> = {};
  if (!ids.size && !REQUEST_IDS.size) return deleted;
  const client = await MongoClient.connect(env("E2E_MONGO_URI"));
  try {
    const db = client.db(env("E2E_MONGO_DATABASE"));
    for (let pass = 0, before = -1; pass < 8 && ids.size !== before; pass++) {
      before = ids.size;
      const values = [...ids].flatMap(id => [id, new ObjectId(id)]);
      for (const [name, fields] of Object.entries(RUN_REFERENCES)) {
        const docs = await db.collection(name)
          .find({ $or: fields.map(field => ({ [field]: { $in: values } })) }).limit(501).toArray();
        if (docs.length > 500) throw new Error(`Cleanup refused: over 500 ${name} documents match run ${runId}`);
        const owned = docs.filter(doc => ownedByRun(name, doc, ids, runId));
        if (!owned.length) continue;
        owned.forEach(doc => { if (OBJECT_ID.test(String(doc._id))) ids.add(String(doc._id).toLowerCase()); });
        const result = await db.collection(name).deleteMany({ _id: { $in: owned.map(doc => doc._id) } });
        deleted[name] = (deleted[name] ?? 0) + result.deletedCount;
      }
    }
    // Audit rows of this run's own requests, including those logged under the ECO tenant (e.g. onboarding).
    if (REQUEST_IDS.size) {
      const audit = await db.collection("audit_events").deleteMany({ requestId: { $in: [...REQUEST_IDS] } });
      deleted.audit_events = (deleted.audit_events ?? 0) + audit.deletedCount;
    }
  } finally {
    await client.close();
  }
  return deleted;
}

/**
 * Deletes the run's Keycloak realm(s): the Enterprise realm, which a sub-tenant partner shares, plus the partner's
 * own realm when it has one. Deleting a realm removes its users and client too. Only realms named after runId.
 */
async function purgeRunRealms(request: APIRequestContext, runId: string, records: Record<string, string>) {
  const realms = [...new Set([records.enterpriseRealm, records.partnerRealm].filter(Boolean))];
  const deleted: Record<string, number> = {};
  if (!realms.length) return deleted;
  const keycloak = env("E2E_KEYCLOAK_URL");
  const login = await request.post(new URL("/realms/master/protocol/openid-connect/token", keycloak).href, {
    form: { grant_type: "password", client_id: "admin-cli",
      username: env("E2E_KEYCLOAK_ADMIN_USERNAME"), password: env("E2E_KEYCLOAK_ADMIN_PASSWORD") },
  });
  expect(login.status(), "Keycloak admin login (realm master, admin-cli)").toBe(200);
  const { access_token: token } = await login.json();
  for (const realm of realms) {
    if (!realm.startsWith(runId) || realm === "master")
      throw new Error(`Cleanup refused: realm ${realm} does not belong to run ${runId}`);
    const response = await request.delete(new URL("/admin/realms/" + encodeURIComponent(realm), keycloak).href,
      { headers: { Authorization: `Bearer ${token}` } });
    expect([204, 404], `DELETE Keycloak realm ${realm}`).toContain(response.status());
    deleted["keycloak realm " + realm] = response.status() === 204 ? 1 : 0;
  }
  return deleted;
}

/** X-Request-Id of every backend call this run makes; the backend stores it on each audit_events row. */
const REQUEST_IDS = new Set<string>();

function trackRequestId(headers: Record<string, string>) {
  const id = headers["x-request-id"];
  if (id) REQUEST_IDS.add(id);
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Tenants: only this run's (named after runId), never ECO. Users: only those whose every tenant is this run's. */
function ownedByRun(collection: string, doc: Document, ids: Set<string>, runId: string) {
  if (collection === "tenant")
    return doc.partner_type?.partner_type_code !== "ECO" && String(doc.tenant_name ?? "").startsWith(runId);
  if (collection === "app_user")
    return (doc.party_to_party_relation ?? []).every((r: { to_party_identifier?: unknown }) =>
      r.to_party_identifier == null || ids.has(String(r.to_party_identifier)));
  return true;
}

function runLifecycle(action: string, runId: string, records: Record<string, string>) {
  const adapter = process.env.E2E_LIFECYCLE_SCRIPT;
  if (adapter) {
    execFileSync(process.execPath, [adapter, action, runId], {
      input: JSON.stringify(records), stdio: ["pipe", "inherit", "inherit"], timeout: 180_000,
    });
    return;
  }
  if (!/^e2e[a-f0-9]{8}$/.test(runId)) throw new Error("Invalid test project name");
  const file = process.env.E2E_COMPOSE_FILE;
  if (!file) throw new Error("Set E2E_COMPOSE_FILE to the isolated staging compose file");
  const compose = (...args: string[]) => execFileSync("docker", ["compose", "-f", file, "-p", runId, ...args], { encoding: "utf8" });
  type Service = { container_name?: string; volumes?: { type: string; read_only?: boolean }[]; ports?: { published?: string | number }[] };
  const config: { volumes?: Record<string, { external?: boolean; name?: string }>; services: Record<string, Service> } =
    JSON.parse(compose("config", "--format", "json"));
  for (const volume of Object.values(config.volumes ?? {})) {
    if (volume.external || !volume.name?.startsWith(runId + "_")) throw new Error("Expected project-owned volumes");
  }
  for (const service of Object.values(config.services)) {
    if (service.container_name || service.volumes?.some(v => v.type === "bind" && !v.read_only))
      throw new Error("Expected isolated container names and project-owned writable storage");
  }
  const mongo = process.env.E2E_MONGO_SERVICE || "mongo";
  const database = process.env.E2E_MONGO_DATABASE;
  if (!config.services[mongo] || !database || !/^[a-z0-9_]*test[a-z0-9_]*$/i.test(database))
    throw new Error("Configure the Mongo test database and its compose service");
  const id = (value: string | undefined, name: string) => {
    if (!value || !/^[a-f0-9]{24}$/.test(value)) throw new Error("Invalid " + name);
    return value;
  };
  if (action === "verify-environment") {
    // Bindings must resolve to the stack being started; an occupied port fails compose up.
    for (const [key, serviceKey] of [["E2E_KEYCLOAK_URL", "E2E_IDP_SERVICE"], ["E2E_API_URL", "E2E_API_SERVICE"], ["E2E_ADMIN_URL", "E2E_FRONTEND_SERVICE"]]) {
      const url = new URL(env(key));
      const service = config.services[process.env[serviceKey] ?? ""];
      if (!/^(?:127\.0\.0\.1|localhost|[\w.-]+\.localhost)$/.test(url.hostname) ||
          !service?.ports?.some(p => Number(p.published) === Number(url.port || (url.protocol === "https:" ? 443 : 80))))
        throw new Error(key + " must address the local port published by " + serviceKey);
    }
    try { compose("up", "-d", "--wait", "--wait-timeout", "120"); }
    catch (err) { compose("down", "--volumes"); throw err; }
  } else if (action === "verify-enterprise") {
    const enterpriseId = id(records.enterpriseId, "enterprise ID");
    compose("exec", "-T", mongo, "mongosh", "--quiet", database, "--eval",
      `if (!db.enterprise.findOne({_id:ObjectId("${enterpriseId}")})) quit(2)`);
  } else if (action === "verify-invoice") {
    const filter = JSON.stringify({ tenantId: id(records.partnerId, "partner ID"), "planLines.planId": id(records.planId, "plan ID") });
    const transactionId = JSON.stringify(records.transactionId);
    compose("exec", "-T", mongo, "mongosh", "--quiet", database, "--eval",
      `const docs=db.invoice.find(${filter}).toArray(); if(docs.length!==1 || String(docs[0]._id)!==${transactionId}) quit(2)`);
  } else if (action === "cleanup") {
    compose("down", "--volumes", "--remove-orphans");
  } else throw new Error("Unknown lifecycle action");
}
