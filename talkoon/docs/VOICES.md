# Voices

All voices are computer-generated, and the app says so on the You screen. Keep that notice: the voice model's licence asks for it.

| Languages | Model | Licence |
|---|---|---|
| All except Mandarin | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) | OpenRAIL-M: free for commercial use, with a list of forbidden uses such as impersonating people |
| Mandarin | [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M) | Apache 2.0 |

## Making them again after changing the course

This needs Python with `supertonic`, `kokoro-onnx`, `misaki[zh]`, `scipy` and `lameenc`, and the two models downloaded into one folder (`st/` for Supertonic, `models/kokoro.onnx` and `models/voices.bin` for Kokoro).

```
python scripts/build_content.py
python scripts/build_road.py
python scripts/make_audio.py gen MODELS_FOLDER CACHE_FOLDER es,fr,es-road,en-road
python scripts/make_audio.py pack CACHE_FOLDER
```

Only clips whose text changed are made again.
