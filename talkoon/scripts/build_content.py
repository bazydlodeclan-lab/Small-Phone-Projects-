"""Turns the plain-text course files in content/ into the JSON the app loads.

Run:  python scripts/build_content.py
Needs: pip install pypinyin pykakasi
"""
import json, re, sys, unicodedata
from pathlib import Path
from pypinyin import lazy_pinyin, Style
import pykakasi

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "content", ROOT / "public" / "content"
LANGS = ["en", "es", "fr", "de", "it", "pt", "ja", "ko", "zh", "ar", "hi"]
PUNCT = "¿¡?!.,;:。、，？！；：…\"“”«»()।؟،؛"

# ---------- pronunciation guides ----------
kks = pykakasi.kakasi()
# Readings the converter gets wrong for these sentences.
JA_FIX = {"年をとった": "としをとった", "ご飯": "ごはん", "朝ご飯": "あさごはん", "晩ご飯": "ばんごはん", "昼ご飯": "ひるごはん", "小さい": "ちいさい", "瓶": "びん", "怒った": "おこった", "怒らないで": "おこらないで", "開ける": "あける", "石けん": "せっけん", "日本": "にほん",
          "私": "わたし", "私たち": "わたしたち", "何": "なに", "何番": "なんばん", "何人": "なんにん", "二人": "ふたり", "一人": "ひとり",
          "今日": "きょう", "明日": "あした", "昨日": "きのう", "三冊": "さんさつ", "二匹": "にひき", "五人": "ごにん", "八人": "はちにん",
          "三人": "さんにん", "二つ": "ふたつ", "二泊": "にはく", "五分": "ごふん", "七日": "なのか", "一日": "いちにち", "二回": "にかい",
          "一本": "いっぽん", "一番": "いちばん", "五番": "ごばん", "二名様": "にめいさま", "母": "はは", "父": "ちち", "兄": "あに", "妹": "いもうと",
          "方": "ほう", "号室": "ごうしつ", "辛い": "からい", "辛く": "からく", "町": "まち", "その": "その", "後": "あと", "年": "とし",
          "二十": "にじゅう", "十": "じゅう", "四十": "よんじゅう", "九十": "きゅうじゅう", "三十": "さんじゅう", "百": "ひゃく", "千": "せん",
          "一": "いち", "二": "に", "三": "さん", "四": "よん", "五": "ご", "六": "ろく", "七": "なな", "八": "はち", "九": "きゅう",
          "十一": "じゅういち", "十二": "じゅうに", "五十": "ごじゅう", "行きたかった": "いきたかった", "行って": "いって", "行きます": "いきます",
          "行く": "いく", "行きたい": "いきたい", "上": "うえ", "下": "した", "中": "なか", "前": "まえ", "角": "かど", "歳": "さい", "来て": "きて",
          "お腹": "おなか", "開きます": "あきます", "開けて": "あけて", "遅い": "おそい", "山": "やま", "川": "かわ", "木": "き", "花": "はな",
          "足先": "あしさき", "皿": "さら", "口": "くち", "心": "こころ", "描く": "かく", "音楽": "おんがく", "毎朝": "まいあさ", "寒くて": "さむくて",
          "お客さん": "おきゃくさん", "患者さん": "かんじゃさん", "家": "いえ", "女の人": "おんなのひと", "男の人": "おとこのひと", "空": "そら",
          "お手洗い": "おてあらい", "一緒に": "いっしょに", "日曜日": "にちようび", "来ました": "きました", "来ます": "きます", "夫": "おっと", "妻": "つま",
          "他": "ほか", "何か": "なにか", "本": "ほん", "日": "ひ", "分": "ふん", "月": "つき", "時": "じ", "週": "しゅう", "今夜": "こんや", "店員": "てんいん"}
# A counter changes how the number before it is read.
JA_PAIR = {("四", "時"): "よ", ("七", "時"): "しち", ("九", "時"): "く", ("何", "時"): "なん", ("何", "歳"): "なん", ("何", "です"): "なん",
           ("十", "歳"): "じゅっ", ("二十", "歳"): "にじゅっ", ("八", "時間"): "はち", ("その", "後"): "その"}
JA_SEQ = {("後", "は？"): "あと"}

def ja_kana(tok, nxt=""):
    core = tok.strip(PUNCT)
    clean_next = nxt.strip(PUNCT)
    if (core, clean_next) in JA_PAIR: k = JA_PAIR[(core, clean_next)]
    elif core in JA_FIX: k = JA_FIX[core]
    else: k = "".join(x["hira"] if re.search(r"[一-龯々]", x["orig"]) else x["orig"] for x in kks.convert(core))
    return tok.replace(core, k) if core else tok

def ja_romaji(tok_kana):
    core = tok_kana.strip(PUNCT)
    special = {"としをとった": "toshi o totta", "は": "wa", "を": "o", "へ": "e", "こんにちは": "konnichiwa", "こんばんは": "konbanwa", "ではありません": "dewa arimasen"}
    if core in special: r = special[core]
    else: r = "".join(x["hepburn"] for x in kks.convert(core)) if core else ""
    return r

CHO = "g kk n d tt r m b pp s ss _ j jj ch k t p h".split()
JUNG = "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split()
JONG = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"]
LINK = {1: ("", "g"), 2: ("", "kk"), 4: ("", "n"), 5: ("n", "j"), 6: ("", "n"), 7: ("", "d"), 8: ("", "r"), 9: ("l", "g"), 15: ("", "r"), 16: ("", "m"), 17: ("", "b"),
        18: ("p", "s"), 19: ("", "s"), 20: ("", "ss"), 22: ("", "j"), 23: ("", "ch"), 24: ("", "k"), 25: ("", "t"), 26: ("", "p"), 27: ("", "")}
NASAL = {"k": "ng", "t": "n", "p": "m"}
def ko_roman(text):
    out, prev = [], None
    chars = list(text)
    for i, c in enumerate(chars):
        o = ord(c) - 0xAC00
        if not 0 <= o < 11172:
            if c not in PUNCT: out.append(c)
            prev = None
            continue
        a, b, t = o // 588, (o % 588) // 28, o % 28
        onset = "" if CHO[a] == "_" else CHO[a]
        if prev: onset = prev + ("" if CHO[a] == "_" else onset)
        prev = None
        nx = ord(chars[i + 1]) - 0xAC00 if i + 1 < len(chars) else -1
        coda = JONG[t]
        if t and 0 <= nx < 11172:
            na = CHO[nx // 588]
            if na == "_" and t in LINK: coda, prev = LINK[t][0], LINK[t][1]
            elif na in ("n", "m") and coda in NASAL: coda = NASAL[coda]
        out.append(onset + JUNG[b] + coda)
    return "".join(out)

AR = dict(zip("ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإؤئىةآپ", ["ā", "b", "t", "th", "j", "ḥ", "kh", "d", "dh", "r", "z", "s", "sh", "ṣ", "ḍ", "ṭ", "ẓ", "ʿ", "gh", "f", "q", "k", "l", "m", "n", "h", "w", "y", "ʾ", "ʾ", "ʾ", "ʾ", "ʾ", "ā", "a", "ʾā", "p"]))
AR["ـ"] = ""
AR_V = {"َ": "a", "ِ": "i", "ُ": "u", "ً": "an", "ٌ": "un", "ٍ": "in"}
AR_SHORT, AR_LONG = {"و": "u", "ي": "i"}, {"و": "ū", "ي": "ī"}
AR_FIX = {"لِيو": "liyo", "مِيا": "miyā", "آنا": "ānā", "كْريم": "krīm", "يورو": "yūrō"}
SUN = "تثدذرزسشصضطظلن"
def ar_roman(word):
    w = "".join(c for c in word if c not in PUNCT)
    if w in AR_FIX: return AR_FIX[w]
    w = re.sub("([ً-ِ])ّ", r"ّ\1", w)  # doubling mark first, then the vowel
    out, i, start = "", 0, True
    bare = re.sub("[ً-ْ]", "", w)
    if re.match("[بوف]ال..", bare):  # a one-letter word stuck to "the": bil-, wal-, fal-
        return AR[w[0]] + AR_V.get(w[1], "") + ar_roman(w[2:] if w[1] in AR_V else w[1:])[1:]
    if bare.startswith("ال") and len(bare) > 3:
        j = 2 + (1 if len(w) > 2 and w[2] in "ًٌٍَُِّْ" else 0)
        n = w[j]
        out = "a" + (AR[n] if n in SUN else "l") + "-"
        w = w[j:]
        if len(w) > 1 and w[1] == "ّ": w = w[0] + w[2:]
    while i < len(w):
        c = w[i]
        nxt = w[i + 1] if i + 1 < len(w) else ""
        if c in AR_V: out += AR_V[c]
        elif c == "ّ":
            pass
        elif c == "ْ": pass
        elif c == "ا" and i and w[i - 1] == "ً": pass
        elif c == "ا" and start: out += "" if nxt in AR_V else "i"
        elif c in "اى": out = out[:-1] + "ā" if out.endswith("a") else out + ("" if start and nxt in AR_V else "ā")
        elif c in "وي" and not start and nxt not in AR_V and nxt not in ("ّ", "ْ", "ا", "ى", "ة") and (out[-1:] == AR_SHORT[c] or w[i - 1] not in "َُِّْاويى"):
            out = (out[:-1] if out[-1:] == AR_SHORT[c] else out) + AR_LONG[c]
        elif c == "ة":
            if not out.endswith("a"): out += "a"
            if nxt in AR_V: out += "t"
        elif c in "أإ" and start: pass
        elif c in "أإ" and not start: out += "ʾ"
        else:
            r = AR.get(c, c)
            out += r * (2 if nxt == "ّ" else 1)
        start = False
        i += 1
    return out

HC = dict(zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह", "k kh g gh ṅ ch chh j jh ñ ṭ ṭh ḍ ḍh ṇ t th d dh n p ph b bh m y r l v sh sh s h".split()))
HV = {"अ": "a", "आ": "ā", "इ": "i", "ई": "ī", "उ": "u", "ऊ": "ū", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "ŏ", "ऋ": "ri"}
HM = {"ा": "ā", "ि": "i", "ी": "ī", "ु": "u", "ू": "ū", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "ŏ", "ृ": "ri", "ॅ": "e"}
NUKTA = {"k": "q", "kh": "kh", "g": "gh", "j": "z", "ḍ": "ṛ", "ḍh": "ṛh", "ph": "f"}
def hi_roman(word):
    word = unicodedata.normalize("NFD", word)
    syl = []  # [consonant, vowel, nasal]
    for c in word:
        if c in HC: syl.append([HC[c], "a*", ""])
        elif c == "़" and syl: syl[-1][0] = NUKTA.get(syl[-1][0], syl[-1][0])
        elif c in HM and syl: syl[-1][1] = HM[c]
        elif c == "्" and syl: syl[-1][1] = ""
        elif c in HV: syl.append(["", HV[c], ""])
        elif c in "ंँ" and syl: syl[-1][2] = "n" if c == "ं" else "̃"
        elif c == "-": syl.append(["-", "", ""])
    n = len(syl)
    # Drop the unspoken "a": at the end of a word, and between two spoken vowels.
    for i in range(n - 1, 0, -1):
        if syl[i][1] != "a*" or syl[i][2]: continue
        if i == n - 1 or syl[i + 1][0] == "-":
            if syl[i - 1][1] != "": syl[i][1] = ""
            elif syl[i][0] not in ("y", "r", "v"): syl[i][1] = ""
        elif syl[i - 1][1] and syl[i + 1][1] not in ("", "a*") and i > 0: syl[i][1] = ""
        elif syl[i - 1][1] and syl[i + 1][1] == "a*" and i + 1 < n - 1: syl[i][1] = ""
    def tail(v, nz): return "n" if nz and v in ("ai", "au", "e", "o", "ī") else nz
    return unicodedata.normalize("NFC", "".join(c + v.replace("*", "") + tail(v, nz) for c, v, nz in syl))

ZH_FIX = {"里奥": "Lǐ'ào", "一点儿": "yìdiǎnr", "哪儿": "nǎr", "女儿": "nǚ'ér", "西安": "Xī'ān", "认识": "rènshi", "漂亮": "piàoliang", "名字": "míngzi", "先生": "xiānsheng", "学生": "xuésheng", "便宜": "piányi", "晚上": "wǎnshang", "早上": "zǎoshang", "早上好": "zǎoshang hǎo", "晚上好": "wǎnshang hǎo", "什么时候": "shénme shíhou", "有时候": "yǒu shíhou", "衣服": "yīfu", "觉得": "juéde", "知道": "zhīdào", "公共汽车": "gōnggòng qìchē"}
def roman(lang, toks):
    """One pronunciation string per token, or None for languages that use the Latin alphabet."""
    if lang == "ja": return [ja_romaji(ja_kana(t, toks[i + 1] if i + 1 < len(toks) else "")) for i, t in enumerate(toks)]
    if lang == "zh": return [ZH_FIX.get(t.strip(PUNCT)) or "".join(lazy_pinyin(t.strip(PUNCT), style=Style.TONE)) for t in toks]
    if lang == "ko": return [ko_roman(t) for t in toks]
    if lang == "ar": return [ar_roman(t) for t in toks]
    if lang == "hi": return [hi_roman(t.strip(PUNCT)) for t in toks]
    return None

# ---------- text helpers ----------
SPACELESS = {"ja", "zh"}
def shown(lang, s):
    return s.replace(" ", "") if lang in SPACELESS else s.strip()

def strip_marks(s):
    s = re.sub("[ً-ْـ]", "", s)
    return s

def core(lang, tok):
    t = tok.strip(PUNCT + "'’").lower()
    if lang == "ar": t = re.sub("^(ال|وال|لل|بال)", "", strip_marks(t))
    if lang in ("fr", "it"): t = re.split("['’]", t)[-1]
    return t

ARTICLES = {"es": "el la los las", "fr": "le la les", "de": "der die das", "it": "il lo la i gli le", "pt": "o a os as"}
def base_word(lang, w):
    parts = w.lower().split()
    if lang in ARTICLES and len(parts) > 1 and parts[0] in ARTICLES[lang].split(): parts = parts[1:]
    if lang == "en" and parts[0] == "to" and len(parts) > 1: parts = parts[1:]
    return " ".join(parts)

def same_word(lang, tok, w):
    """Is this sentence token the (possibly inflected) course word? Kept strict: a missing link is better than a wrong one."""
    if tok == w: return True
    if lang == "ko":
        stem = w[:-1] if w.endswith("다") and len(w) > 2 else w
        return tok.startswith(stem) and len(tok) - len(stem) <= 3 and (len(stem) > 1)
    if lang == "ja": return bool(re.match("[一-龯]", w)) and w[-1] in "るくむぶすうつい" and tok.startswith(w[:-1]) and len(tok) <= len(w) + 4
    if lang == "zh": return False
    if lang == "ar": return False
    if lang == "hi": return w.endswith("ना") and len(w) > 4 and tok.startswith(w[:-2]) and len(tok) - len(w) <= 2
    if lang == "en": return tok in (w + "s", w + "es", w + "ing", w + "ed")
    if len(w) < 4 or len(tok) < 4: return tok in (w + "s", w + "es", w + "n")
    stem = w[:-2] if w[-2:] in ("ar", "er", "ir", "re", "en") and len(w) > 5 else w[:-1] if w[-1] in "aoe" else w
    return tok.startswith(stem) and len(tok) - len(stem) <= 2

def gender_variants(lang, vs):
    if lang != "hi": return vs
    out = list(vs)
    for v in vs:
        if re.search("मैं|मुझे", v):
            f = re.sub("ता हूँ", "ती हूँ", v); f = re.sub("रहा हूँ", "रही हूँ", f); f = f.replace("हुआ हूँ", "हुई हूँ").replace("लूँगा", "लूँगी").replace("सकता", "सकती").replace("चाहता था", "चाहती थी")
            f = f.replace("थका हुई", "थकी हुई")
            if f not in out: out.append(f)
    return out

# ---------- parse ----------
units, lang_data = [], {l: {"units": {}, "items": {}} for l in LANGS}
errors = []
def add(item_id, cols):
    for l, c in zip(LANGS, cols):
        vs = [v.strip() for v in c.split("~") if v.strip()]
        if not vs: errors.append(f"{item_id} {l}: empty")
        vs = gender_variants(l, vs)
        toks = vs[0].split()
        e = {"v": [shown(l, v) for v in vs]}
        if l in SPACELESS and len(toks) > 1: e["t"] = toks
        r = roman(l, toks)
        if r: e["r"] = r
        lang_data[l]["items"][item_id] = e

for f in sorted((SRC / "units").glob("*.txt")):
    u, n = None, {"W": 0, "S": 0, "D": 0}
    for line in f.read_text("utf8").splitlines():
        c = line.split("|")
        k = c[0]
        if k == "#": u = {"id": c[1], "e": c[2], "tags": c[3].split(","), "level": int(c[4]), "words": [], "extra": [], "sents": [], "lines": []}; units.append(u)
        elif k in "TGD":
            key = {"T": "t", "G": "g", "D": "d"}[k]
            for l, x in zip(LANGS, c[1:]): lang_data[l]["units"].setdefault(u["id"], {})[key] = shown(l, x)
        elif k == "W":
            n["W"] += 1; i = f"{u['id']}.w{n['W']}"; u["words"].append([i, c[1]]); add(i, c[2:])
        elif k == "S": n["S"] += 1; i = f"{u['id']}.s{n['S']}"; u["sents"].append(i); add(i, c[1:])
        elif k in "AB": n["D"] += 1; i = f"{u['id']}.d{n['D']}"; u["lines"].append([i, k]); add(i, c[1:])
        elif k in "+-":
            for l, x in zip(LANGS, c[1:]): lang_data[l]["units"][u["id"]]["yes" if k == "+" else "no"] = shown(l, x)
by = {u["id"]: u for u in units}
u = None
for line in (SRC / "extra.txt").read_text("utf8").splitlines():
    if line.startswith("@"): u, n = by[line[1:]], 0
    elif line: n += 1; c = line.split("|"); i = f"{u['id']}.x{n}"; u["extra"].append([i, c[1]]); add(i, c[2:])

# Grammar
def drill(line):
    q, a, w, *rest = [x.strip() for x in line[1:].split("|")]
    return {"q": q, "a": a, "w": w.split(","), **({"m": rest[0]} if rest else {})}
for l in LANGS:
    notes, cur = [], None
    for line in (SRC / "grammar" / f"{l}.txt").read_text("utf8").splitlines():
        if line.startswith("#") or not line: continue
        if line[0] == "@":
            p = line[1:].split("|"); cur = {"id": p[0], "unit": p[1], "ex": [], "drills": []}; notes.append(cur)
            assert p[1] in by, p
            if l != "en": cur["t"] = {"en": p[2]}; cur["x"] = {"en": ""}
        elif line[0] == ">": cur["ex"].append([x.strip() for x in line[1:].split("|")])
        elif line[0] == "?":
            d = drill(line)
            if d["q"].count("___") != 1 or d["a"] in d["w"] or len(d["w"]) != 2: errors.append(f"{l} {cur['id']}: {line}")
            cur["drills"].append(d)
        elif l == "en": p = line.split("|"); cur[p[0]] = dict(zip(LANGS[1:], p[1:]))
        else: cur["x"]["en"] = (cur["x"]["en"] + " " + line).strip()
    for note in notes:
        for e in note["ex"]:
            r = roman(l, e[0].split())
            e[0] = shown(l, e[0])
            if r: e.append(" ".join(r))
        for d in note["drills"]:
            r = roman(l, d["q"].replace("___", " ").split())
            for key in ("q", "a"): d[key] = shown(l, d[key])
            d["w"] = [shown(l, x) for x in d["w"]]
            if r: d["r"] = " ".join(r)
    lang_data[l]["grammar"] = notes

# Writing systems
cur = None
for line in (SRC / "scripts.txt").read_text("utf8").splitlines():
    if line.startswith("#") or not line: continue
    c = line.split("|")
    if c[0][0] == "@": cur = {"t": c[1], "n": c[2], "c": []}; lang_data[c[0][1:]].setdefault("script", []).append(cur)
    else: cur["c"].append(c[:3])

# Link sentence tokens to course words, so learners can tap a word and the coach knows which words a sentence practises.
stats = {}
for l in LANGS:
    items = lang_data[l]["items"]
    words = [(i, [base_word(l, v) for v in items[i]["v"]]) for u in units for i, _ in u["words"] + u["extra"]]
    total = hit = 0
    for i, e in items.items():
        if re.search(r"\.[wx]\d", i): continue
        toks = e.get("t") or e["v"][0].split()
        links = []
        for ti, t in enumerate(toks):
            c = core(l, t)
            if not c: continue
            total += 1
            best = None
            for wid, vs in words:
                vs2 = [strip_marks(v) if l == "ar" else v for v in vs]
                if c in vs2: best = wid; break
                if best is None and any(" " not in v and same_word(l, c, v) for v in vs2): best = wid
            if best: links.append([ti, best]); hit += 1
        if links: e["k"] = links
    stats[l] = f"{hit}/{total}"

if errors: print("\n".join(errors)); sys.exit(1)
OUT.mkdir(parents=True, exist_ok=True)
dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
(OUT / "course.json").write_text(dump({"units": units}), "utf8")
for l in LANGS: (OUT / f"{l}.json").write_text(dump(lang_data[l]), "utf8")
print(len(units), "units;", sum(len(u["words"]) + len(u["extra"]) for u in units), "words; links", stats)
