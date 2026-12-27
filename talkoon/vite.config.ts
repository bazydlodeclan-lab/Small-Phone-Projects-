import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

/** Changes whenever course or voice files change, so an update never mixes old and new ones. */
function fingerprint(): string {
  const h = createHash('sha1')
  const walk = (d: string) => { if (existsSync(d)) for (const f of readdirSync(d).sort()) { const p = `${d}/${f}`; statSync(p).isDirectory() ? walk(p) : h.update(f).update(readFileSync(p)) } }
  walk('public/content'); walk('public/audio')
  return h.digest('hex').slice(0, 10)
}
export default defineConfig({
  base: './',
  plugins: [preact()],
  define: { __DATA__: JSON.stringify(fingerprint()), __VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
} as never)
