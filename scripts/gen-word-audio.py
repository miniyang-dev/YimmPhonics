"""發音練習字的音檔：用 Kokoro（跟句子同一個聲音）把 src/data/phonics.json 的 words 念成 WAV。

放在 public/audio/words/<字>.wav（檔名跟原本 gen-audio.ps1 做的一樣，程式不用改）。
預設只做還沒有的；加 --force 全部重做（會蓋掉原本的檔案，蓋掉前先確定 git 是乾淨的，要還原就 git checkout）。
加 --check：不產生，用 faster-whisper 聽每個檔案，列出聽起來不像那個字的（單一個字很容易聽錯，只當成「該用耳朵聽的清單」）。

環境跟 gen-sentence-audio.py 一樣（WSL 的 ~/tts/venv）。用法（在專案資料夾）：
  ~/tts/venv/bin/python scripts/gen-word-audio.py [--force | --check]
"""

import json
import os
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

VOICE = 'af_heart'
SPEED = 0.85  # 單一個字念慢一點
# 同一個拼法有兩種念法的字：直接給音標，免得念成另一個意思（tear 眼淚、wind 風）
PHONEMES = {'tear': 'tˈɪɹ', 'wind': 'wˈɪnd'}
MODELS = Path(os.path.expanduser('~/tts/models'))

root = Path(__file__).resolve().parent.parent
# WORD_AUDIO_DIR：檢查別的資料夾（例如拿舊的音檔來比）
out_dir = Path(os.environ.get('WORD_AUDIO_DIR') or root / 'public/audio/words')
words = [w['word'] for w in json.loads((root / 'src/data/phonics.json').read_text(encoding='utf-8'))['words']]

if '--check' in sys.argv:
    from faster_whisper import WhisperModel

    model = WhisperModel('small.en', device='cpu', compute_type='int8')
    bad = 0
    for w in words:
        # 自己讀檔再轉成 16k（這版 faster-whisper 直接開檔會出錯）
        audio, rate = sf.read(out_dir / f'{w}.wav', dtype='float32')
        audio = np.interp(np.arange(0, len(audio), rate / 16000), np.arange(len(audio)), audio).astype('float32')
        segs, _ = model.transcribe(audio, language='en', initial_prompt='One English word.')
        heard = re.sub(r'[^a-z ]', '', ' '.join(s.text for s in segs).lower()).strip()
        # 單一個字常被多聽成「a 什麼」「the 什麼」，這不算錯
        heard = re.sub(r'^(a|an|the) ', '', heard)
        if heard != w:
            bad += 1
            print(f'{w} → {heard or "（沒聽到）"}')
    print(f'{len(words)} 個字，{bad} 個聽起來不一樣')
    sys.exit(0)

from kokoro_onnx import Kokoro

force = '--force' in sys.argv
todo = [w for w in words if force or not (out_dir / f'{w}.wav').exists()]
print(f'{len(words)} 個字，要產生 {len(todo)} 個')
if not todo:
    sys.exit(0)

kokoro = Kokoro(str(MODELS / 'kokoro-v1.0.onnx'), str(MODELS / 'voices-v1.0.bin'))
out_dir.mkdir(parents=True, exist_ok=True)
for i, w in enumerate(todo, 1):
    if w in PHONEMES:
        samples, rate = kokoro.create(PHONEMES[w], voice=VOICE, speed=SPEED, is_phonemes=True)
    else:
        # 寫成一句話（大寫開頭、句點結尾），單一個字才不會念得含糊
        samples, rate = kokoro.create(w.capitalize() + '.', voice=VOICE, speed=SPEED, lang='en-us')
    # 前後留一點空白，開頭的子音才不會被切掉
    pad = np.zeros(int(rate * 0.1), dtype=samples.dtype)
    sf.write(out_dir / f'{w}.wav', np.concatenate([pad, samples, pad]), rate, subtype='PCM_16')
    if i % 20 == 0 or i == len(todo):
        print(f'[{i}/{len(todo)}] {w}')
