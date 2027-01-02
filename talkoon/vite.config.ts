import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'

/** Changes whenever course or voice files change, so an update never mixes old and new ones. */
function fingerprint(): string {
  const h = createHash('sha1')
  const walk = (d: string) => { if (existsSync(d)) for (const f of readdirSync(d).sort()) { const p = `${d}/${f}`; statSync(p).isDirectory() ? walk(p) : h.update(f).update(readFileSync(p)) } }
  walk('public/content'); walk('public/audio')
  return h.digest('hex').slice(0, 10)
}
/** Puts your contact address on the privacy page, or leaves that part out while there isn't one. */
const contact = {
  name: 'contact', apply: 'build',
  closeBundle() {
    const mail = loadEnv('production', '.').VITE_CONTACT_EMAIL, f = 'dist/privacy.html', s = readFileSync(f, 'utf8')
    writeFileSync(f, mail ? s.replaceAll('CONTACT_EMAIL', mail) : s.replace(/<h2>Questions<.*\n/, ''))
  },
}
export default defineConfig({
  plugins: [contact],
  base: './',
  define: { __DATA__: JSON.stringify(fingerprint()), __VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'] },
} as never)
