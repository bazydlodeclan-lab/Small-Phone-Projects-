import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
const local = '/opt/pw-browsers/chromium'
const launchOptions = { ...(existsSync(local) ? { executablePath: local } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }
export default defineConfig({
  testDir: 'e2e', timeout: 60000, fullyParallel: true, workers: 3, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', launchOptions, locale: 'en-US' },
  projects: [{ name: 'phone', use: { ...devices['Pixel 7'], launchOptions } }, { name: 'desktop', use: { viewport: { width: 1280, height: 800 }, launchOptions }, grep: /@wide/ }],
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
})
