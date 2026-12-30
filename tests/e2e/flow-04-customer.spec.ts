import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { MongoClient, ObjectId, type Document } from "mongodb";
import { expect, test as base, type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";

/**
 * Flow 04 · Customer journey: a distribution partner sells to a new email, which creates the Customer; the Customer
 * activates the account, logs in, files a complaint; the partner resolves it and the Customer sees the answer.
 * Steps 01-06 prepare the Enterprise, partner and sellable Plan (as in Flow 03, with Create Customer switched on).
 * Self-contained: every helper this flow needs lives in this file.
 */

interface Journey {
  browser: Browser;
  page: Page;
  request: APIRequestContext;
  enterprisePage: Page;
  partnerPage: Page;
  customerPage: Page;
  records: Record<string, string>;
  runId: string;
  verify(action: string): void;
}

type Tenant = Awaited<ReturnType<typeof onboard>>;

type Session = Tenant & { password: string; accessToken: string };

type Customer = { email: string; realm: string; tenantId: string; portalUrl: string; accessToken?: string };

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
    const customerContext = await browser.newContext();
    await serveCustomerPortal(customerContext);
    const customerPage = await customerContext.newPage();
    // A frontend compiled against another backend must never submit data there.
    for (const context of [page.context(), enterpriseContext, partnerContext, customerContext]) {
      await context.route("**/api/v1/**", route =>
        new URL(route.request().url()).origin === new URL(env("E2E_API_URL")).origin
          ? route.continue() : route.abort("blockedbyclient"));
      context.on("response", response => {
        if (new URL(response.url()).origin === new URL(env("E2E_API_URL")).origin) trackRequestId(response.headers());
      });
    }
    if (!existingBackend) runLifecycle("verify-environment", runId, {});
    try {
      await use({ browser, page, request, enterprisePage, partnerPage, customerPage, records, runId,
        verify: (action) => { if (!existingBackend) runLifecycle(action, runId, records); } });
    } finally {
      try {
        if (info.status !== info.expectedStatus) {
          for (const [name, activePage] of [["eco", page], ["enterprise", enterprisePage], ["partner", partnerPage], ["customer", customerPage]] as const) {
            if (!activePage.isClosed() && activePage.url() !== "about:blank") await info.attach(name + "-failure", {
              body: await activePage.screenshot({ fullPage: true, mask: [activePage.locator('input[type="password"]')] }),
              contentType: "image/png",
            });
          }
        }
        await info.attach("run-resources", { body: JSON.stringify(records, null, 2), contentType: "application/json" });
        await Promise.all([enterpriseContext.close(), partnerContext.close(), customerContext.close()]);
      } finally {
        if (!existingBackend) runLifecycle("cleanup", runId, records);
        else if (purge) {
          // Mongo and Keycloak are cleaned independently, so one failing still lets the other run.
          const [mongo, keycloak, customer] = await Promise.allSettled([purgeRunData(runId, records),
            purgeRunRealms(request, runId, records), purgeRunCustomer(request, runId, records)]);
          await info.attach("cleanup", { contentType: "application/json", body: JSON.stringify({
            mongo: mongo.status === "fulfilled" ? mongo.value : String(mongo.reason),
            keycloak: keycloak.status === "fulfilled" ? keycloak.value : String(keycloak.reason),
            customer: customer.status === "fulfilled" ? customer.value : String(customer.reason) }, null, 2) });
          for (const result of [mongo, keycloak, customer]) if (result.status === "rejected") throw result.reason;
        }
      }
    }
  },
});

test.describe.configure({ retries: 0 });
test.skip(process.env.E2E_BUSINESS !== "1", "Business test environment required (E2E_BUSINESS=1)");

test("Flow 04 · Customer registration, purchase and complaint", async ({ journey }) => {
  const enterprise = await onboardEnterprise(journey);
  const partner = await onboardPartner(journey, enterprise);
  await createCatalog(journey, enterprise, partner);
  const customer = await sellToNewCustomer(journey, partner);
  await activateAndLoginCustomer(journey, customer);
  await fileComplaint(journey, customer);
  await handleComplaint(journey, partner);
  await verifyCustomerSeesResolution(journey, customer);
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
    // Without "Create Customer" a sale is never linked to the buyer's account.
    await partnerPage.getByRole("button", { name: "Invoice Holder" }).click();
    const createCustomer = partnerPage.locator("label.sale-field--inline", { hasText: "Create Customer" }).getByRole("switch");
    await createCustomer.check({ force: true }); // The native checkbox is visually hidden behind the slide toggle.
    await expect(createCustomer).toBeChecked();
    const orchestrator = await clickAndWait(partnerPage, "Save", "POST",
      new RegExp(`/propositions/${records.propositionId}/sale-orchestrators$`), 201);
    records.saleOrchestratorId = orchestrator.id;
    const saved = await api(request, partner.accessToken,
      `propositions/${records.propositionId}/sale-orchestrators/${orchestrator.id}`);
    expect(saved.plans.map((p: { planId: string }) => p.planId)).toEqual([records.planId]);
  });
}

/**
 * The partner's system submits a sale for an email EcoFood does not know yet (there is no screen for this call).
 * With "Create Customer" on, the backend creates the Customer, links the invoice and emails an invitation.
 */
async function sellToNewCustomer(journey: Journey, partner: Session): Promise<Customer> {
  return test.step("07 · Partner submits a sale, which creates the Customer", async () => {
    const { records, request, runId } = journey;
    // The email starts with the run ID: that is how cleanup recognises this account in the shared customer tenant.
    const email = `${runId}c${randomUUID().slice(0, 8)}@${env("E2E_MAIL_DOMAIN")}`.toLowerCase();
    const publicApi = async (path: string) => {
      const response = await request.get(new URL("/api/v1/auth/customers/" + path, env("E2E_API_URL")).href);
      trackRequestId(response.headers());
      expect(response.status(), "GET " + path).toBe(200);
      return response.json();
    };
    const { tenantId } = await publicApi("default-tenant");
    const { realm } = await publicApi("config?tenantId=" + tenantId);
    // Recorded before the account exists, so that cleanup finds it even if the next call half-succeeds.
    Object.assign(records, { customerRealmName: realm, customerEmail: email });
    const body = await api(request, partner.accessToken, "sales/transactions", "POST", 200, { transaction: { invoices: [{
      invoiceHolder: { email, firstName: "E2E", lastName: "Customer" },
      items: [{ planId: records.planId, quantity: 1 }],
    }] } });
    expect(body.transaction.invoices[0], JSON.stringify(body.transaction.invoices[0].error)).toMatchObject({ result: "ACCEPTED" });
    return { email, realm, tenantId, portalUrl: CUSTOMER_PORTAL + "/customer" };
  });
}

/**
 * Keycloak only lets Customers sign in from the public portal address. When the tests run against a local frontend,
 * that address is answered by the local frontend, so the code under test is still the local one.
 */
const CUSTOMER_PORTAL = new URL(process.env.E2E_CUSTOMER_PORTAL_URL || "https://customerportal.ecofood.dpdns.org").origin;

async function serveCustomerPortal(context: BrowserContext) {
  const frontend = new URL(env("E2E_ADMIN_URL"));
  if (!/^(localhost|127\.0\.0\.1)$/.test(frontend.hostname)) return;
  // The browser blocks a public address from calling the local backend unless this is granted.
  await context.grantPermissions(["local-network-access"], { origin: CUSTOMER_PORTAL });
  await context.route(url => url.origin === CUSTOMER_PORTAL, async route => {
    const { pathname, search } = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: frontend.origin + pathname + search }) });
  });
  // Playwright does not intercept redirected requests, so Keycloak's redirect back to the portal would open the
  // deployed site. Turn that one redirect into a page navigation, which is intercepted.
  const keycloak = new URL(env("E2E_KEYCLOAK_URL")).origin;
  await context.route(url => url.origin === keycloak && url.pathname.includes("/login-actions/"), async route => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    const target = response.headers().location;
    if (!target || new URL(target, keycloak).origin !== CUSTOMER_PORTAL) return route.fulfill({ response });
    await route.fulfill({ status: 200, contentType: "text/html",
      body: `<script>location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")})</script>` });
  });
}

/** The Customer opens the verification email, sets a password and signs in to the Customer Portal. */
async function activateAndLoginCustomer(journey: Journey, customer: Customer) {
  await test.step("08 · Customer verifies the email, sets a password and logs in", async () => {
    const page = journey.customerPage;
    const password = await setCustomerPassword(journey, customer);

    await page.goto(customer.portalUrl);
    await click(page, "Log in");
    await expect(page.locator("#username")).toBeVisible();
    expect(new URL(page.url()).origin).toBe(new URL(env("E2E_KEYCLOAK_URL")).origin);
    await page.locator("#username").fill(customer.email);
    const passwordField = page.locator("#password");
    if (!(await passwordField.isVisible())) {
      await page.locator("#username").press("Enter");
      await expect(passwordField).toBeVisible();
    }
    await passwordField.fill(password);
    const exchange = page.waitForResponse(r => r.url() === new URL("/api/v1/auth/exchange", env("E2E_API_URL")).href
      && r.request().method() === "POST", { timeout: 60_000 });
    await passwordField.press("Enter");
    // A new account has no name yet, so Keycloak may ask for it before it lets the Customer in.
    const asksForName = page.locator("#firstName");
    await Promise.race([exchange, asksForName.waitFor({ timeout: 60_000 }).catch(() => {})]);
    if (await asksForName.isVisible()) await completeProfile(page);
    const response = await exchange;
    expect(response.status(), "POST /api/v1/auth/exchange").toBe(200);
    const session = await response.json();
    const claims = JSON.parse(Buffer.from(session.accessToken.split(".")[1], "base64url").toString());
    expect(claims.tenantId).toBe(customer.tenantId);
    expect(claims.roles ?? []).not.toContain("TENANT_ADMIN");
    customer.accessToken = session.accessToken;
    journey.records.customerUserId = claims.sub;
    await expect(page.getByRole("heading", { name: "Purchase History" }).first()).toBeVisible();
  });
}

async function setCustomerPassword(journey: Journey, customer: Customer) {
  const { request } = journey;
  const context = await journey.browser.newContext();
  try {
    await serveCustomerPortal(context);
    const page = await context.newPage();
    const password = randomUUID() + "aB9!";
    const newPassword = page.locator("#password-new");
    const proceed = page.getByRole("link", { name: /proceed/i })
      .or(page.locator("form").getByRole("button", { name: /proceed|continue/i })).first();
    const open = async (url: string) => {
      await page.goto(url);
      if (await proceed.isVisible()) {
        await proceed.click();
        await page.waitForLoadState("networkidle");
      }
      if (await page.locator("#firstName").isVisible()) await completeProfile(page);
    };
    const verification = await actionLink(request, customer.email, customer.realm);
    await open(verification.url);
    if (!(await newPassword.isVisible())) {
      // Verifying the email does not set a first password: ask for one through "Forgot Password".
      await page.goto(customer.portalUrl);
      await click(page, "Log in");
      await page.locator('a[href*="reset-credentials"]').click();
      await page.locator("#username").fill(customer.email);
      await submitKeycloakForm(page);
      await open((await actionLink(request, customer.email, customer.realm, verification.id)).url);
    }
    await newPassword.fill(password);
    await page.locator("#password-confirm").fill(password);
    await submitKeycloakForm(page);
    await expect(newPassword).toBeHidden();
    if (await page.locator("#firstName").isVisible()) await completeProfile(page);
    return password;
  } finally {
    await context.close();
  }
}

const submitKeycloakForm = (page: Page) => page.locator("form input[type=submit], form button[type=submit]").first().click();

async function completeProfile(page: Page) {
  await page.locator("#firstName").fill("E2E");
  await page.locator("#lastName").fill("Customer");
  await submitKeycloakForm(page);
  await expect(page.locator("#firstName")).toBeHidden();
}

/** Customer opens the invoice from Purchase History and files a service complaint about it. */
async function fileComplaint(journey: Journey, customer: Customer) {
  await test.step("09 · Customer views the invoice", async () => {
    const page = journey.customerPage;
    const invoices = async () => (await api(journey.request, customer.accessToken!, "customers/me/invoices?page=0&size=20")).content;
    await expect.poll(async () => (await invoices()).length, { message: "invoice linked to the Customer", timeout: 60_000 }).toBe(1);
    journey.records.invoiceId = (await invoices())[0].id;
    await page.goto(customer.portalUrl);
    await click(page, journey.records.invoiceId);
    await expect(page.getByRole("heading", { name: "Invoice " + journey.records.invoiceId })).toBeVisible();
    await expect(page.locator("main").getByText(journey.runId).first()).toBeVisible(); // The product on the invoice.
  });

  await test.step("10 · Customer files a complaint about the invoice", async () => {
    const page = journey.customerPage;
    await click(page, "File a complaint");
    await page.getByLabel(/^Subject/).fill(journey.runId + " complaint");
    await page.getByLabel(/^Description/).fill("The order arrived damaged.");
    const complaint = await clickAndWait(page, "Submit complaint", "POST", /\/customers\/me\/complaints$/, 201);
    expect(complaint).toMatchObject({ complaintType: "TENANT", invoiceId: journey.records.invoiceId });
    journey.records.complaintId = complaint.id;
  });
}

/** Partner Admin sees the notification on the Home page, then accepts, answers and resolves the complaint. */
async function handleComplaint(journey: Journey, partner: Session) {
  const { records, request, partnerPage: page } = journey;

  await test.step("11 · Partner Admin sees the notification on the Home page", async () => {
    await expect.poll(async () => (await api(request, partner.accessToken, "notifications?page=0&size=20")).content
      .some((n: { type: string }) => n.type === "COMPLAINT_CREATED"), { timeout: 90_000, intervals: [2000, 5000] }).toBe(true);
    await page.goto(new URL("/", partner.url).href);
    await expect(page.locator(".eco-home__notifications .eco-notification-item")
      .filter({ hasText: "COMPLAINT_CREATED" }).first()).toBeVisible();
  });

  await test.step("12 · Partner Admin accepts, answers and resolves the complaint", async () => {
    await page.goto(new URL("/complaints?complaintId=" + records.complaintId, partner.url).href);
    await expect(page.getByRole("heading", { name: records.runId + " complaint" })).toBeVisible();
    const note = page.getByLabel(/^Response \/ outcome/);
    const act = async (button: string, action: string, text: string) => {
      await note.fill(text);
      await clickAndWait(page, button, "POST", new RegExp(`/complaints/${records.complaintId}/${action}$`));
    };
    await act("Accept", "accept", "We are looking into it.");
    // The form is rebuilt for the new revision: wait for it to come back empty before typing again.
    await expect(page.getByRole("button", { name: "Accept", exact: true })).toBeHidden();
    await expect(note).toHaveValue("");
    await act("Send response", "respond", "We will send a replacement.");
    await expect(note).toHaveValue("");
    await act("Resolve complaint", "transition", "Replacement delivered.");
    await expect(page.getByText("This complaint is resolved.")).toBeVisible();
  });
}

/** The Customer sees the new status, the answers and the unread update badge. */
async function verifyCustomerSeesResolution(journey: Journey, customer: Customer) {
  await test.step("13 · Customer sees the resolution and the update notification", async () => {
    const page = journey.customerPage;
    await page.goto(new URL("/customer/complaints?complaintId=" + journey.records.complaintId, customer.portalUrl).href);
    await expect(page.locator(".complaint-detail__header .eco-status")).toHaveText("Resolved");
    const history = page.getByRole("region", { name: "Activity history" });
    await expect(history).toContainText("We will send a replacement.");
    await expect(history).toContainText("Replacement delivered.");

    await page.getByRole("button", { name: /^Complaint updates, \d+ unread/ }).click();
    await expect(page.getByRole("link").filter({ hasText: journey.runId + " complaint" }).first()).toBeVisible();
  });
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
  app_user: ["_id", "party_to_party_relation.to_party_identifier"],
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
  complaint: ["tenantId", "invoiceId", "customerId"],
  file: ["tenant_id"],
  api_publication: ["tenantId"],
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
  const client = await MongoClient.connect(env("E2E_MONGO_URI"));
  try {
    const db = client.db(env("E2E_MONGO_DATABASE"));
    // The Customer lives under the shared customer tenant: found by its email, which starts with the run ID.
    const customers = await db.collection("app_user").find({ email: new RegExp("^" + runId, "i") }).project({ _id: 1 }).limit(11).toArray();
    if (customers.length > 10) throw new Error(`Cleanup refused: over 10 customer accounts match run ${runId}`);
    customers.forEach(doc => ids.add(String(doc._id).toLowerCase()));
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

/** Deletes the run's user from the shared customer realm; the realm itself stays. */
async function purgeRunCustomer(request: APIRequestContext, runId: string, records: Record<string, string>) {
  const realm = records.customerRealmName;
  if (!realm) return {};
  const keycloak = env("E2E_KEYCLOAK_URL");
  const login = await request.post(new URL("/realms/master/protocol/openid-connect/token", keycloak).href, {
    form: { grant_type: "password", client_id: "admin-cli",
      username: env("E2E_KEYCLOAK_ADMIN_USERNAME"), password: env("E2E_KEYCLOAK_ADMIN_PASSWORD") },
  });
  expect(login.status(), "Keycloak admin login (realm master, admin-cli)").toBe(200);
  const headers = { Authorization: `Bearer ${(await login.json()).access_token}` };
  const users = new URL(`/admin/realms/${encodeURIComponent(realm)}/users`, keycloak).href;
  const found: { id: string; username?: string }[] = await (await request.get(users, { headers, params: { search: runId, max: 11 } })).json();
  const owned = found.filter(user => String(user.username ?? "").toLowerCase().startsWith(runId));
  if (owned.length > 10) throw new Error(`Cleanup refused: over 10 users match run ${runId} in ${realm}`);
  for (const user of owned) {
    const response = await request.delete(`${users}/${encodeURIComponent(user.id)}`, { headers });
    expect([204, 404], `DELETE Keycloak customer ${user.username}`).toContain(response.status());
  }
  return { ["keycloak customer " + realm]: owned.length };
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
  if (collection === "app_user" && String(doc.email ?? "").toLowerCase().startsWith(runId)) return true;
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
