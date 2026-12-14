import { expect, test, type Page } from "@playwright/test";

type Role = "client" | "admin";

async function mockAuthentication(page: Page, role: Role) {
  const user = {
    id: role === "client" ? 701 : 702,
    name: role === "client" ? "E2E Client" : "E2E Administrator",
    email: `${role}@example.test`,
    role,
  };

  await page.route("**/api/v1/auth/login", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ access_token: `e2e-${role}-token`, token_type: "bearer", user }),
    });
  });
  await page.route("**/api/v1/auth/me", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) });
  });
  await page.route("**/api/v1/client/projects**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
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
  await page.route("**/api/v1/events/cursor**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cursor: 0 }) });
  });
  await page.route("**/api/v1/events**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ events: [], cursor: 0 }) });
  });
  // Dashboard data is not the subject of these tests. A deterministic API
  // error verifies that the authenticated shell remains usable on failure.
  await page.route("**/api/v1/admin/overview**", async (route) => {
    await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Test service unavailable" }) });
  });
}

async function signIn(page: Page, role: Role) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(`${role}@example.test`);
  await page.locator('input[name="password"]').fill("A-Strong-E2E-Password-123!");
  await page.getByRole("button", { name: /sign in/i }).click();
}

test("client can sign in, reach the client dashboard, and use its primary actions", async ({ page }) => {
  await mockAuthentication(page, "client");
  await signIn(page, "client");

  await expect(page).toHaveURL(/\/client\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New request" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Messages" }).first()).toBeVisible();
  await expect(page.getByText(/test service unavailable/i)).toHaveCount(0);
});

test("mobile workspace header keeps navigation and page search easy to reach", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await mockAuthentication(page, "client");
  await signIn(page, "client");

  const openNavigation = page.getByRole("button", { name: "Open navigation" });
  await expect(openNavigation).toBeVisible();
  await openNavigation.click();
  await expect(page.getByRole("navigation", { name: "Client portal navigation" })).toBeVisible();
  await page.getByRole("button", { name: "Close navigation" }).click();
  await expect(page.getByRole("navigation", { name: "Client portal navigation" })).toBeHidden();

  await page.getByRole("button", { name: "Search workspace" }).click();
  await expect(page.getByRole("combobox", { name: "Search workspace pages" })).toBeVisible();
  const widths = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
});

test("client role cannot enter the admin workspace", async ({ page }) => {
  await mockAuthentication(page, "client");
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, "client");
  await page.goto("/admin/dashboard");

  await expect(page).toHaveURL(/\/client\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});

test("administrator can sign in and reach the operations workspace", async ({ page }) => {
  await mockAuthentication(page, "admin");
  await signIn(page, "admin");

  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
});

test("workspace command palette searches and opens an allowed admin page", async ({ page }) => {
  await mockAuthentication(page, "admin");
  await signIn(page, "admin");

  if ((page.viewportSize()?.width ?? 1280) < 640) await page.getByRole("button", { name: "Search workspace" }).click();
  else await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search workspace pages" });
  await expect(search).toBeVisible();
  await search.fill("invoices");
  await expect(page.getByRole("option", { name: /invoices/i })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/invoices$/);
});

test("client command palette does not expose admin-only pages", async ({ page }) => {
  await mockAuthentication(page, "client");
  await signIn(page, "client");

  if ((page.viewportSize()?.width ?? 1280) < 640) await page.getByRole("button", { name: "Search workspace" }).click();
  else await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search workspace pages" });
  await expect(search).toBeVisible();
  await search.fill("audit logs");
  await expect(page.getByText(/no results for/i)).toBeVisible();
});

test("SMS gateway save reports its real async result through the promise toast", async ({ page }) => {
  await mockAuthentication(page, "admin");
  const gateway = { protocol: "https", ip: "192.0.2.10", port: "8443", token_configured: false, enabled: true, base_url: "https://192.0.2.10:8443" };
  let saveAttempts = 0;
  await page.route("**/api/v1/admin/sms-gateway", async (route) => {
    if (route.request().method() === "PATCH") {
      saveAttempts += 1;
      if (saveAttempts === 1) {
        await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ detail: "Temporary gateway failure" }) });
        return;
      }
      const submitted = route.request().postDataJSON() as { protocol: string; ip: string; port: string; token: string };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ...gateway, protocol: submitted.protocol, ip: submitted.ip, port: submitted.port, base_url: `${submitted.protocol}://${submitted.ip}:${submitted.port}`, token_configured: Boolean(submitted.token) }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(gateway) });
  });
  await page.route("**/api/v1/admin/aakashsms/credits", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, status: "disabled", message: "Not configured" }) });
  });
  await page.route("**/api/v1/admin/email/status", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ configured: false, transport: "SMTP", secure_transport: false, sender_configured: false, public_url_configured: false }) });
  });
  await page.route("**/api/v1/public/settings", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ business_name: "Campaign Services", tagline: "", business_email: "", business_phone: "", business_address: "", currency: "NPR", timezone: "Asia/Kathmandu" }) });
  });

  await signIn(page, "admin");
  await page.goto("/admin/settings/integrations");
  await expect(page.getByRole("heading", { name: "Integrations" })).toBeVisible();
  await page.getByLabel("Gateway IP or host").fill("192.0.2.20");
  await page.getByLabel("Token", { exact: true }).fill("test-token");
  await page.getByRole("button", { name: "Save gateway settings" }).click();
  await expect(page.getByText("Temporary gateway failure")).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("SMS gateway settings saved.")).toBeVisible();
  expect(saveAttempts).toBe(2);
});

test("administrator role is redirected away from the client portal", async ({ page }) => {
  await mockAuthentication(page, "admin");
  await signIn(page, "admin");
  await page.goto("/client/dashboard");

  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
});
