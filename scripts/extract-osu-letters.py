# 從俄亥俄州立大學（OSU）的互動式 IPA 表 PDF 取出字母音，寫成 public/audio/letters/*.wav。
#
# 來源：https://ielp.ehe.osu.edu/files/2025/09/IPA_English.pdf
#   Audio and graphics created by Philip Neal Whitman for the Intercultural English Language
#   Programs' Spoken English Program at The Ohio State University, 2023.
#   Creative Commons Attribution-NonCommercial（要標示作者、不可商用）。
#
# 音檔是嵌在 PDF 按鈕裡的 PCM（16-bit、big-endian、44.1kHz、mono）。
#
# 重要：這份表的子音是「子音＋母音」錄的（例如 sa、asa；pa、apa），不是單獨的音，
# 不能當 phonics 的字母音（s 的氣音切出來只有約 0.18 秒而且很小聲，也不採用）。
# 所以這裡只取單獨念的母音（短 a、短 i）；子音仍用 gen-audio.ps1 的合成音或真人錄音。
#
# 用法：python -I scripts/extract-osu-letters.py <IPA_English.pdf> [pypdf 所在資料夾] [--report]
import array
import struct
import sys
from pathlib import Path

if len(sys.argv) > 2 and not sys.argv[2].startswith('--'):
    sys.path.insert(0, sys.argv[2])
from pypdf import PdfReader

# 字母 -> (頁碼 0 起算, 該頁第幾個按鈕)。
# 對應方式：用 Phonics 版母音頁的文字座標對按鈕框核對過。
MAP = {
    'a': (3, 8),  # ă（short a, /æ/）
    'i': (3, 17),  # ĭ（short i, /ɪ/）
}
FRAME = 0.005  # 5ms


def segments(samples, rate):
    """回傳有聲音的區段 [(start, end)]（單位：取樣點），間隔小於 25ms 的併在一起"""
    n = int(rate * FRAME)
    rms = []
    for i in range(0, len(samples) - n, n):
        rms.append((sum(v * v for v in samples[i:i + n]) / n) ** 0.5)
    peak = max(rms) or 1
    on = [r > peak * 0.06 for r in rms]
    segs = []
    start = None
    for i, flag in enumerate(on + [False]):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            if segs and (start - segs[-1][1]) * FRAME < 0.025:
                segs[-1] = (segs[-1][0], i)
            else:
                segs.append((start, i))
            start = None
    return [(a * n, b * n) for a, b in segs]


def write_wav(path, samples, rate):
    peak = max(1, max(abs(v) for v in samples))
    gain = min(8.0, 29000 / peak)
    fade = int(rate * 0.008)
    out = array.array('h', (int(v * gain) for v in samples))
    for i in range(min(fade, len(out))):
        out[i] = int(out[i] * i / fade)
        out[-1 - i] = int(out[-1 - i] * i / fade)
    data = out.tobytes()
    header = b'RIFF' + struct.pack('<I', 36 + len(data)) + b'WAVEfmt ' + struct.pack(
        '<IHHIIHH', 16, 1, 1, rate, rate * 2, 2, 16) + b'data' + struct.pack('<I', len(data))
    path.write_bytes(header + data)


def main():
    reader = PdfReader(sys.argv[1])
    report = '--report' in sys.argv
    out_dir = Path(__file__).resolve().parent.parent / 'public' / 'audio' / 'letters'
    for letter, (page, index) in MAP.items():
        sound = reader.pages[page]['/Annots'][index].get_object()['/A']['/Sound']
        rate = int(sound['/R'])
        assert int(sound['/B']) == 16 and str(sound['/E']) == '/Signed' and int(sound.get('/C', 1)) == 1
        samples = array.array('h', sound.get_data())
        samples.byteswap()  # PDF 的 Sound 是 big-endian
        segs = segments(samples, rate)
        desc = ' '.join(f'{a / rate:.2f}-{b / rate:.2f}' for a, b in segs)
        a, b = segs[0]
        pad = int(rate * 0.02)
        clip = samples[max(0, a - pad):min(len(samples), b + pad)]
        print(f'{letter}: total {len(samples) / rate:.2f}s  segments [{desc}]  -> {len(clip) / rate:.2f}s')
        if not report:
            write_wav(out_dir / f'{letter}.wav', clip, rate)


main()
