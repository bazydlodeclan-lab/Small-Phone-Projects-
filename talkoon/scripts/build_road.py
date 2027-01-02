"""Turns content/road/*.txt, the full path from zero to fluent in Spanish, into public/content/es-road.json.
Run after build_content.py:  python scripts/build_road.py
"""
import json, re, sys, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from verbs_es import TRAIN, conj

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "content" / "road", ROOT / "public" / "content"
PUNCT = "¿¡?!.,;:…\"“”«»()—–'’"
errors, units, b, t, road = [], [], {"units": {}, "items": {}}, {"units": {}, "items": {}, "grammar": []}, {}
def err(*a): errors.append(" ".join(map(str, a)))
def pair(s, where):
    p = [x.strip() for x in s.split(" = ")]
    if len(p) != 2 or not all(p): err(where, "needs 'Spanish = English':", s); return ["?", "?"]
    return p
def add(i, es, en):
    if i in t["items"]: err("twice:", i)
    t["items"][i] = {"v": [x.strip() for x in es.split("~")]}
    b["items"][i] = {"v": [x.strip() for x in en.split("~")]}
    return i

old = json.loads((OUT / "course.json").read_text("utf8"))["units"]
old_es = json.loads((OUT / "es.json").read_text("utf8"))["items"]
by_id = {u["id"]: u for u in old}

for stage in range(1, 5):
    u = r = None
    for line in (SRC / f"{stage}.txt").read_text("utf8").splitlines():
        if not line.strip(): continue
        k, rest = line[0], line[1:].strip()
        if k in "#%":
            if k == "#":
                uid, emo, title, goal = [x.strip() for x in rest.split("|")]
                if uid in by_id: err("topic id used twice:", uid)
                u = by_id[uid] = {"id": uid, "e": emo, "tags": [], "level": stage + 3, "words": [], "extra": [], "sents": [], "lines": []}
                units.append(u); b["units"][uid] = {"t": title, "g": goal}; t["units"][uid] = {"t": title, "g": goal}
            else:
                u = by_id.get(rest)
                if not u: err("no such topic", rest); continue
            uid, r = u["id"], {"stage": stage, "title": [], "story": [], "qs": [], "chat": {}, "say": "", "task": ""}; road[uid] = r
        elif k == "W":
            for w in rest.split(" ; "): es, en = pair(w, uid); u["words"].append([add(f"{uid}.w{len(u['words']) + 1}", es, en), ""])
        elif k == "S": es, en = pair(rest, uid); u["sents"].append(add(f"{uid}.s{len(u['sents']) + 1}", es, en))
        elif k == "D": b["units"][uid]["d"] = t["units"][uid]["d"] = rest
        elif k in "AB": es, en = pair(rest, uid); u["lines"].append([add(f"{uid}.d{len(u['lines']) + 1}", es, en), k])
        elif k in "+-": b["units"][uid]["yes" if k == "+" else "no"] = t["units"][uid]["yes" if k == "+" else "no"] = rest
        elif k == "R": r["title"] = pair(rest, uid)
        elif k == "P": es, en = pair(rest, uid); r["story"].append(add(f"{uid}.p{len(r['story']) + 1}", es, en))
        elif k == "Q":
            q = [x.strip() for x in rest.split(" = ")]
            if len(q) != 4 or len(set(q)) != 4: err(uid, "question needs one right and two wrong answers:", rest)
            r["qs"].append({"q": q[0], "a": q[1], "w": q[2:]})
        elif k == "C": r["chat"] = dict(zip("ts", pair(rest, uid)), turns=[], end="")
        elif k == "!": es, en = pair(rest, uid); ts = r["chat"]["turns"]; ts.append({"id": add(f"{uid}.c{len(ts) + 1}", es, en), "re": [], "m": ""})
        elif k == "*":
            keys, es, en = rest.split(" : ", 1)[0], *pair(rest.split(" : ", 1)[1], uid); turn = r["chat"]["turns"][-1]
            keys = ["".join(c for c in unicodedata.normalize("NFD", x.strip()) if not unicodedata.combining(c)) for x in keys.split(",")]
            turn["re"].append([sorted(set(keys)), add(f"{turn['id']}r{len(turn['re']) + 1}", es, en)])
        elif k == "~": es, en = pair(rest, uid); turn = r["chat"]["turns"][-1]; turn["m"] = add(turn["id"] + "m", es, en)
        elif k == ".": es, en = pair(rest, uid); r["chat"]["end"] = add(f"{uid}.c0", es, en)
        elif k == "N": note = {"id": uid if stage > 1 else f"r-{uid}", "unit": uid, "t": {"en": rest}, "x": {"en": ""}, "ex": [], "drills": []}; t["grammar"].append(note)
        elif k == "n": note["x"]["en"] = rest
        elif k == ">": note["ex"].append(pair(rest, uid))
        elif k == "?":
            d = [x.strip() for x in rest.split(" = ")]
            if len(d) != 4: err(uid, "gap line:", rest); continue
            d = {"q": d[0], "a": d[1], "w": [x.strip() for x in d[2].split(",")], "m": d[3]}
            if d["q"].count("___") != 1 or d["a"] in d["w"] or len(set(d["w"])) != 2: err(uid, "gap line:", rest)
            note["drills"].append(d)
        elif k == "K": r["say"] = rest
        elif k == "M": r["task"] = rest
        else: err("unknown line:", line)
    for uid, r in road.items():
        if r["stage"] != stage: continue
        u, c = by_id[uid], r["chat"]
        full = stage > 1
        for bad, why in [(len(r["story"]) < 6, "short story"), (len(r["qs"]) != 2, "questions"), (not r["title"], "story title"), (not c or len(c["turns"]) < (3 if full else 2), "chat turns"), (not c.get("end"), "chat ending"),
                         (any(not x["m"] for x in c.get("turns", [])), "chat example answer"), (not r["say"] or not r["task"], "speaking or task"),
                         (full and len(u["words"]) < 25, "words"), (full and len(u["sents"]) != 8, "sentences"), (full and not 6 <= len(u["lines"]) <= 7, "dialogue"), (full and "no" not in b["units"][uid], "true/false")]:
            if bad: err(uid, "problem with", why)
        g = [n for n in t["grammar"] if n["unit"] == uid]
        if full and (len(g) != 1 or len(g[0]["drills"]) != 4 or not g[0]["ex"] or not g[0]["x"]["en"]): err(uid, "grammar note")
# More common words, so the whole road covers everyday speech.
for line in (SRC / "more.txt").read_text("utf8").splitlines():
    if line.startswith("@"): u = by_id[line[1:].strip()]
    else:
        for w in line.split(" ; "): es, en = pair(w, u["id"]); u["words"].append([add(f"{u['id']}.w{len(u['words']) + 1}", es, en), ""])
# A reply that fits any answer, for questions where keywords can't cover what people say.
turns = {x["id"]: x for r in road.values() for x in r["chat"]["turns"]}
for line in (SRC / "replies.txt").read_text("utf8").splitlines():
    i, rest = line.split(" ", 1); turns[i]["re"].append([["*"], add(f"{i}r9", *pair(rest, i))])
ACKS = [("Entiendo.", "I understand."), ("Ya veo.", "I see."), ("Ajá, sigue.", "Uh-huh, go on.")]
acks = [add(f"ack.{i}", *x) for i, x in enumerate(ACKS)]

# ---------- link story words to course words, including verb forms, so one tap shows the meaning ----------
def base(w):
    p = w.lower().strip(PUNCT).split()
    return " ".join(p[1:] if len(p) > 1 and p[0] in ("el", "la", "los", "las") else p)
def plural(w): return {w + "s", w + "es", w[:-1] + "ces" if w.endswith("z") else w} | {w[:-1] + e for e in ("a", "os", "as") if w.endswith("o")} | ({w[:-2] + "ones"} if w.endswith("ón") else set())
words, exact, loose, phrases = [], {}, {}, {}
order = [*old, *units]
for u in order:
    for i, _ in u["words"] + u["extra"]: words.append((i, base((old_es.get(i) or t["items"].get(i))["v"][0])))
seen = {}
for i, w in words:
    if w in seen and i in t["items"]: err("word taught twice:", w, seen[w], i)
    seen.setdefault(w, i)
    (phrases if " " in w else exact).setdefault(w, i)
# Forms that are far more often another word.
SKIP = set("como para sobre nada cara vino casa cuenta parte era fue fui fuera fueron fueras fuéramos fueran ve vi da di sé sal ten sea ser siento cuento río visto sido una uno caso marcha entre sentido pase ama nade hola bajo baja toca trato dado hecho puesto dicho sienta sientas sientan sientes".split())
for i, w in words:
    if " " in w: continue
    if re.search("(ar|er|ir|ír|arse|erse|irse)$", w) and w not in ("freír", "mujer", "lugar", "ayer", "taller", "bar", "mar", "celular"):
        for fs in conj(w).values():
            for f in fs:
                f = f.split()[-1]
                if f not in SKIP: loose.setdefault(f, i)
    else:
        for f in plural(w): loose.setdefault(f, i)
ENCL = re.compile("(me|te|se|lo|la|le|los|las|les|nos)$")
def bare(w):  # "explícamelo" → "explica"
    out = [w]
    for _ in range(2):
        w2 = ENCL.sub("", w)
        if w2 == w: break
        w = w2; out.append("".join(c for c in unicodedata.normalize("NFD", w) if c != "́").replace("ñ", "ñ"))
    return out
hit = total = 0
for i, e in t["items"].items():
    if re.search(r"\.[wx]\d", i): continue
    toks = [x.strip(PUNCT).lower() for x in e["v"][0].split()]; links = {}
    for w, wid in phrases.items():
        p = w.split()
        for a in range(len(toks) - len(p) + 1):
            if toks[a:a + len(p)] == p: links.update({a + j: wid for j in range(len(p))})
    for a, w in enumerate(toks):
        total += 1
        if a in links or not w: continue
        for v in bare(w):
            x = exact.get(v) or loose.get(v)
            if x and (v == w or len(v) > 3): links[a] = x; break
    hit += len(links)
    if links: e["k"] = [list(x) for x in sorted(links.items())]
if errors: print("\n".join(errors)); sys.exit(1)
verbs = [{"v": v, "en": en, **{k: f for k, f in conj(v).items() if k not in ("done", "ing")}} for v, en in TRAIN]
(OUT / "es-road.json").write_text(json.dumps({"units": units, "b": b, "t": t, "road": road, "acks": acks, "verbs": verbs}, ensure_ascii=False, separators=(",", ":")), "utf8")
n = lambda s: sum(len(u["words"]) for u in order if road[u["id"]]["stage"] == s)
print(len(units), "new topics;", "words per stage", [n(s) for s in range(1, 5)], "; A1 base", sum(len(u["words"]) + len(u["extra"]) for u in old), "; tappable", f"{hit}/{total}", "; file", round((OUT / "es-road.json").stat().st_size / 1e3), "KB")
