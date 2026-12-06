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
  await page.getByRole("button", { name: "Continue" }).click();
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

test("administrator role is redirected away from the client portal", async ({ page }) => {
  await mockAuthentication(page, "admin");
  await signIn(page, "admin");
  await page.goto("/client/dashboard");

  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Work" })).toBeVisible();
});
