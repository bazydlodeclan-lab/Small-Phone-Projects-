"""Creates the recorded voices. Needs the open voice models listed in docs/VOICES.md.

  python scripts/make_audio.py gen  <models_dir> <cache_dir> <lang,lang,...>   (makes missing clips)
  python scripts/make_audio.py pack <cache_dir>                                (bundles clips for the app)
"""
import hashlib, json, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
CONTENT, AUDIO = ROOT / "public" / "content", ROOT / "public" / "audio"
LANGS = ["en", "es", "fr", "de", "it", "pt", "ja", "ko", "zh", "ar", "hi"]

def clips(lang):
    """Every clip as (pack, clip id, voice, speed, text). Voices rotate so learners hear ten different speakers."""
    course = json.loads((CONTENT / "course.json").read_text("utf8"))["units"]
    d = json.loads((CONTENT / f"{lang}.json").read_text("utf8"))
    for n, u in enumerate(course):
        f, m = f"F{n % 5 + 1}", f"M{n % 5 + 1}"
        def text(i): return d["items"][i]["v"][0]
        for j, (i, _) in enumerate(u["words"] + u["extra"]):
            a, b = (f, m) if j % 2 else (m, f)
            yield u["id"], i, a, 0.9, text(i)
            yield u["id"], i + "#2", b, 0.9, text(i)
        for j, i in enumerate(u["sents"]):
            a, b = (f, m) if j % 2 else (m, f)
            yield u["id"], i, a, 0.95, text(i)
            yield u["id"], i + "#2", b, 0.95, text(i)
        for i, who in u["lines"]: yield u["id"], i, f if who == "A" else m, 0.95, text(i)
    for n, g in enumerate(d["grammar"]):
        v = f"{'FM'[n % 2]}{n % 5 + 1}"
        for j, e in enumerate(g["ex"]): yield "grammar", f"g.{g['id']}.e{j}", v, 0.95, e[0]
        for j, q in enumerate(g["drills"]):
            yield "grammar", f"g.{g['id']}.q{j}", v, 0.95, re.sub(r"\s*[(（].*?[)）]", "", q["q"].replace("___", q["a"]))
    for s, group in enumerate(d.get("script", [])):
        for j, c in enumerate(group["c"]):
            yield "script", f"c.{s}.{j}", "F1", 0.85, c[0] + ("َ" if lang == "ar" and c[0] not in "اوية" else "")

def key(lang, voice, speed, text): return hashlib.sha1(f"{lang}|{voice}|{speed}|{text}".encode()).hexdigest()[:20]

def to_mp3(a, sr):
    import numpy as np, lameenc
    from math import gcd
    from scipy.signal import resample_poly
    g = gcd(sr, 22050); a = resample_poly(np.asarray(a, np.float32).squeeze(), 22050 // g, sr // g)
    loud = np.abs(a) > 0.015 * max(1e-6, np.abs(a).max())
    idx = np.nonzero(loud)[0]
    if len(idx) == 0: raise ValueError("silent")
    a = a[max(0, idx[0] - 900): idx[-1] + 2200]
    rms = np.sqrt((a ** 2).mean()); a = a * min(0.1 / rms, 0.95 / np.abs(a).max())
    a = np.concatenate([np.zeros(700, np.float32), a])
    e = lameenc.Encoder(); e.set_bit_rate(32); e.set_in_sample_rate(22050); e.set_channels(1); e.set_quality(3); e.silence()
    return bytes(e.encode((a * 32767).astype("int16").tobytes()) + e.flush())

ZH = {"F1": "zf_xiaoxiao", "F2": "zf_xiaoyi", "F3": "zf_xiaoxiao", "F4": "zf_xiaoyi", "F5": "zf_xiaoxiao", "M1": "zm_yunjian", "M2": "zm_yunxi", "M3": "zm_yunyang", "M4": "zm_yunyang", "M5": "zm_yunjian"}
def zh_sounds(g2p, text):
    """The voice only knows Western punctuation, and needs it to pause and to sound like a question."""
    ph = g2p(text); ph = (ph[0] if isinstance(ph, tuple) else ph).translate(str.maketrans("。？！，：；、", ".?!,:;,"))
    return ph if ph[-1] in ".?!" else ph + "."

def gen(models, cache, langs):
    cache = Path(cache); cache.mkdir(parents=True, exist_ok=True)
    st = zh = None
    for lang in langs:
        made = 0
        for pack, cid, voice, speed, text in clips(lang):
            p = cache / f"{key(lang, voice, speed, text)}.mp3"
            if p.exists(): continue
            if lang == "zh":
                if zh is None:
                    from kokoro_onnx import Kokoro
                    from misaki import zh as mzh
                    zh = Kokoro(f"{models}/models/kokoro.onnx", f"{models}/models/voices.bin"); g2p = mzh.ZHG2P()
                wav, sr = zh.create(zh_sounds(g2p, text), voice=ZH[voice], speed=speed - 0.05, is_phonemes=True)
            else:
                if st is None:
                    from supertonic import TTS
                    st = TTS(model_dir=f"{models}/st", auto_download=False, intra_op_num_threads=2)
                    styles = {v: st.get_voice_style(voice_name=v) for v in [f"{s}{i}" for s in "FM" for i in range(1, 6)]}
                wav, _ = st.synthesize(text, voice_style=styles[voice], lang=lang, speed=speed); sr = 44100
            p.write_bytes(to_mp3(wav, sr)); made += 1
        print(lang, "made", made, flush=True)

def pack(cache):
    total = 0
    for lang in LANGS:
        packs, index = {}, {}
        for name, cid, voice, speed, text in clips(lang):
            b = (Path(cache) / f"{key(lang, voice, speed, text)}.mp3").read_bytes()
            buf = packs.setdefault(name, bytearray()); index[cid] = [name, len(buf), len(b)]; buf += b
        out = AUDIO / lang; out.mkdir(parents=True, exist_ok=True)
        for name, buf in packs.items(): (out / f"{name}.bin").write_bytes(buf); total += len(buf)
        (out / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    print("packed", round(total / 1e6, 1), "MB")

if __name__ == "__main__":
    if sys.argv[1] == "gen": gen(sys.argv[2], sys.argv[3], sys.argv[4].split(","))
    elif sys.argv[1] == "pack": pack(sys.argv[2])
