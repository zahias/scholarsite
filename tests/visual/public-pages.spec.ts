import { test, expect } from "@playwright/test";

// Public pages that render without the API. Any visual change to these shows
// up as a failed screenshot comparison, so redesign work behind the v2 flag
// can be checked not to leak into the live (v1) look.
const pages = [
  ["landing", "/"],
  ["features", "/features"],
  ["pricing", "/pricing"],
  ["about", "/about"],
  ["faq", "/faq"],
  ["blog", "/blog"],
  ["blog-post", "/blog/what-is-h-index"],
  ["signup", "/signup"],
  ["login", "/login"],
] as const;

for (const [name, path] of pages) {
  test(`${name} looks unchanged`, async ({ page }) => {
    // Block outside requests so the shots don't depend on the network.
    await page.route(/^https?:\/\/(?!localhost)/, (route) => route.abort());
    await page.route("**/api/**", (route) => route.fulfill({ status: 404, body: "{}" }));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  });
}
