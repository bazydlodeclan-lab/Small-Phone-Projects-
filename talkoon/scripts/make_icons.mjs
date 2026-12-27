// Draws every app icon from the mascot. Run: node scripts/make_icons.mjs
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')
const src = readFileSync('src/ui/bits.tsx', 'utf8')
const base = src.slice(src.indexOf('<path d="M22 44'), src.indexOf("{mood === 'yay'"))
const face = base + '<circle cx="37" cy="66" r="8" fill="#fff"/><circle cx="83" cy="66" r="8" fill="#fff"/><circle cx="38.5" cy="67" r="4.6" fill="#17203A"/><circle cx="81.5" cy="67" r="4.6" fill="#17203A"/><path d="M60 86c-5 0-9-4-9-7s4-5 9-5 9 2 9 5-4 7-9 7z" fill="#17203A"/><path d="M60 86v5m-10 1c3 6 17 6 20 0" stroke="#17203A" stroke-width="3.5" stroke-linecap="round" fill="none"/>'
/** bg: corner radius of the square, or null for no background. scale: how much of the icon the face fills. */
const svg = (bg, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${bg === null ? '' : `<rect width="120" height="120" rx="${bg}" fill="#FFB627"/>`}<g transform="translate(60 60) scale(${scale}) translate(-60 -61)">${face}</g></svg>`
mkdirSync('public/icons', { recursive: true }); mkdirSync('electron', { recursive: true })
writeFileSync('public/icons/icon.svg', svg(28, 0.82))
const b = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), p = await b.newPage()
const shot = async (file, size, s, h = size) => {
  mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true })
  await p.setViewportSize({ width: size, height: h })
  await p.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh"><div style="width:${Math.min(size, h)}px;height:${Math.min(size, h)}px">${s}</div></body>`)
  await p.screenshot({ path: file, omitBackground: true })
}
await shot('public/icons/icon-192.png', 192, svg(28, 0.82)); await shot('public/icons/icon-512.png', 512, svg(28, 0.82))
await shot('public/icons/maskable-512.png', 512, svg(0, 0.62)); await shot('electron/icon.png', 512, svg(28, 0.82)); await shot('store/icon-512.png', 512, svg(0, 0.72))
if (process.argv[2] === 'android') {
  const res = 'android/app/src/main/res'
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
    await shot(`${res}/mipmap-${d}/ic_launcher.png`, 48 * k, svg(28, 0.82)); await shot(`${res}/mipmap-${d}/ic_launcher_round.png`, 48 * k, svg(60, 0.66)); await shot(`${res}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, svg(null, 0.5))
  }
}
await b.close()
