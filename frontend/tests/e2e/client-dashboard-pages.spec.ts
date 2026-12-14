import { expect, test, type Page } from "@playwright/test";

const user = { id: 701, name: "E2E Client", email: "client@example.test", role: "client" };
const projects = [
  { id: 11, public_id: "REQ-0011", title: "Brand identity design", service_type: "design", status: "working", created_at: "2026-12-01T09:00:00Z" },
  { id: 12, public_id: "REQ-0012", title: "Website content update", service_type: "web", status: "information_required", created_at: "2026-12-02T09:00:00Z" },
  { id: 13, public_id: "REQ-0013", title: "Campaign artwork", service_type: "design", status: "finished", created_at: "2026-12-03T09:00:00Z" },
];

async function prepareClient(page: Page) {
  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ access_token: "e2e-client-token", token_type: "bearer", user }) });
  });
  await page.route("**/api/v1/auth/me", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) });
  });
  await page.route("**/api/v1/client/projects**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(projects) });
  });
  await page.route("**/api/v1/client/quotations**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await page.route("**/api/v1/client/invoices**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await page.route("**/api/v1/client/notifications**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await page.route("**/api/v1/events/cursor", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cursor: 0 }) });
  });
  await page.route("**/api/v1/events**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ events: [], cursor: 0 }) });
  });
  await page.route("**/api/v1/public/settings", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ business_name: "Campaign Services", tagline: "", business_email: "", business_phone: "", business_address: "", currency: "NPR", timezone: "Asia/Kathmandu" }) });
  });
  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.locator('input[name="password"]').fill("A-Strong-E2E-Password-123!");
  await page.getByRole("button", { name: "Continue" }).click();
}

test("client dashboard shows a live project status breakdown", async ({ page }) => {
  await prepareClient(page);
  await expect(page).toHaveURL(/\/client\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Project overview" })).toBeVisible();
  await expect(page.getByText("3 total")).toBeVisible();
  await expect(page.getByText("In progress").last()).toBeVisible();
  await expect(page.getByText("Awaiting your input")).toBeVisible();
  await expect(page.getByText("Completed").last()).toBeVisible();
});

test("admin project list leads with the project title in mobile cards", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const admin = { id: 702, name: "E2E Administrator", email: "admin@example.test", role: "admin" };
  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ access_token: "e2e-admin-token", token_type: "bearer", user: admin }) });
  });
  await page.route("**/api/v1/auth/me", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(admin) });
  });
  await page.route("**/api/v1/admin/projects**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([{ id: 31, public_id: "REQ-0031", title: "Mobile-first campaign identity", service_type: "graphic_design", status: "working", queue_key: "design", client_id: 701, deadline: "2026-12-20", created_at: "2026-12-01T09:00:00Z" }]),
    });
  });
  await page.route("**/api/v1/events/cursor", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cursor: 0 }) });
  });
  await page.route("**/api/v1/events**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ events: [], cursor: 0 }) });
  });
  await page.route("**/api/v1/public/settings", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ business_name: "Campaign Services", currency: "NPR", timezone: "Asia/Kathmandu" }) });
  });

  await page.goto("/login");
  await page.getByLabel("Email address").fill(admin.email);
  await page.locator('input[name="password"]').fill("A-Strong-E2E-Password-123!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.goto("/admin/projects");

  const mobileRecords = page.getByRole("list", { name: "Records" });
  await expect(mobileRecords.getByText("Mobile-first campaign identity")).toBeVisible();
  await expect(mobileRecords.getByText("REQ-0031")).toBeVisible();
  await expect(mobileRecords.getByText("Graphic design")).toBeVisible();
  await expect(page.getByRole("table")).toBeHidden();
  const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});

test("client project list uses compact cards on mobile and keeps request links", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareClient(page);
  await page.goto("/client/projects");
  await expect(page.getByRole("link", { name: /REQ-0011/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Brand identity design/ })).toBeVisible();
  await expect(page.getByRole("table")).toBeHidden();
  await page.getByPlaceholder("Reference, title or service").fill("website");
  await expect(page.getByRole("link", { name: /REQ-0012/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /REQ-0011/ })).toHaveCount(0);
});

test("client invoices use Kokonut payment and invoice-status cards with live totals", async ({ page }) => {
  await prepareClient(page);
  await page.route("**/api/v1/client/invoices**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: 101, public_id: "INV-0101", request_id: 11, client_id: 701, currency: "NPR", subtotal: 10000, discount: 0, tax: 0, total: 10000, amount_paid: 5000, balance: 5000, issue_date: "2026-12-01", due_date: "2026-12-30", status: "partial", items: [] },
        { id: 102, public_id: "INV-0102", request_id: 12, client_id: 701, currency: "NPR", subtotal: 4000, discount: 0, tax: 0, total: 4000, amount_paid: 4000, balance: 0, issue_date: "2026-12-02", due_date: "2026-12-10", status: "paid", items: [] },
      ]),
    });
  });
  await page.goto("/client/invoices");
  await expect(page.getByText("Invoice value")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invoice status" })).toBeVisible();
  await expect(page.getByText("Total billed")).toBeVisible();
  await expect(page.getByText(/14,000/).first()).toBeVisible();
});

test("client quotations use Kokonut activity rings and action buttons", async ({ page }) => {
  await prepareClient(page);
  await page.route("**/api/v1/client/quotations**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: 201, public_id: "QUO-0201", request_id: 11, client_id: 701, status: "sent", currency: "NPR", subtotal: 12000, discount: 0, tax: 0, total: 12000, valid_until: "2026-12-30", items: [{ description: "Design", quantity: 1, unit_price: 12000 }] },
        { id: 202, public_id: "QUO-0202", request_id: 12, client_id: 701, status: "accepted", currency: "NPR", subtotal: 8000, discount: 0, tax: 0, total: 8000, valid_until: "2026-12-30", items: [{ description: "Website", quantity: 1, unit_price: 8000 }] },
        { id: 203, public_id: "QUO-0203", request_id: 13, client_id: 701, status: "rejected", currency: "NPR", subtotal: 5000, discount: 0, tax: 0, total: 5000, valid_until: "2026-12-30", items: [{ description: "Poster", quantity: 1, unit_price: 5000 }] },
      ]),
    });
  });
  await page.goto("/client/quotations");
  await expect(page.getByRole("heading", { name: "Quotation status" })).toBeVisible();
  await expect(page.getByText("Awaiting decision value")).toBeVisible();
  await expect(page.getByRole("button", { name: /Accept/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Reject/ })).toBeVisible();
});

test("notification preferences use Kokonut's async Particle Button for real saves", async ({ page }) => {
  await prepareClient(page);
  let preferences = {
    in_app_enabled: true,
    push_enabled: false,
    email_enabled: false,
    email_configured: false,
    categories: { requests: true, messages: true, files: true, billing: true, campaigns: true, announcements: true, operations: true, marketing: false },
  };
  await page.route("**/api/v1/push/preferences", async (route) => {
    if (route.request().method() === "PUT") {
      const payload = JSON.parse(route.request().postData() || "{}");
      preferences = { ...preferences, ...payload };
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(preferences) });
  });
  await page.route("**/api/v1/push/config", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, public_key: "" }) });
  });
  await page.route("**/api/v1/push/status", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ subscribed: false }) });
  });
  await page.goto("/client/notifications");
  const messagesToggle = page.locator("label").filter({ hasText: "New messages in project conversations" }).getByRole("checkbox");
  await expect(messagesToggle).toBeChecked();
  await messagesToggle.uncheck();
  const saveButton = page.getByRole("button", { name: "Save preferences" });
  await saveButton.click();
  await expect(saveButton).toHaveAttribute("data-status", "success");
  await expect(page.getByText("Notification preferences saved.")).toBeVisible();
});

test("support form uses the Kokonut Gradient Button without changing submit behavior", async ({ page }) => {
  await prepareClient(page);
  await page.goto("/client/support");
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send message" })).toBeEnabled();
});
