import { defineConfig } from "@playwright/test";

/** @type {Array<{name: string, viewport: {width: number, height: number}, colorScheme: "light" | "dark"}>} */
const appearances = [
  { name: "phone-light", viewport: { width: 390, height: 844 }, colorScheme: "light" },
  { name: "phone-dark", viewport: { width: 390, height: 844 }, colorScheme: "dark" },
  { name: "tablet-light", viewport: { width: 820, height: 1180 }, colorScheme: "light" },
  { name: "tablet-dark", viewport: { width: 820, height: 1180 }, colorScheme: "dark" },
  { name: "desktop-light", viewport: { width: 1440, height: 1000 }, colorScheme: "light" },
  { name: "desktop-dark", viewport: { width: 1440, height: 1000 }, colorScheme: "dark" },
];

export default defineConfig({
  testDir: "./playwright",
  outputDir: "./test-results",
  reporter: [["list"]],
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4187",
    locale: "en-US",
    timezoneId: "America/Los_Angeles",
    trace: "retain-on-failure",
  },
  projects: appearances.map((appearance) => ({
    name: appearance.name,
    use: {
      viewport: appearance.viewport,
      colorScheme: appearance.colorScheme,
    },
  })),
  webServer: {
    command: "npm run preview",
    url: "http://127.0.0.1:4187",
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
