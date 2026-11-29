import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { DEFAULT_PROFILE } from "../../src/lib/constants";
import { DEMO_FORECAST } from "../../src/lib/forecast";
import { buildPlan, selectActions } from "../../src/lib/recommendation-engine";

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
  await expect(page.getByRole("button", { name: "Share plan" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Copy plan" })).toBeDisabled();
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
  await page.setViewportSize({ width: 320, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ status: 503 }));
  const pageResponse = await page.goto("/");
  const headers = pageResponse?.headers();
  expect(headers?.["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers?.["content-security-policy"]).not.toContain("'unsafe-eval'");
  expect(headers?.["x-content-type-options"]).toBe("nosniff");
  await expect(page.getByText("Live data unavailable")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe("auto");
  await page.getByText("View hourly values", { exact: false }).click();
  await expect(page.getByRole("table")).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: /Change city/ }).click();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Change city/ })).toBeFocused();
});

const fixtureForecast = { ...DEMO_FORECAST, status: "fresh" } as const;
const aiNote = "Start with steps that fit your no-extra-spending budget. Compare travel cost and outdoor waiting time.";

test("announces AI loading and errors and blocks sharing after a material forecast refresh", async ({ page }) => {
  await page.clock.install({ time: new Date(fixtureForecast.fetchedAt * 1000) });
  await page.addInitScript(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  let nextForecast = fixtureForecast;
  let failGeneration = false;
  const { promise: generation, resolve: finishGeneration } = Promise.withResolvers<void>();
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ json: nextForecast }));
  await page.route("**/api/locations?*", (route) => route.fulfill({ json: {
    places: [{ id: 1273294, name: "Delhi", country: "India", latitude: 28.65, longitude: 77.23 }],
  } }));
  await page.route("**/api/generate-plan", async (route) => {
    if (failGeneration) return route.fulfill({ status: 503 });
    await generation;
    const actions = selectActions(DEFAULT_PROFILE, nextForecast, nextForecast.fetchedAt);
    return route.fulfill({ json: { plan: buildPlan(actions, nextForecast, aiNote), forecast: nextForecast } });
  });
  await page.goto("/");
  await expect(page.getByText("Modeled estimate")).toBeVisible();
  await page.getByRole("button", { name: "Generate my plan" }).click();
  const loadingStatus = page.getByRole("status").filter({ hasText: "Generating your action plan." });
  await expect(loadingStatus).toHaveCount(1);
  expect(await loadingStatus.evaluate((element) => element.closest('[aria-busy="true"]') === null)).toBe(true);
  await expect(page.getByRole("button", { name: "Refresh" })).toBeDisabled();
  finishGeneration();
  await expect(page.getByText("AI-personalized", { exact: true })).toBeVisible();
  await expect(page.getByText(aiNote)).toBeVisible();
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations).toEqual([]);

  nextForecast = { ...fixtureForecast, current: { ...fixtureForecast.current!, aqi: 199 } };
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByRole("region", { name: "Kolkata, India" }).getByText("199", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share plan" })).toBeEnabled();
  await page.getByRole("button", { name: "Share plan" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();

  nextForecast = { ...fixtureForecast, current: { ...fixtureForecast.current!, aqi: 201 } };
  await page.clock.fastForward(600_000);
  await expect(page.getByText("Air quality has changed.", { exact: false })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Share plan" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Copy plan" })).toBeDisabled();

  failGeneration = true;
  await page.getByRole("button", { name: "Generate my plan" }).click();
  await expect(page.getByRole("region", { name: "Lifestyle profile" }).getByRole("alert"))
    .toContainText("The action plan is unavailable.");
  await expect(page.getByRole("button", { name: "Copy plan" })).toBeDisabled();
  failGeneration = false;
  await page.getByRole("button", { name: "Generate my plan" }).click();
  await expect(page.getByRole("button", { name: "Share plan" })).toBeEnabled();

  await page.getByRole("button", { name: /Change city/ }).click();
  await page.getByRole("searchbox", { name: "City name" }).fill("Delhi");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("button", { name: "Delhi India" }).click();
  await expect(page.getByRole("heading", { name: "Delhi, India" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Share plan" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Copy plan" })).toHaveCount(0);
});

test("expires a dated live plan at city-local midnight", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-15T23:59:30+05:30") });
  await page.route("**/api/air-quality?*", (route) => route.fulfill({ json: fixtureForecast }));
  await page.route("**/api/generate-plan", (route) => route.fulfill({
    json: {
      plan: buildPlan(selectActions(DEFAULT_PROFILE, fixtureForecast, fixtureForecast.fetchedAt), fixtureForecast),
      forecast: fixtureForecast,
    },
  }));
  await page.goto("/");
  await expect(page.getByText("Modeled estimate")).toBeVisible();
  await page.getByRole("button", { name: "Generate my plan" }).click();
  await expect(page.getByText("Rule-based plan", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy plan" })).toBeEnabled();
  await page.clock.fastForward(31_000);
  await expect(page.getByText("This daily plan has expired.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy plan" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Share plan" })).toBeDisabled();
});
