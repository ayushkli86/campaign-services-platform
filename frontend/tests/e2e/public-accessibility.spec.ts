import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public homepage renders a main landmark and a page heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
});

test("public homepage has no automatically detectable WCAG A/AA violations", async ({ page }) => {
  await page.goto("/");
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
});

test("unknown public routes render a useful 404 instead of a blank page", async ({ page }) => {
  await page.goto("/this-route-should-not-exist");
  await expect(page.getByRole("heading", { name: /this page wandered off/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /home/i }).first()).toBeVisible();
});

test("mobile navigation opens, supports Escape, and restores focus", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Mobile navigation behavior is covered in the mobile project.");
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.click();
  const navigation = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(navigation).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Home", exact: true })).toBeFocused();
  await expect(navigation.getByRole("link", { name: "Get started", exact: true })).toBeVisible();
  await expect(navigation.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
  await expect(navigation).toBeHidden();
});

test("mobile public pages do not create horizontal document overflow", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Viewport overflow check is covered in the mobile project.");
  await page.goto("/");
  await expect.poll(async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

const publicRoutes = [
  ["/services", /services/i],
  ["/portfolio", /work that moves/i],
  ["/about", /good campaigns/i],
  ["/contact", /let.s talk about/i],
  ["/pricing", /pricing/i],
  ["/announcements", /news and updates/i],
  ["/privacy-policy", /privacy/i],
  ["/terms-and-conditions", /terms/i],
] as const;

for (const [route, heading] of publicRoutes) {
  test(`public route ${route} renders a named page heading`, async ({ page }) => {
    await page.goto(route);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("main").getByRole("heading", { name: heading }).first()).toBeVisible();
  });

  test(`public route ${route} has no automatically detectable WCAG A/AA violations`, async ({ page }) => {
    await page.goto(route);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}

test("login form controls have accessible names and keyboard focus", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel(/email/i);
  const password = page.locator('input[name="password"]');
  await expect(email).toBeVisible();
  await expect(password).toBeVisible();
  await email.focus();
  await expect(email).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
});

test("login presents one sign-in action and one signup route", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /sign in/i })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Sign up", exact: true })).toHaveAttribute("href", "/signup");
  await expect(page.getByRole("link", { name: /^login$/i })).toHaveCount(0);
});

test("signup route provides a single return-to-login link", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /create account/i })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", "/login");
});

test("signup validation blocks invalid credentials without sending a registration request", async ({ page }) => {
  let registrationRequested = false;
  await page.route("**/auth/register", async (route) => {
    registrationRequested = true;
    await route.abort();
  });
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Test User");
  await page.getByLabel("Email address").fill("test@example.com");
  await page.locator('input[name="password"]').fill("short7");
  await page.getByRole("button", { name: /create account/i }).click();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  expect(registrationRequested).toBe(false);
});

test("contact form announces validation errors before submission", async ({ page }) => {
  await page.goto("/contact");
  await page.getByRole("button", { name: /send message/i }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await expect(page.getByText("Add a subject")).toBeVisible();
  await expect(page.getByText("Add a short message")).toBeVisible();
});

for (const route of ["/client/dashboard", "/admin/dashboard"]) {
  test(`unauthenticated access to ${route} redirects to sign in`, async ({ page }) => {
    await page.goto(route);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
  });
}

test("unknown client workspace route redirects unauthenticated visitors before rendering workspace content", async ({ page }) => {
  await page.goto("/client/not-a-real-section");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: /sign in/i })).toBeVisible();
});

test("login and signup layouts fit a narrow mobile viewport", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Narrow viewport check runs in the mobile project.");
  for (const route of ["/login", "/signup"]) {
    await page.goto(route);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole("main")).toBeVisible();
  }
});

test("public navigation links are keyboard reachable", async ({ page, isMobile }) => {
  test.skip(isMobile, "Mobile navigation keyboard behavior is covered by the drawer test.");
  await page.goto("/");
  const firstNavigationLink = page.getByRole("navigation").getByRole("link").first();
  await firstNavigationLink.focus();
  await expect(firstNavigationLink).toBeFocused();
});