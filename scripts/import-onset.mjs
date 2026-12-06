// 從「子音＋母音」的錄音（例如念 ba）切出開頭的子音，當作單獨的字母音。
// 用在找不到單獨錄音的塞音：保留從發聲開始算起的一小段，後面的母音淡出切掉。
//
// 目前只有 b：raw-audio/freesound-ipa/b.mp3
//   來源：Freesound「[b] - Voiced bilabial plosive.wav」by ipapronunciations（CC0）
//   https://freesound.org/people/ipapronunciations/sounds/640377/  內容是念 [ba aba]
//
// 用法：node scripts/import-onset.mjs [--report]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MPEGDecoder } from 'mpg123-decoder';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const report = process.argv.includes('--report');
/** 檔名 → 從發聲開始保留幾秒（最後 FADE 秒淡出） */
const JOBS = { b: 0.13 };
const FRAME = 0.005;
const PAD = 0.01;
const FADE_IN = 0.005;
const FADE_OUT = 0.05;

const decoder = new MPEGDecoder();
await decoder.ready;

for (const [name, keep] of Object.entries(JOBS)) {
  await decoder.reset();
  const { channelData, sampleRate } = decoder.decode(readFileSync(join(root, 'raw-audio', 'freesound-ipa', `${name}.mp3`)));
  const n = channelData[0].length;
  const x = new Float32Array(n);
  for (const ch of channelData) for (let i = 0; i < n; i++) x[i] += ch[i] / channelData.length;

  const w = Math.round(sampleRate * FRAME);
  const rms = [];
  for (let i = 0; i + w <= n; i += w) {
    let e = 0;
    for (let j = i; j < i + w; j++) e += x[j] * x[j];
    rms.push(Math.sqrt(e / w));
  }
  const noise = [...rms].sort((a, b) => a - b)[Math.floor(rms.length * 0.2)];
  const peakRms = Math.max(...rms);
  const threshold = Math.max(noise * 3, peakRms * 0.06);
  // 第一段連續 30ms 以上超過門檻的地方就是第一個音節的開頭
  let onset = -1;
  for (let i = 0; i + 6 <= rms.length; i++) {
    if (rms.slice(i, i + 6).every((v) => v > threshold)) {
      onset = i;
      break;
    }
  }
  if (onset < 0) {
    console.warn(`${name}: 找不到聲音，略過`);
    continue;
  }
  const from = Math.max(0, onset * w - Math.round(sampleRate * PAD));
  const to = Math.min(n, from + Math.round(sampleRate * (keep + PAD)));
  const clip = x.slice(from, to);

  let peak = 0;
  for (const v of clip) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(8, 0.88 / peak);
  const fi = Math.round(sampleRate * FADE_IN);
  const fo = Math.round(sampleRate * FADE_OUT);
  const out = Buffer.alloc(44 + clip.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + clip.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(clip.length * 2, 40);
  for (let i = 0; i < clip.length; i++) {
    const edge = Math.min(1, i / fi, (clip.length - 1 - i) / fo);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, clip[i] * gain * edge)) * 32767), 44 + i * 2);
  }
  console.log(
    `${name}.wav: 原長 ${(n / sampleRate).toFixed(2)}s，發聲起點 ${(from / sampleRate).toFixed(2)}s，` +
      `保留 ${(clip.length / sampleRate).toFixed(2)}s，音量 x${gain.toFixed(1)}`,
  );
  if (!report) writeFileSync(join(root, 'public', 'audio', 'letters', `${name}.wav`), out);
}
decoder.free();
