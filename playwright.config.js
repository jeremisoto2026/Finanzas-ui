import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    // Supabase Preview Edge Functions explicitly allow localhost:5173 for local E2E.
    // Using 127.0.0.1 here causes the browser's CORS preflight to be rejected.
    baseURL: 'http://localhost:5173',
    headless: true,
    // Traces record every typed value (including the test password): local runs only.
    trace: process.env.CI ? 'off' : 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
