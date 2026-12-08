"""句子的音檔：用 Kokoro（開源語音合成，Apache 2.0）把 src/data/sentences.json 用到的句子念成 MP3。

放在 public/audio/sentences/，檔名由 build-sentences.mjs 決定（同一句話共用一個檔案）。
已經有的檔案不會重做；想重做某一句就把那個檔案刪掉再跑。加 --force 全部重做。

環境（在 WSL 裡，第一次要裝）：
  python3 -m venv --without-pip ~/tts/venv && curl -fsSL https://bootstrap.pypa.io/get-pip.py | ~/tts/venv/bin/python
  ~/tts/venv/bin/python -m pip install kokoro-onnx soundfile
  模型放 ~/tts/models/：kokoro-v1.0.onnx、voices-v1.0.bin
  （https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0）
用法（在專案資料夾）：
  ~/tts/venv/bin/python scripts/gen-sentence-audio.py
"""

import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE = 'af_heart'  # 美式英語女聲（Kokoro 評分最高的聲音）
SPEED = 0.9  # 稍微慢一點，小朋友比較聽得清楚
# 用 check-sentence-audio.py 檢查時聽不清楚的句子（例如 cleaned 的 -ed 被吃掉）：念慢一點
SPEED_FOR = {'I cleaned my room.': 0.85, 'Open your book.': 0.85}
MODELS = Path(os.path.expanduser('~/tts/models'))

root = Path(__file__).resolve().parent.parent
data = json.loads((root / 'src/data/sentences.json').read_text(encoding='utf-8'))
force = '--force' in sys.argv

clips: dict[str, str] = {}
for p in data['patterns']:
    for it in p['items']:
        clips[it['audio']] = it['en']
        if 'q' in it:
            clips[it['qAudio']] = it['q']
            clips[it['aAudio']] = it['a']

todo = {f: t for f, t in clips.items() if force or not (root / 'public/audio' / f).exists()}
print(f'{len(clips)} 個音檔，要產生 {len(todo)} 個')
if not todo:
    sys.exit(0)

kokoro = Kokoro(str(MODELS / 'kokoro-v1.0.onnx'), str(MODELS / 'voices-v1.0.bin'))
for i, (file, text) in enumerate(sorted(todo.items()), 1):
    samples, rate = kokoro.create(text, voice=VOICE, speed=SPEED_FOR.get(text, SPEED), lang='en-us')
    # 前後留一點點空白，開頭才不會被切掉
    pad = np.zeros(int(rate * 0.08), dtype=samples.dtype)
    out = root / 'public/audio' / file
    out.parent.mkdir(parents=True, exist_ok=True)
    sf.write(out, np.concatenate([pad, samples, pad]), rate, format='MP3', subtype='MPEG_LAYER_III')
    print(f'[{i}/{len(todo)}] {file}  {text}')
