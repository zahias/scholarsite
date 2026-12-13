import { defineConfig } from "@playwright/test";

// Visual regression tests for the public pages. Build first (npm run build:light),
// then: npx playwright test --trace off
// Update baselines after an intended change: npx playwright test --update-snapshots
export default defineConfig({
  testDir: "tests/visual",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}-{projectName}{ext}",
  fullyParallel: true,
  use: { baseURL: "http://localhost:4173", trace: "off" },
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: "disabled" } },
  webServer: { command: "node scripts/serve-dist.cjs 4173", port: 4173, reuseExistingServer: true },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "mobile", use: { viewport: { width: 375, height: 812 } } },
  ],
});
