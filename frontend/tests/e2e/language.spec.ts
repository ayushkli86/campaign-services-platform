import { expect, test } from "@playwright/test";

test("Nepali language switch translates the public navigation and persists after reload", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator('[role="switch"]:visible').first().click();
  const navigation = page.locator("nav:visible").first();

  await expect(page.locator("html")).toHaveAttribute("lang", "ne");
  await expect(navigation.getByText("गृहपृष्ठ", { exact: true })).toBeVisible();
  await expect(navigation.getByText("सेवाहरू", { exact: true })).toBeVisible();
  await expect(navigation.getByText("गृहपृष्ठ", { exact: true })).toHaveCSS("font-weight", "700");
  await expect(page.getByText("यो जानकारी लोड गर्न सकिएन।", { exact: true })).toHaveCount(0);

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "ne");
  if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
  const reloadedNavigation = page.locator("nav:visible").first();
  await expect(reloadedNavigation.getByText("गृहपृष्ठ", { exact: true })).toBeVisible();

  await page.locator('[role="switch"]:visible').first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(reloadedNavigation.getByText("Home", { exact: true })).toBeVisible();
});

test("Nepali typography keeps Devanagari conjuncts joined even on tracked UI elements", async ({ page }) => {
  await page.goto("/");
  const typography = await page.evaluate(() => {
    document.documentElement.lang = "ne";
    const sample = document.createElement("span");
    sample.className = "tracking-[0.18em]";
    sample.textContent = "क्षेत्रीय व्यवस्थापन";
    document.body.append(sample);
    const style = getComputedStyle(sample);
    return { letterSpacing: style.letterSpacing, wordBreak: style.wordBreak, fontFamily: style.fontFamily };
  });
  expect(["normal", "0px"]).toContain(typography.letterSpacing);
  expect(typography.wordBreak).toBe("normal");
  expect(typography.fontFamily).toContain("Noto Sans Devanagari");
});

test("language translation does not alter user-entered form values", async ({ page, isMobile }) => {
  await page.goto("/contact");
  const name = page.locator('input[name="name"]');
  await name.fill("Campaign Services");
  if (isMobile) await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator('[role="switch"]:visible').first().click();
  await expect(name).toHaveValue("Campaign Services");
  await expect(page.locator("html")).toHaveAttribute("lang", "ne");
});