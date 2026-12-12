import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 60000,
  workers: 1,
  use: {
    channel: "chrome",
    baseURL: "http://127.0.0.1:3147",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
    screenshot: "only-on-failure",
  },
  webServer: {
    command:
      "node node_modules/next/dist/bin/next " +
      (process.env.TEST_BUILD ? "start" : "dev") +
      " -H 127.0.0.1 -p 3147",
    url: "http://127.0.0.1:3147",
    reuseExistingServer: true,
  },
});
