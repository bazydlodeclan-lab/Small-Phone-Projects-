"""Spanish verb forms, worked out from the rules plus each verb's known exceptions.

  python scripts/verbs_es.py check     compares every form with the mlconjug3 library
"""
import re, sys

PERSONS = ["yo", "tú", "él", "nosotros", "ellos"]
TENSES = ["pres", "pret", "impf", "perf", "fut", "cond", "subj", "past", "cmd"]
END = {
    "pres": {"ar": "o as a amos an", "er": "o es e emos en", "ir": "o es e imos en"},
    "pret": {"ar": "é aste ó amos aron", "er": "í iste ió imos ieron", "ir": "í iste ió imos ieron"},
    "impf": {"ar": "aba abas aba ábamos aban", "er": "ía ías ía íamos ían", "ir": "ía ías ía íamos ían"},
}
STRONG = "e iste o imos ieron".split()
ACUTE = str.maketrans("aeiou", "áéíóú")
# sc: stem change, yo: first person, pret: strong past stem, fut: short future stem, done: -ado/-ido form, cmd: tú command
SPEC = {
    "ser": dict(pres="soy eres es somos son", pret="fui fuiste fue fuimos fueron", impf="era eras era éramos eran", subj="sea", cmd="sé"),
    "ir": dict(pres="voy vas va vamos van", pret="fui fuiste fue fuimos fueron", impf="iba ibas iba íbamos iban", subj="vaya", cmd="ve"),
    "estar": dict(pres="estoy estás está estamos están", ps="estuv", subjs="esté estés esté estemos estén", cmd="está"),
    "haber": dict(pres="he has ha hemos han", ps="hub", fut="habr", subj="haya"),
    "tener": dict(sc="ie", yo="tengo", ps="tuv", fut="tendr", cmd="ten"), "venir": dict(sc="ie", yo="vengo", ps="vin", fut="vendr", cmd="ven"),
    "poner": dict(yo="pongo", ps="pus", fut="pondr", done="puesto", cmd="pon"), "salir": dict(yo="salgo", fut="saldr", cmd="sal"),
    "hacer": dict(yo="hago", ps="hic", fut="har", done="hecho", cmd="haz"), "decir": dict(sc="i", yo="digo", ps="dij", fut="dir", done="dicho", cmd="di"),
    "traer": dict(yo="traigo", ps="traj", done="traído"), "saber": dict(yo="sé", ps="sup", fut="sabr", subj="sepa"),
    "poder": dict(sc="ue", ps="pud", fut="podr"), "querer": dict(sc="ie", ps="quis", fut="querr"),
    "dar": dict(pres="doy das da damos dan", pret="di diste dio dimos dieron", subjs="dé des dé demos den", cmd="da"),
    "ver": dict(pres="veo ves ve vemos ven", pret="vi viste vio vimos vieron", impf="veía veías veía veíamos veían", yo="veo", done="visto", cmd="ve"),
    "oír": dict(pres="oigo oyes oye oímos oyen", pret="oí oíste oyó oímos oyeron", impf="oía oías oía oíamos oían", yo="oigo", fut="oir", done="oído"),
    "caer": dict(yo="caigo", pret="caí caíste cayó caímos cayeron", done="caído"), "leer": dict(pret="leí leíste leyó leímos leyeron", done="leído"), "creer": dict(pret="creí creíste creyó creímos creyeron", done="creído"),
    "conocer": dict(yo="conozco"), "parecer": dict(yo="parezco"), "nacer": dict(yo="nazco"), "crecer": dict(yo="crezco"), "desaparecer": dict(yo="desaparezco"), "merecer": dict(yo="merezco"), "agradecer": dict(yo="agradezco"), "ofrecer": dict(yo="ofrezco"), "envejecer": dict(yo="envejezco"), "obedecer": dict(yo="obedezco"), "pertenecer": dict(yo="pertenezco"), "permanecer": dict(yo="permanezco"),
    "producir": dict(yo="produzco", ps="produj"), "conducir": dict(yo="conduzco", ps="conduj"), "traducir": dict(yo="traduzco", ps="traduj"),
    "abrir": dict(done="abierto"), "escribir": dict(done="escrito"), "describir": dict(done="descrito"), "descubrir": dict(done="descubierto"), "romper": dict(done="roto"), "resolver": dict(sc="ue", done="resuelto"), "volver": dict(sc="ue", done="vuelto"), "devolver": dict(sc="ue", done="devuelto"), "envolver": dict(sc="ue", done="envuelto"), "morir": dict(sc="ue", done="muerto"), "imprimir": dict(done="impreso"),
    "jugar": dict(sc="ue"), "proponer": dict(yo="propongo", ps="propus", fut="propondr", done="propuesto", cmd="propón"), "suponer": dict(yo="supongo", ps="supus", fut="supondr", done="supuesto", cmd="supón"), "exponer": dict(yo="expongo", ps="expus", fut="expondr", done="expuesto", cmd="expón"),
    "reír": dict(pres="río ríes ríe reímos ríen", pret="reí reíste rio reímos rieron", impf="reía reías reía reíamos reían", yo="río", fut="reir", done="reído", subjs="ría rías ría riamos rían"), "sonreír": dict(pres="sonrío sonríes sonríe sonreímos sonríen", pret="sonreí sonreíste sonrió sonreímos sonrieron", impf="sonreía sonreías sonreía sonreíamos sonreían", yo="sonrío", fut="sonreir", done="sonreído", subjs="sonría sonrías sonría sonriamos sonrían"),
    "construir": dict(pres="construyo construyes construye construimos construyen", pret="construí construiste construyó construimos construyeron", yo="construyo"), "destruir": dict(pres="destruyo destruyes destruye destruimos destruyen", pret="destruí destruiste destruyó destruimos destruyeron", yo="destruyo"), "huir": dict(pres="huyo huyes huye huimos huyen", pret="hui huiste huyó huimos huyeron", yo="huyo"),
    "enviar": dict(pres="envío envías envía enviamos envían", yo="envío", subjs="envíe envíes envíe enviemos envíen"), "seguir": dict(sc="i", yo="sigo"), "elegir": dict(sc="i", yo="elijo"),
}
for v in "pensar empezar cerrar perder entender despertar sentar calentar comenzar encender recomendar defender atravesar gobernar negar apretar confesar".split(): SPEC.setdefault(v, {})["sc"] = "ie"
for v in "encontrar contar costar recordar mostrar probar dormir mover llover doler soñar volar almorzar acostar acordar demostrar colgar rogar aprobar".split(): SPEC.setdefault(v, {})["sc"] = "ue"
for v in "pedir servir vestir repetir medir despedir impedir".split(): SPEC.setdefault(v, {})["sc"] = "i"
for v in "sentir mentir preferir divertir sugerir advertir convertir arrepentir herir".split(): SPEC.setdefault(v, {})["sc"] = "ie"

def change(stem, sc):
    i = max(stem.rfind("o"), stem.rfind("u")) if sc in ("ue", "u") else stem.rfind("e")
    return stem[:i] + sc + stem[i + 1:]
def spell(stem, kind, front):
    """Keeps the sound when the vowel after the stem changes. kind: ending family. front: the new vowel is e or i."""
    if kind == "ar" and front: return re.sub("c$", "qu", stem) if stem.endswith("c") else stem + "u" if stem.endswith("g") else stem[:-1] + "c" if stem.endswith("z") else stem
    if kind != "ar" and not front: return stem[:-2] + "g" if stem.endswith("gu") else stem[:-1] + "j" if stem.endswith("g") else stem[:-1] + "z" if stem.endswith("c") else stem
    return stem
def boot(stem, sc): return [change(stem, sc) if i != 3 else stem for i in range(5)]

def conj(verb):
    v = verb[:-2] if verb.endswith("se") and verb[:-2].endswith(("ar", "er", "ir", "ír")) else verb
    s, stem, k = SPEC.get(v, {}), v[:-2], "ir" if v.endswith("ír") else v[-2:]
    sc, out = s.get("sc"), {}
    stems = boot(stem, sc) if sc else [stem] * 5
    if sc and v == "oler": stems = [("h" + x) if i != 3 else x for i, x in enumerate(stems)]
    # present
    if "pres" in s: out["pres"] = s["pres"].split()
    else:
        out["pres"] = [a + e for a, e in zip(stems, END["pres"][k].split())]
        out["pres"][0] = s.get("yo") or spell(stems[0], k, False) + "o"
        if k == "ar": out["pres"][0] = stems[0] + "o"
    # simple past
    weak = stem
    if k == "ir" and sc: weak = change(stem, "u" if sc == "ue" else "i")
    if "pret" in s: out["pret"] = s["pret"].split()
    elif "ps" in s:
        p = s["ps"]; out["pret"] = [p + e for e in STRONG]
        if p.endswith("j"): out["pret"][4] = p + "eron"
        if v == "hacer": out["pret"][2] = "hizo"
    else:
        out["pret"] = [(weak if i in (2, 4) else stem) + e for i, e in enumerate(END["pret"][k].split())]
        if k == "ar": out["pret"][0] = spell(stem, k, True) + "é"
    out["impf"] = s["impf"].split() if "impf" in s else [stem + e for e in END["impf"][k].split()]
    done = s.get("done") or stem + ("ado" if k == "ar" else "ido")
    out["perf"] = [h + " " + done for h in "he has ha hemos han".split()]
    f = s.get("fut") or v
    out["fut"] = [f + e for e in "é ás á emos án".split()]
    out["cond"] = [f + e for e in "ía ías ía íamos ían".split()]
    # wish form
    if "subjs" in s: out["subj"] = s["subjs"].split()
    else:
        if "subj" in s: root = s["subj"][:-1]; r = [root] * 5
        elif s.get("yo"): r = [s["yo"][:-1]] * 5
        else:
            r = [spell(x, k, k == "ar") for x in stems]
            if k == "ir" and sc: r[3] = spell(weak, k, False)
        out["subj"] = [a + e for a, e in zip(r, ("e es e emos en" if k == "ar" else "a as a amos an").split())]
    p = out["pret"][4][:-3]
    out["past"] = [p + "ra", p + "ras", p + "ra", p[:-1] + p[-1].translate(ACUTE) + "ramos", p + "ran"]
    out["cmd"] = [s.get("cmd") or out["pres"][2]]
    out["done"] = [done]
    st = weak if k == "ir" and sc else stem
    out["ing"] = [{"ir": "yendo", "oír": "oyendo", "reír": "riendo", "sonreír": "sonriendo", "poder": "pudiendo", "decir": "diciendo", "venir": "viniendo"}.get(v) or (stem + "ando" if k == "ar" else st + ("yendo" if st[-1] in "aeou" and not st.endswith(("gu", "qu")) else "iendo"))]
    return out

# The verbs the trainer drills, most useful first.
TRAIN = """ser = to be ; estar = to be (now) ; tener = to have ; hacer = to do, make ; ir = to go ; poder = to be able ; decir = to say ; ver = to see ; querer = to want ; saber = to know a fact
dar = to give ; venir = to come ; llegar = to arrive ; pasar = to pass, happen ; deber = to have to ; poner = to put ; creer = to believe ; hablar = to speak ; llevar = to carry, wear ; dejar = to leave, let
encontrar = to find ; pensar = to think ; volver = to return ; conocer = to know someone ; vivir = to live ; sentir = to feel ; tomar = to take, drink ; mirar = to look ; contar = to tell, count ; empezar = to begin
esperar = to wait, hope ; buscar = to look for ; entrar = to go in ; trabajar = to work ; escribir = to write ; perder = to lose ; entender = to understand ; pedir = to ask for ; recordar = to remember ; terminar = to finish
comer = to eat ; beber = to drink ; dormir = to sleep ; salir = to go out ; jugar = to play ; leer = to read ; oír = to hear ; traer = to bring ; abrir = to open ; cerrar = to close
pagar = to pay ; comprar = to buy ; ayudar = to help ; aprender = to learn ; estudiar = to study ; viajar = to travel ; seguir = to follow, go on ; morir = to die ; caer = to fall ; preferir = to prefer""".replace("\n", " ; ")
TRAIN = [x.strip().split(" = ") for x in TRAIN.split(" ; ")]

if __name__ == "__main__":
    import warnings; warnings.filterwarnings("ignore")
    import mlconjug3
    m, bad, n = mlconjug3.Conjugator("es", model=object()), 0, 0  # known verbs only, no guessing
    MAP = {"pres": ("Indicativo", "presente"), "pret": ("Indicativo", "pretérito perfecto simple"), "impf": ("Indicativo", "pretérito imperfecto"), "fut": ("Indicativo", "futuro"), "cond": ("Condicional", "Condicional"), "subj": ("Subjuntivo", "presente"), "past": ("Subjuntivo", "pretérito imperfecto 1")}
    verbs = sorted({v for v, _ in TRAIN} | set(SPEC))
    for v in verbs:
        try: info, mine = m.conjugate(v).conjug_info, conj(v)
        except AttributeError: print("not in the library:", v); continue
        for t, (mood, name) in MAP.items():
            td = info[mood][f"{mood} {name}"]
            vals = list(td.values()); theirs = [vals[i] for i in (0, 1, 2, 3, 5)]
            for a, b in zip(mine[t], theirs):
                n += 1
                if a != b: bad += 1; print(v, t, "mine:", a, "| library:", b)
    print(n, "forms compared,", bad, "differ")
