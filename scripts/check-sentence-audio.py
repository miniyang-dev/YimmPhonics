# 檢查句子錄音有沒有念錯：用 faster-whisper 把每個音檔轉成文字，跟原句比對。
#
# 用法（WSL）：~/tts/venv/bin/python scripts/check-sentence-audio.py [輸出檔]
#   需要 pip install faster-whisper；第一次執行會下載 small.en 模型。
#   輸出：每個對不上的音檔一行（原句 → 聽到的），最後印總數。
import json, re, subprocess, sys
from pathlib import Path
import numpy as np
from faster_whisper import WhisperModel

root = Path(__file__).resolve().parent.parent
data = json.loads((root / 'src/data/sentences.json').read_text(encoding='utf-8'))
clips = {}
for p in data['patterns']:
    for it in p['items']:
        clips[it['audio']] = it['en']
        if it.get('qAudio'):
            clips[it['qAudio']] = it['q']
            clips[it['aAudio']] = it['a']

NUM = {'0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven',
       '8': 'eight', '9': 'nine', '10': 'ten', '11': 'eleven', '12': 'twelve'}
SAME = {'okay': 'ok', 'mr': 'mister', 'tv': 'tv', 't v': 'tv'}


def norm(s: str) -> str:
    s = s.lower().replace('’', "'")
    # 轉寫常把金額寫成 $3、把 they're 寫成 their、where is 縮成 where's：念的其實一樣，先統一
    s = re.sub(r'\$(\d+)', lambda m: NUM.get(m.group(1), m.group(1)) + (' dollar' if m.group(1) == '1' else ' dollars'), s)
    s = re.sub(r"\b(they're|their)\b", 'theyre', s)
    s = re.sub(r"\bthey are\b", 'theyre', s)
    s = re.sub(r"\bwhere's\b", 'where is', s)
    # 所有格和複數念起來一樣（grandpa's / grandpas）
    s = re.sub(r"(\w)(?:'s|s')(?=\W|$)", r'\1s', s)
    s = re.sub(r"o'clock", 'oclock', s)
    s = re.sub(r"[^a-z0-9' ]+", ' ', s)
    s = s.replace("'", '')
    words = [NUM.get(w, SAME.get(w, w)) for w in s.split()]
    return ' '.join(words)


def load(path: Path):
    # 用 ffmpeg 解碼成 16kHz 單聲道（faster-whisper 內建的 PyAV 版本對不上時也能用）
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', str(path), '-f', 's16le', '-ac', '1', '-ar', '16000', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


model = WhisperModel('small.en', device='cpu', compute_type='int8')
bad = []
for i, (file, text) in enumerate(sorted(clips.items())):
    segs, _ = model.transcribe(load(root / 'public/audio' / file),language='en', beam_size=5,
                               initial_prompt=None, condition_on_previous_text=False)
    heard = ' '.join(s.text.strip() for s in segs).strip()
    if norm(heard).replace(' ', '') != norm(text).replace(' ', ''):
        bad.append({'file': file, 'text': text, 'heard': heard})
        print(f'✗ {text}  →  {heard}', flush=True)
    if (i + 1) % 50 == 0:
        print(f'… {i + 1}/{len(clips)}', flush=True)

out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / 'audio-check.json'
out.write_text(json.dumps(bad, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'{len(clips)} 個音檔，{len(bad)} 個對不上 → {out}')
