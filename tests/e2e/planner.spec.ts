import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("generates, copies and shares an illustrative household plan", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.getByText("Live data unavailable")).toBeVisible();
  await page.getByRole("button", { name: /Change city/ }).click();
  await page.getByRole("button", { name: "Try illustrative Kolkata data" }).click();
  await page.getByLabel("Household size").selectOption("3");
  await page.getByLabel("Air purifier").check();
  await expect(page.getByText("Your profile has changed.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Generate my plan" }).click();
  await expect(page.getByText("Household of 3", { exact: false })).toBeVisible();
  await expect(page.getByText("Run your room air purifier", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Copy plan" }).click();
  await expect(page.getByText("Plan copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Illustrative example");
  await page.getByRole("button", { name: "Share plan" }).click();
  await expect(page.getByRole("dialog", { name: "Share your action plan" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Shareable plan text" })).toHaveValue(/Exposure|exposure/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share plan" })).toBeFocused();
});

test("uses keyboard navigation to select a city, persists a profile and reports an outage", async ({ page }) => {
  await page.route("**/api/locations?*", (route) => route.fulfill({ json: {
    places: [{ id: 1273294, name: "Delhi", region: "Delhi", country: "India", latitude: 28.65, longitude: 77.23 }],
  } }));
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByRole("button", { name: /Change city/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("searchbox", { name: "City name" })).toBeFocused();
  await page.getByRole("searchbox", { name: "City name" }).fill("Delhi");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Delhi Delhi, India" }).click();
  await expect(page.getByRole("heading", { name: "Delhi, India" })).toBeVisible();
  await expect(page.getByText("Live data unavailable")).toBeVisible();
  await expect(page.getByText("Illustrative data")).toHaveCount(0);
  await page.getByLabel("Commute", { exact: true }).selectOption("transit");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Delhi, India" })).toBeVisible();
  await expect(page.getByLabel("Commute", { exact: true })).toHaveValue("transit");
});

test("keeps the mobile forecast readable and passes axe checks for the planner and city dialog", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ status: 503 }));
  await page.goto("/");
  await expect(page.getByText("Live data unavailable")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByText("View hourly values", { exact: false }).click();
  await expect(page.getByRole("table")).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: /Change city/ }).click();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Change city/ })).toBeFocused();
});
