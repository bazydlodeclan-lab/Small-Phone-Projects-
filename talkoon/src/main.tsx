import '@fontsource-variable/figtree'
import '@fontsource/gabarito/700.css'
import { Capacitor } from '@capacitor/core'
import { render } from 'preact'
import './style.css'
import { load } from './store'
import { App } from './ui/app'

load()
render(<App />, document.getElementById('app')!)
navigator.storage?.persist?.().catch(() => {})
// The web app keeps itself available offline. The Android and desktop apps already hold every file.
if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:' && !Capacitor.isNativePlatform() || location.hostname === 'localhost' && import.meta.env.PROD && !Capacitor.isNativePlatform()) {
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(r => {
    r.active?.postMessage([location.href.split('#')[0], ...performance.getEntriesByType('resource').map(e => e.name)])
  }).catch(() => {})
}
