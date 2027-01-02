// Collects the licences of everything shipped inside the app. Run: node scripts/make_licenses.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
const seen = new Set(), out = ['Talkoon is built with these open-source projects. Thank you.', '']
const add = n => {
  if (seen.has(n)) return
  seen.add(n)
  const d = `node_modules/${n}`, p = JSON.parse(readFileSync(`${d}/package.json`, 'utf8')), f = readdirSync(d).find(x => /^licen[sc]e/i.test(x))
  out.push('='.repeat(70), `${n} ${p.version} (${p.license})`, '', f ? readFileSync(`${d}/${f}`, 'utf8').trim() : `Licence: ${p.license}. ${p.repository?.url ?? ''}`, '')
  Object.keys(p.dependencies ?? {}).filter(x => existsSync(`node_modules/${x}`)).forEach(add)
}
Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies).forEach(add)
out.push('='.repeat(70), 'Voices', '', 'Computer-generated with Supertonic 3 by Supertone (OpenRAIL-M) and, for Mandarin, Kokoro 82M by hexgrad (Apache License 2.0).', '')
writeFileSync('public/licenses.txt', out.join('\n'))
console.log([...seen].join(', '))
