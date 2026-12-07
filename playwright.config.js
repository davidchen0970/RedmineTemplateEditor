import { defineConfig, devices } from "@playwright/test";

const BASE = "http://127.0.0.1:4173";

export default defineConfig({
	testDir: "./e2e",
	timeout: 10_000,
	expect: { timeout: 10_000 },
	fullyParallel: false,
	workers: 1,
	retries: 2,
	reporter: [
		["list"],
		["html", { open: "never", outputFolder: "playwright-report" }],
	],
	use: {
		baseURL: BASE,
		headless: true,
		colorScheme: "light",
		trace: "retain-on-failure",
		screenshot: "only-on-failure",
	},
	projects: [
		{ name: "chromium", use: { ...devices["Desktop Chrome"] } },
		{
			name: "firefox",
			use: { ...devices["Desktop Firefox"] },
			testIgnore: /(^|[\\/])touch[\\/]/,
		},
		{
			name: "webkit",
			use: { ...devices["Desktop Safari"] },
			testIgnore: /(^|[\\/])touch[\\/]/,
		},
	],
	webServer: {
		command: "node e2e/serve.mjs",
		url: `${BASE}/`,
		reuseExistingServer: false,
		timeout: 60_000,
	},
});
