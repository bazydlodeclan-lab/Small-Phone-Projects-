import { clean } from './text'

/** A mistake English speakers often make in Spanish: what was written, what to say, and why. */
export interface Slip { bad: string; good: string; why: string }
type Rule = [RegExp, string | ((m: RegExpMatchArray) => string | null), string]

const B = '(?<![\\p{L}])', E = '(?![\\p{L}])'
const re = (s: string) => new RegExp(B + s + E, 'u')
const ADJ = 'grande|pequeño|pequeña|caro|cara|barato|barata|interesante|difícil|fácil|rápido|rápida|bonito|bonita|importante|alto|alta|viejo|vieja'
const SUBJ: Record<string, string> = { vienes: 'vengas', viene: 'venga', vas: 'vayas', eres: 'seas', es: 'sea', tienes: 'tengas', tiene: 'tenga', haces: 'hagas', hace: 'haga', estás: 'estés', está: 'esté', puedes: 'puedas', puede: 'pueda', sabes: 'sepas', comes: 'comas', hablas: 'hables', habla: 'hable', ayudas: 'ayudes', ayuda: 'ayude', dices: 'digas', van: 'vayan', vienen: 'vengan', son: 'sean' }
const YO: Record<string, string> = { es: 'soy', eres: 'soy', está: 'estoy', tiene: 'tengo', tienes: 'tengo', quiere: 'quiero', quieres: 'quiero', hace: 'hago', va: 'voy', vas: 'voy', puede: 'puedo', vive: 'vivo', trabaja: 'trabajo', habla: 'hablo', come: 'como', estudia: 'estudio', juega: 'juego', sabe: 'sé', dice: 'digo', viene: 'vengo', necesita: 'necesito', compra: 'compro', ve: 'veo', lee: 'leo', escribe: 'escribo' }
const AGE = '(?:\\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciséis|diecisiete|dieciocho|diecinueve|veinte|treinta|cuarenta|cincuenta|sesenta|setenta)'
const WEATHER = 'calor|frío|sol|viento|fresco'
const PLURAL = '(?:perros|gatos|libros|deportes|animales|películas|videojuegos|canciones|series|tacos|dulces|viajes|coches|niños)'
const DAY = '(?:lunes|martes|miércoles|jueves|viernes|sábado|domingo)'

const RULES: Rule[] = [
  [re(`yo (${Object.keys(YO).join('|')})`), m => `yo ${YO[m[1]]}`, 'With yo, the verb needs its yo form.'],
  [re(`(?:soy|estoy) (${AGE}) años(?! de)`), 'tengo $1 años', 'Spanish has years: tener, never ser.'],
  [re('(?:soy|estoy) (muy |bastante )?(hambre|sed|sueño|miedo|calor|frío|prisa)'), m => `tengo ${m[1] ? 'mucho/mucha ' : ''}${m[2]}`, 'Hunger, thirst, cold and fear are things you have: use tener.'],
  [re('(?:es|está) (?:muy )?(calor|sol|viento)'), 'hace $1', 'For weather, Spanish uses hace.'],
  [re(`(?:hace|hacía) muy (${WEATHER})`), 'hace mucho $1', 'Calor and frío are nouns, so use mucho.'],
  [re(`me gusta (los|las|mis|estos|estas) (\\p{L}+s)`), 'me gustan $1 $2', 'More than one thing: gustan.'],
  [re(`me gusta (${PLURAL})`), m => `me gustan los/las ${m[1]}`, 'More than one thing: gustan, and it needs los or las.'],
  [/(?<!\p{L})yo gusto (?!a )/u, 'me gusta ', 'Spanish says it pleases me: me gusta.'],
  [re('me gusta (como|hablo|juego|leo|estudio|viajo|bailo|canto|cocino|nado|corro)'), 'me gusta + comer, hablar, leer…', 'After me gusta, use the basic form of the verb.'],
  [re('muy mucho'), 'mucho', 'Mucho is enough by itself.'],
  [re('muy (gente|dinero|tiempo|trabajo|amigos|cosas)'), m => `${({ gente: 'mucha', cosas: 'muchas', amigos: 'muchos' } as Record<string, string>)[m[1]] ?? 'mucho'} ${m[1]}`, 'With a noun, use mucho, not muy.'],
  [re('más (buen[oa]s?)'), 'mejor', 'Better is one word: mejor.'],
  [re('más (mal[oa]s?)'), 'peor', 'Worse is one word: peor.'],
  [re(`más (${ADJ}) de (mi|tu|su|el|la|los|las|un|una|yo|tú|él|ella)`), 'más $1 que $2', 'Comparing uses que.'],
  [re('(?:la|una) (problema|día|sistema|idioma|programa|tema|mapa|clima)'), m => `el ${m[1]}`, 'This word looks feminine, but takes el.'],
  [re('(?:el|un) (mano|foto|moto|noche|gente|ciudad|canción|verdad|leche|clase|tarde)'), m => (m[0] === 'el tarde' ? null : `la ${m[1]}`), 'This word takes la.'],
  [re('(un|una) (otr[oa])'), '$2', 'Another is just otro or otra.'],
  [/(?<!\p{L})a el (?=\p{L})/u, 'al ', 'A and el join into al.'],
  [/(?<!\p{L})de el (?=\p{L})/u, 'del ', 'De and el join into del.'],
  [re('(voy|vas|va|vamos|van) ((?!ayer|mujer|lugar|hogar|bar|mar)\\p{L}{2,}(?:ar|er|ir))'), '$1 a $2', 'Going to do something needs a: voy a comer.'],
  [re('(quiero|necesito|puedo|debo|prefiero) (a|de|para) ((?!ayer|mujer)\\p{L}{2,}(?:ar|er|ir))'), '$1 $3', 'The second verb follows directly.'],
  [re('(tengo|tienes|tiene|tenemos|tienen) ((?!mujer|lugar|hogar|bar)\\p{L}{2,}(?:ar|er|ir))'), '$1 que $2', 'Having to do something is tener que.'],
  [re(`(quiero|quiere|espero|necesito) que (tú |él |ella |ellos )?(${Object.keys(SUBJ).join('|')})`), m => `${m[1]} que ${m[2] ?? ''}${SUBJ[m[3]]}`, 'Wanting someone else to act needs the special form.'],
  [re(`ojalá (que )?(tú |él |ella )?(${Object.keys(SUBJ).join('|')})`), m => `ojalá ${m[1] ?? ''}${m[2] ?? ''}${SUBJ[m[3]]}`, 'Ojalá always brings the special form.'],
  [re('(?:la )?gente (son|están|tienen|quieren|hablan|piensan|dicen|van|hacen)'), m => `la gente ${({ son: 'es', están: 'está', tienen: 'tiene', quieren: 'quiere', hablan: 'habla', piensan: 'piensa', dicen: 'dice', van: 'va', hacen: 'hace' } as Record<string, string>)[m[1]]}`, 'Gente counts as one in Spanish.'],
  [re('hay (el|la|los|las) (\\p{L}+)'), m => `hay ${({ el: 'un', la: 'una', los: 'unos', las: 'unas' } as Record<string, string>)[m[1]]} ${m[2]}`, 'Hay goes with un or una. For a known thing, use está.'],
  [re('soy (muy |un poco )?(cansad[oa]|enferm[oa]|ocupad[oa]|preocupad[oa]|content[oa]|enojad[oa])'), m => `estoy ${m[1] ?? ''}${m[2]}`, 'How you feel right now uses estar.'],
  [re('estoy (estudiante|profesora?|médic[oa]|de (?:estados unidos|california|texas|méxico|españa|inglaterra|canadá))'), 'soy $1', 'Who you are and where you come from use ser.'],
  [re('(?:soy|estoy) (bien|mal) y tú'), 'estoy $1, ¿y tú?', 'How you are uses estar.'],
  [re('soy bien'), 'estoy bien', 'How you are uses estar.'],
  [re('(mi|tu|su) ((?!lunes|martes|miércoles|jueves|viernes|cumpleaños|país|paraguas|crisis|autobús|interés|gas|análisis|tos|dios|inglés|jefes?\\b)\\p{L}{3,}[aeo]s)'), '$1s $2', 'More than one: mis, tus, sus.'],
  [re(`en (?:el )?(${DAY})`), 'el $1', 'Days take el, without en.'],
  [/(?<!\p{L})(busco|buscar|buscando|busqué) (?:para|por) /u, '$1 ', 'Buscar already means to look for.'],
  [/(?<!\p{L})(espero|esperar|esperando) (?:para|por) (?=(?:el|la|mi|tu) )/u, '$1 ', 'Esperar already means to wait for.'],
  [/(?<!\p{L})(escucho|escuchar|escuchando) a (?=(?:música|la música|la radio|podcasts))/u, '$1 ', 'You listen to things directly, without a.'],
  [re('si (yo |tú )?(tendría|sería|podría|haría|iría|querría|viviría)(?= )'), m => `si ${m[1] ?? ''}${({ tendría: 'tuviera', sería: 'fuera', podría: 'pudiera', haría: 'hiciera', iría: 'fuera', querría: 'quisiera', viviría: 'viviera' } as Record<string, string>)[m[2]]}`, 'After si, use the special past form.'],
  [/(?<!\p{L})pienso de /u, 'pienso en ', 'Thinking about something is pensar en.'],
  [re('depende en'), 'depende de', 'It depends on: depende de.'],
  [re('(casado|casada|casarme|casarse) a'), '$1 con', 'Married to: casado con.'],
  [re('tuve un buen tiempo'), 'la pasé bien', 'Having a good time is pasarla bien.'],
  [re('(?:es|son) (\\d+|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce) de la (mañana|tarde|noche)'), 'son las $1 de la $2', 'Clock times need las.'],
  [re('estoy excitad[oa]'), 'estoy emocionado/a', 'Excitado has a sexual meaning. Emocionado is what you want.'],
  [re('(?:soy|estoy) embarazad[oa] (?:porque|por)'), 'me da vergüenza', 'Embarazada means pregnant. For embarrassed, say me da vergüenza.'],
  [re('realizo que'), 'me doy cuenta de que', 'To realize is darse cuenta. Realizar is to carry out.'],
  [re('(?:en|para) orden de'), 'para', 'In order to is just para.'],
  [re('(?:atiendo|atender) (?:a )?(?:la |una )?(escuela|clase|universidad|reunión)'), 'voy a $1', 'To attend is asistir a or ir a. Atender is to look after.'],
]

/** At most three sure mistakes in what someone wrote or said. Silence here never means the text is perfect. */
export function slips(text: string): Slip[] {
  // Clauses are checked one at a time, so words from two sentences never combine into a false alarm.
  const out: Slip[] = []
  for (const part of text.normalize('NFC').toLowerCase().split(/[.,;:!?¿¡\n]+/)) {
    const s = ` ${part.replace(/\s+/g, ' ').trim()} `
    for (const [r, to, why] of RULES) {
      const m = s.match(r)
      if (!m) continue
      const good = typeof to === 'string' ? to.replace(/\$(\d)/g, (_, i) => m[+i] ?? '') : to(m)
      if (good && !out.some(o => o.bad === m[0].trim())) out.push({ bad: m[0].trim(), good: good.trim(), why })
    }
  }
  return out.slice(0, 3)
}

const EN = new Set('the is are am i my you your he she it we they and but because with this that what where how yes want like have has was were not can will would to of in on for at going know think very good thank thanks please hello hi sorry dont im its'.split(' '))
const ES = new Set('el la los las un una de que y en es soy eres está estoy no sí si con por para mi tu me te se muy pero porque hola gracias bien yo tengo quiero voy gusta a lo le al del'.split(' '))
/** True when an answer is clearly English, so we can ask for Spanish instead of marking it. */
export function isEnglish(text: string): boolean {
  const w = clean(text).split(' ').filter(Boolean), en = w.filter(x => EN.has(x)).length, es = w.filter(x => ES.has(x)).length
  return en > 0 && en > es && en >= w.length * 0.3
}
