import { androidError } from '../src/speech'
import { describe, expect, it } from 'vitest'
import { distance, grade, gradeSpeech, joinTiles, tiles } from '../src/engine/text'
import type { Item } from '../src/types'
const i = (...v: string[]): Item => ({ v })

describe('grade: right answers', () => {
  it('ignores case, punctuation and extra spaces', () => expect(grade('  hola como  ESTÁS', i('Hola, ¿cómo estás?'), 'es')).toMatchObject({ ok: true }))
  it('accepts any listed alternative', () => expect(grade('Me echo eu', i('Me llamo Leo.', 'Mi nombre es Leo.'), 'es').ok).toBe(false))
  it('accepts the second alternative', () => expect(grade('mi nombre es leo', i('Me llamo Leo.', 'Mi nombre es Leo.'), 'es')).toEqual({ ok: true, best: 'Mi nombre es Leo.' }))
  it('lets Spanish drop or add the subject pronoun', () => {
    expect(grade('Yo bebo agua', i('Bebo agua.'), 'es').ok).toBe(true)
    expect(grade('bebo água', i('Eu bebo água.'), 'pt').ok).toBe(true)
  })
  it('does not let French drop it', () => expect(grade('parle un peu', i('Je parle un peu.'), 'fr').ok).toBe(false))
  it('treats English short and long forms alike', () => {
    expect(grade('I am from Canada', i("I'm from Canada."), 'en').ok).toBe(true)
    expect(grade("I don’t understand", i("I do not understand."), 'en').ok).toBe(true)
    expect(grade("I can't swim", i('I cannot swim'), 'en').ok).toBe(true)
  })
})
describe('grade: small slips still count but are named', () => {
  it('missing accent', () => expect(grade('como estas', i('¿Cómo estás?'), 'es')).toMatchObject({ ok: true, mistake: 'accent' }))
  it('ß typed as ss', () => expect(grade('ich heisse Leo', i('Ich heiße Leo.'), 'de')).toMatchObject({ ok: true, mistake: 'accent' }))
  it('one slipped letter', () => expect(grade('where is the statoon', i('Where is the station?'), 'en')).toMatchObject({ ok: true, mistake: 'typo' }))
})
describe('grade: real mistakes get a useful label', () => {
  it('wrong gender', () => expect(grade('die Haus', i('das Haus'), 'de')).toMatchObject({ ok: false, mistake: 'gender' }))
  it('wrong verb form', () => expect(grade('yo hablas un poco', i('Yo hablo un poco.'), 'es')).toMatchObject({ ok: false, mistake: 'form' }))
  it('a one-letter ending change is grammar, not a typo', () => expect(grade('she work in a bank', i('She works in a bank.'), 'en')).toMatchObject({ ok: false, mistake: 'form' }))
  it('word order', () => expect(grade('heute ich habe keine zeit', i('Heute habe ich keine Zeit.'), 'de')).toMatchObject({ ok: false, mistake: 'order' }))
  it('missing word', () => expect(grade('i am student', i('I am a student.'), 'en')).toMatchObject({ ok: false, mistake: 'missing' }))
  it('wrong word', () => expect(grade('el perro', i('el gato'), 'es')).toMatchObject({ ok: false, mistake: 'word' }))
  it('empty answer', () => expect(grade('   ', i('el gato'), 'es').ok).toBe(false))
})
describe('grade: other scripts', () => {
  const ja: Item = { v: ['水を飲みます。'], t: ['水', 'を', '飲みます。'], r: ['mizu', 'o', 'nomimasu'] }
  it('accepts the script and the romaji', () => {
    expect(grade('水を飲みます', ja, 'ja').ok).toBe(true)
    expect(grade('mizu o nomimasu', ja, 'ja').ok).toBe(true)
    expect(grade('pan o tabemasu', ja, 'ja').ok).toBe(false)
  })
  it('accepts pinyin without tones', () => expect(grade('ni hao', { v: ['你好'], r: ['nǐhǎo'] }, 'zh').ok).toBe(true))
  it('ignores Arabic vowel marks', () => expect(grade('شكرا', { v: ['شُكْرًا'], r: ['shukran'] }, 'ar').ok).toBe(true))
})
describe('gradeSpeech', () => {
  it('scores a perfect reading as 1', () => expect(gradeSpeech(['ou est la gare'], i('Où est la gare ?'), 'fr').score).toBe(1))
  it('flags the word that was missed', () => {
    const g = gradeSpeech(['donde esta la nacion'], i('¿Dónde está la estación?'), 'es')
    expect(g.words.map(w => w[1])).toEqual([true, true, true, false]); expect(g.score).toBeLessThan(0.75)
  })
  it('scores something unrelated low', () => expect(gradeSpeech(['good night'], i('¿Dónde está la estación?'), 'es').score).toBeLessThan(0.4))
  it('handles languages without spaces', () => expect(gradeSpeech(['駅はどこですか'], { v: ['駅はどこですか。'], t: ['駅', 'は', 'どこ', 'です', 'か。'] }, 'ja').score).toBe(1))
  it('scores nothing heard as 0', () => expect(gradeSpeech([], i('Hola'), 'es').score).toBe(0))
})
describe('tiles', () => {
  it('strips punctuation and rejoins to a right answer', () => {
    const it = i('¿Dónde está el baño?')
    expect(tiles(it, 'es')).toEqual(['Dónde', 'está', 'el', 'baño'])
    expect(grade(joinTiles(tiles(it, 'es'), 'es'), it, 'es')).toEqual({ ok: true, best: it.v[0] })
  })
  it('drops stand-alone French punctuation', () => expect(tiles(i('Où est la gare ?'), 'fr')).toEqual(['Où', 'est', 'la', 'gare']))
})
it('distance', () => expect(distance('kitten', 'sitting')).toBe(3))

it('Android speech errors only blame the learner for silence or noise', () => {
  for (const m of ['No match', 'No speech input', 'RecognitionService busy']) expect(androidError(m)).toBe('nothing')
  expect(androidError('Insufficient permissions')).toBe('denied'); expect(androidError('Network timeout')).toBe('offline'); expect(androidError('error from server')).toBe('offline')
  expect(androidError("Didn't understand, please try again.")).toBe('unsupported')
})
