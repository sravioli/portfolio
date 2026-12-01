import { expect, test } from "@playwright/test";

test("presents work before editor controls and exposes conventional navigation", async ({ page }) => {
  await page.goto("");

  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  const rows = await page.evaluate(() => {
    const navigation = document.querySelector(".site-nav");
    const breadcrumb = document.querySelector(".breadcrumb");
    return {
      sameParent: navigation?.parentElement === breadcrumb?.parentElement,
      navigationTop: navigation?.getBoundingClientRect().top,
      breadcrumbTop: breadcrumb?.getBoundingClientRect().top,
    };
  });
  expect(rows.sameParent).toBe(true);
  expect(rows.navigationTop).toBe(rows.breadcrumbTop);
  await expect(page.getByRole("heading", { level: 1, name: "Simone Fidanza" })).toBeVisible();
  await expect(page.getByRole("link", { name: "View featured work" })).toBeVisible();
  await expect(page.locator("#about")).toBeVisible();
  await expect(page.locator("#about")).toContainText("Wolters Kluwer Italia");
  await expect(page.locator("#about")).not.toContainText("Bari");
  await expect(page.locator("#about")).toContainText("What I use");
  await expect(page.locator("#about")).toContainText("Where to start");
  await expect(page.locator("#about")).toContainText("chrono");
  await expect(page.getByRole("link", { name: "About", exact: true })).toHaveAttribute(
    "href",
    "/#about",
  );
  await expect(page.getByRole("link", { name: "Contact", exact: true })).toHaveAttribute(
    "href",
    "/contact/",
  );
  await expect(page.locator(".site-nav .site-mark")).toHaveCount(0);
  await expect(page.locator("#portfolio-explorer").getByRole("link", { name: "home.md" })).toHaveAttribute(
    "href",
    "/",
  );
  await expect(page.locator("#featured-work .project-card")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "strata" })).toBeVisible();
  await expect(page.locator(".welcome-intro")).toContainText(
    "Software engineer focused on C# and developer tooling.",
  );
  await expect(
    page.locator("#featured-work .project-card").first().getByRole("link", {
      name: "Read case study",
    }),
  ).toHaveAttribute("href", "/featured.md/#readme-strata");
  await expect(page.locator("#contact")).toHaveCount(0);
  await page.getByRole("link", { name: "View featured work" }).click();
  await expect(page).toHaveURL(/\/featured\.md\/$/);
  await expect(page.locator(".preview-scroll")).toBeFocused();
  await expect(page.locator("#page-announcement")).toContainText("Opened featured.md");
});

test("redirects the old README page to the merged landing page", async ({ page }) => {
  await page.goto("/readme/");

  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("#about")).toBeVisible();
  await expect(page.locator("#portfolio-explorer")).not.toContainText("README.md");
});

test("keeps the File Explorer label stable while a document opens and closes", async ({ page }) => {
  await page.goto("");
  const label = page.locator(".explorer-label");
  const measure = () =>
    label.evaluate((element) => {
      const style = getComputedStyle(element);
      const bounds = element.getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        fontSize: style.fontSize,
      };
    });

  const closed = await measure();
  await page.locator('.entry[data-index="0"]').click();
  await expect(page.locator(".active-tab")).toBeVisible();
  const open = await measure();
  expect(open).toEqual(closed);

  await page.locator('.tab-close[data-action="close-document"]').click();
  await expect(page.locator(".active-tab")).toBeHidden();
  expect(await measure()).toEqual(closed);
});

test("home.md returns to the landing page from an open document", async ({ page }) => {
  await page.goto("/featured.md/");

  await page.locator("#portfolio-explorer").getByRole("link", { name: "home.md" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Simone Fidanza" })).toBeVisible();
  await expect(page.locator(".active-tab")).toBeHidden();
});

test("contact page prepares a complete email in the visitor's email app", async ({ page }) => {
  await page.goto("/contact/");

  await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Subject").fill("Portfolio question");
  await page.getByLabel("Message").fill("Hello Simone.");
  await page.getByRole("button", { name: "Open email draft" }).click();
  const status = page.getByRole("status");
  await expect(status).toContainText("If no draft opens");
  await expect(status).toHaveAttribute("data-mailto", /mailto:s\.fidanza@pm\.me/);
  const mailto = await status.getAttribute("data-mailto");
  const url = new URL(mailto!);
  expect(url.searchParams.get("subject")).toBe("Portfolio question");
  expect(url.searchParams.get("body")).toBe(
    "Hello Simone.\n\nName: Ada Lovelace\nEmail: ada@example.com",
  );
  await expect(page.locator("#contact-form")).toHaveAttribute("method", "post");
  await expect(page.locator("#contact-form")).toHaveAttribute(
    "action",
    "mailto:s.fidanza@pm.me",
  );
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    "https://github.com/sravioli",
  );
  await expect(page.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
    "href",
    "https://www.linkedin.com/in/simone-fidanza/",
  );

  await page.evaluate(() => {
    document.documentElement.dataset.theme = "lotus";
  });
  await expect(status).toHaveCSS("color", "rgb(63, 106, 58)");
});

test("publishes discoverable metadata, structured data, and crawl files", async ({
  page,
  request,
}) => {
  await page.goto("");

  const person = page.locator('script[type="application/ld+json"]');
  await expect(person).toHaveCount(1);
  expect(await person.textContent()).toContain('"@type":"Person"');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/og\/home\.png$/,
  );

  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain("Sitemap:");

  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain("/strata/");

  const image = await request.get("/og/strata.png");
  expect(image.ok()).toBe(true);
  expect(image.headers()["content-type"]).toContain("image/png");
  expect((await image.body()).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));

  await page.goto("/strata/");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /\/og\/strata\.png$/,
  );
});

test("keeps the redesigned landing page semantically accessible in both themes", async ({
  page,
}) => {
  await page.goto("");
  await expect(page.getByRole("link", { name: "home.md" })).toHaveAttribute("href", "/");

  for (const theme of ["wave", "lotus"]) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value;
    }, theme);

    const issues = await page.evaluate(() => {
      const visible = (element: Element) => element.getClientRects().length > 0;
      const controls = [...document.querySelectorAll<HTMLElement>("a[href], button, input, summary")]
        .filter(visible)
        .filter(
          (element) =>
            !(
              element.getAttribute("aria-label") ||
              element.getAttribute("aria-labelledby") ||
              element.textContent?.trim() ||
              element.getAttribute("title") ||
              (element instanceof HTMLInputElement && element.labels?.length)
            ),
        )
        .map((element) => element.outerHTML);
      const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
      const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
      const smallButtons = [...document.querySelectorAll<HTMLButtonElement>("button")]
        .filter(visible)
        .filter((button) => {
          const bounds = button.getBoundingClientRect();
          return bounds.width < 24 || bounds.height < 24;
        })
        .map((button) => button.outerHTML);
      const rgba = (value: string) => {
        const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
        return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
      };
      const background = (element: Element): number[] => {
        for (let current: Element | null = element; current; current = current.parentElement) {
          const color = rgba(getComputedStyle(current).backgroundColor);
          if (color[3] > 0) return color;
        }
        return [255, 255, 255, 1];
      };
      const luminance = (color: number[]) => {
        const values = color.slice(0, 3).map((value) => {
          const channel = value / 255;
          return channel <= 0.03928
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        });
        return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
      };
      const contrast = (foreground: string, backdrop: number[]) => {
        const light = luminance(rgba(foreground));
        const dark = luminance(backdrop);
        return (Math.max(light, dark) + 0.05) / (Math.min(light, dark) + 0.05);
      };
      const lowContrast = [
        ".site-nav a",
        ".welcome-summary",
        ".project-card h3 a",
        ".project-card > p",
        ".project-tags li",
        ".project-status",
        ".project-links a",
      ]
        .flatMap((selector) => [...document.querySelectorAll<HTMLElement>(selector)])
        .filter(visible)
        .filter(
          (element) =>
            contrast(getComputedStyle(element).color, background(element)) < 4.5,
        )
        .map((element) => `${element.textContent}: ${getComputedStyle(element).color}`);

      return { controls, duplicateIds, smallButtons, lowContrast };
    });

    expect(issues, `${theme} theme accessibility`).toEqual({
      controls: [],
      duplicateIds: [],
      smallButtons: [],
      lowContrast: [],
    });

    for (const selector of [
      ".site-nav-links a",
      ".primary-action-main",
      ".section-heading > a",
      ".project-card h3 a",
      ".project-links a",
    ]) {
      const control = page.locator(selector).first();
      await control.hover();
      const ratio = await control.evaluate((element) => {
        const rgba = (value: string) => {
          const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
          return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
        };
        const luminance = (color: number[]) => {
          const values = color.slice(0, 3).map((value) => {
            const channel = value / 255;
            return channel <= 0.03928
              ? channel / 12.92
              : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
        };
        let backdrop: number[] = [255, 255, 255, 1];
        for (let current: Element | null = element; current; current = current.parentElement) {
          const color = rgba(getComputedStyle(current).backgroundColor);
          if (color[3] > 0) {
            backdrop = color;
            break;
          }
        }
        const foreground = luminance(rgba(getComputedStyle(element).color));
        const background = luminance(backdrop);
        return (Math.max(foreground, background) + 0.05) /
          (Math.min(foreground, background) + 0.05);
      });
      expect(ratio, `${theme} ${selector} hover contrast`).toBeGreaterThanOrEqual(4.5);
    }
  }

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
});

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

  test("scrolls the complete contact page", async ({ page }) => {
    await page.goto("/contact/");

    const pageHeight = await page.locator(".contact-page").evaluate((element) => ({
      client: element.clientHeight,
      scroll: element.scrollHeight,
    }));
    expect(pageHeight.scroll).toBeGreaterThan(pageHeight.client);

    await page.locator(".contact-direct-links").scrollIntoViewIfNeeded();
    await expect(page.getByRole("link", { name: "s.fidanza@pm.me" })).toBeInViewport();
  });

  test("puts work before interface help on the home page", async ({ page }) => {
    await page.goto("");

    const workTop = await page.locator("#featured-work").evaluate((element) =>
      element.getBoundingClientRect().top,
    );
    const helpTop = await page.locator(".welcome-interface").evaluate((element) =>
      element.getBoundingClientRect().top,
    );
    expect(workTop).toBeLessThan(helpTop);
    await expect(page.getByRole("link", { name: "View featured work" })).toBeVisible();
  });

  test("keeps the current deep breadcrumb visible beside navigation", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto("/wezterm-plugins/chord.wz/");
    await page.setViewportSize({ width: 390, height: 844 });

    const bounds = await page.locator(".breadcrumb").evaluate((breadcrumb) => {
      const crumbs = [...breadcrumb.querySelectorAll<HTMLElement>(".crumb")];
      const current = crumbs.at(-1)?.getBoundingClientRect();
      const viewport = breadcrumb.getBoundingClientRect();
      return {
        left: breadcrumb.scrollLeft,
        clientWidth: breadcrumb.clientWidth,
        scrollWidth: breadcrumb.scrollWidth,
        currentRight: current?.right,
        viewportRight: viewport.right,
      };
    });

    expect(bounds.scrollWidth).toBeGreaterThan(bounds.clientWidth);
    expect(bounds.left).toBeGreaterThan(0);
    expect(bounds.currentRight).toBeLessThanOrEqual(bounds.viewportRight);
  });
});
