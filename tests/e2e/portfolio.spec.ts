import { expect, test } from "@playwright/test";

test("serves a server-rendered README at its deep link", async ({ page }) => {
  await page.goto("chrono/");

  await expect(page.locator(".tab-title")).toHaveText("chrono");
  await expect(page.locator(".readme-content")).toBeVisible();
});

test("finds and opens a project from the desktop shell", async ({ page }) => {
  await page.goto("");
  await page.locator('.tab-actions [data-action="find"]').click();

  const finder = page.getByRole("dialog", { name: "Find files" });
  const input = finder.getByRole("combobox", { name: "Find files" });
  await expect(finder).toBeVisible();
  await input.fill("chrono");
  await expect(finder.getByRole("option").first()).toContainText("chrono");
  await input.press("Enter");

  await expect(page).toHaveURL(/\/chrono\/$/);
  await expect(page.locator(".readme-content")).toBeVisible();
});

test.describe("touch layout", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });

  test("opens the finder and navigates to a project", async ({ page }) => {
    await page.goto("");
    await expect(page.locator(".touch-hints")).toBeVisible();
    await page.locator('.tab-actions [data-action="find"]').click();

    const finder = page.getByRole("dialog", { name: "Find files" });
    const input = finder.getByRole("combobox", { name: "Find files" });
    await expect(input).toBeFocused();
    await expect(finder.locator(".finder-preview")).toBeHidden();
    await input.fill("chrono");
    await input.press("Enter");

    await expect(page).toHaveURL(/\/chrono\/$/);
    await expect(page.locator(".readme-content")).toBeVisible();
  });
});
