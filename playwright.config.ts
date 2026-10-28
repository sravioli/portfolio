import { defineConfig } from "@playwright/test";

const basePath = process.env.PAGES_BASE_PATH ?? "/";
const baseURL = new URL(basePath, "http://127.0.0.1:4321").toString();

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL,
    browserName: "chromium",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4321 --strictPort",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
