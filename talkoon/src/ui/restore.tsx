import { useState } from 'preact/hooks'
import { t } from '../i18n'
import { get, parseState, set } from '../store'
import type { State } from '../types'
import { Btn, Sheet } from './bits'

/** Loads a backup file. Asks first when there is progress here that it would replace. */
export function Restore() {
  const [found, setFound] = useState<State | null>(null), [bad, setBad] = useState(false)
  const read = async (f?: File) => {
    if (!f) return
    const x = parseState(await f.text())
    setBad(!x)
    if (x) { if (Object.keys(get().courses).length) setFound(x); else set(x) }
  }
  return <><label class="btn soft file">{t('restore')}<input type="file" accept="application/json,.json" onChange={e => { read(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} /></label>
    {bad && <p role="alert">{t('restore_bad')}</p>}
    {found && <Sheet title={t('restore')} onClose={() => setFound(null)}><p>{t('restore_text')}</p><div class="stack"><Btn kind="soft" onClick={() => setFound(null)}>{t('cancel')}</Btn><Btn class="danger" onClick={() => { set(found); setFound(null) }}>{t('restore')}</Btn></div></Sheet>}</>
}
