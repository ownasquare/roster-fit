import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

const completeRoster = `Shifts
Food pantry AM | 2026-08-03 09:00-11:00 | 2
Food pantry PM | 2026-08-03 11:00-13:00 | 2

Volunteers
Aisha | 2026-08-03 09:00-13:00 | 2
Marco | 2026-08-03 09:00-11:00 | 1
Nia | 2026-08-03 11:00-13:00 | 1`;

const openRoster = `Shifts
Meal service | 2026-08-03 09:00-11:00 | 2

Volunteers
Aisha | 2026-08-03 09:00-11:00 | 1`;

/**
 * @param {import("@playwright/test").Page} page
 * @returns {string[]}
 */
function watchBrowserErrors(page) {
  /** @type {string[]} */
  const errors = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("builds the roster inline with accessible responsive output", async ({ page }, testInfo) => {
  const browserErrors = watchBrowserErrors(page);
  /** @type {string[]} */
  const externalRequests = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin !== "http://127.0.0.1:4187") externalRequests.push(request.url());
  });

  const source = page.locator("#roster-source");
  await expect(source).toBeFocused();
  await source.fill(completeRoster);
  await page.getByRole("button", { name: "Build fair roster" }).click();

  await expect(page.getByRole("heading", { name: "Proposed roster" })).toBeVisible();
  await expect(page.getByText("4/4")).toBeVisible();
  await expect(page.getByText("0", { exact: true })).toBeVisible();
  await expect(page.locator("#result").getByText("Aisha", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Roster ready for coordinator review.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Download CSV" })).toBeVisible();
  await expect(page.locator("select, [role=combobox], nav")).toHaveCount(0);

  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  expect(externalRequests).toEqual([]);

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(browserErrors, "browser console and page errors").toEqual([]);
  await page.screenshot({
    path: `proof/browser/${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test("recovers in the same input and supports keyboard submit", async ({ page }) => {
  const browserErrors = watchBrowserErrors(page);
  const source = page.locator("#roster-source");
  await source.fill("not a roster");
  await source.press("Control+Enter");
  await expect(
    page.getByText("Keep one Shifts section above one Volunteers section."),
  ).toBeVisible();
  await expect(source).toHaveValue("not a roster");
  await expect(source).toBeFocused();

  await source.fill(openRoster);
  await source.press("Control+Enter");
  await expect(page.getByRole("heading", { name: "Proposed roster" })).toBeVisible();
  await expect(page.locator("#result").getByText("Open seat", { exact: true })).toBeVisible();
  expect(browserErrors, "browser console and page errors").toEqual([]);
});

test("downloads a safe proposed-roster CSV after the inline result", async ({ page }) => {
  const browserErrors = watchBrowserErrors(page);
  await page.locator("#roster-source").fill(openRoster);
  await page.getByRole("button", { name: "Build fair roster" }).click();
  await expect(page.getByRole("heading", { name: "Proposed roster" })).toBeVisible();

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("roster-fit-proposed-roster.csv");
  const path = await download.path();
  expect(path).not.toBeNull();
  const csv = await readFile(path, "utf8");
  expect(csv).toContain("Aisha");
  expect(csv).toContain("OPEN SEAT");
  expect(csv).toContain("COORDINATOR REVIEW REQUIRED");
  expect(browserErrors, "browser console and page errors").toEqual([]);
});
