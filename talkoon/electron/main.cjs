// The Windows and Linux app: a window around the same files the website uses. Works fully offline.
const { app, BrowserWindow, net, protocol, session, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..', 'dist')
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])
if (!app.requestSingleInstanceLock()) app.quit()

let win
function open() {
  win = new BrowserWindow({ width: 1180, height: 820, minWidth: 380, minHeight: 560, backgroundColor: '#F4F6FB', autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'), webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false } })
  // Links leave the app and open in your normal browser. Our own pages stay inside.
  const out = url => { if (/^https:\/\//.test(url)) shell.openExternal(url) }
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('app://talkoon/')) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } }
    out(url); return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://talkoon/')) { e.preventDefault(); out(url) } })
  win.loadURL('app://talkoon/index.html')
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
app.whenReady().then(() => {
  protocol.handle('app', req => {
    const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)))
    if (!file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  // The microphone is the only device this app may ask for.
  const mic = (type, d) => type === 'media' && !(d?.mediaTypes ?? []).includes('video')
  session.defaultSession.setPermissionRequestHandler((_w, type, ok, d) => ok(mic(type, d)))
  session.defaultSession.setPermissionCheckHandler((_w, type) => type === 'media')
  open()
})
app.on('window-all-closed', () => app.quit())
