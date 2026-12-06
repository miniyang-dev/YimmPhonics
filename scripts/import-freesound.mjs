// 把 raw-audio/freesound/*.mp3（Freesound 試聽檔）轉成遊戲用的字母音：
// 解碼 → 混成單聲道 → 只留真正有聲音的那一段 → 淡入淡出 → 音量拉到一致 → public/audio/letters/<字母>.wav
//
// 來源：Freesound「English Phonemes」by margo_heston（CC BY-NC 4.0，不可商用、要標示作者）
//   https://freesound.org/people/margo_heston/packs/12249/
// 檔名就是字母（s.mp3 → s.wav）。要加新的音：把試聽檔放進 raw-audio/freesound/ 再跑一次。
//
// 用法：node scripts/import-freesound.mjs [--report]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MPEGDecoder } from 'mpg123-decoder';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const srcDir = join(root, 'raw-audio', 'freesound');
const outDir = join(root, 'public', 'audio', 'letters');
const report = process.argv.includes('--report');
const FRAME = 0.005; // 5ms
const PAD = 0.015;
const FADE = 0.012;

const decoder = new MPEGDecoder();
await decoder.ready;

for (const file of readdirSync(srcDir).filter((f) => f.endsWith('.mp3')).sort()) {
  await decoder.reset();
  const { channelData, sampleRate } = decoder.decode(readFileSync(join(srcDir, file)));
  const n = channelData[0].length;
  const x = new Float32Array(n);
  for (const ch of channelData) for (let i = 0; i < n; i++) x[i] += ch[i] / channelData.length;

  // 每 5ms 的音量；錄音有底噪，所以門檻用「底噪的 2 倍」和「最大音量的 10%」取大的
  const w = Math.round(sampleRate * FRAME);
  const rms = [];
  for (let i = 0; i + w <= n; i += w) {
    let e = 0;
    for (let j = i; j < i + w; j++) e += x[j] * x[j];
    rms.push(Math.sqrt(e / w));
  }
  const noise = [...rms].sort((a, b) => a - b)[Math.floor(rms.length / 2)];
  const peakRms = Math.max(...rms);
  const threshold = Math.max(noise * 2, peakRms * 0.1);

  // 找出有聲音的區段（間隔小於 80ms 的併在一起），取能量最大的那一段
  const runs = [];
  let start = -1;
  for (let i = 0; i <= rms.length; i++) {
    const on = i < rms.length && rms[i] > threshold;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      const last = runs[runs.length - 1];
      if (last && (start - last[1]) * FRAME < 0.08) last[1] = i;
      else runs.push([start, i]);
      start = -1;
    }
  }
  const energy = ([a, b]) => rms.slice(a, b).reduce((s, v) => s + v * v, 0);
  const best = runs.sort((a, b) => energy(b) - energy(a))[0];
  if (!best) {
    console.warn(`${file}: 找不到聲音，略過`);
    continue;
  }
  const from = Math.max(0, best[0] * w - Math.round(sampleRate * PAD));
  const to = Math.min(n, best[1] * w + Math.round(sampleRate * PAD));
  const clip = x.slice(from, to);

  let peak = 0;
  for (const v of clip) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(8, 0.88 / peak);
  const fade = Math.round(sampleRate * FADE);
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
    const edge = Math.min(1, i / fade, (clip.length - 1 - i) / fade);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, clip[i] * gain * edge)) * 32767), 44 + i * 2);
  }

  const name = file.replace(/\.mp3$/, '.wav');
  const snr = (20 * Math.log10(peakRms / noise)).toFixed(0);
  console.log(
    `${name}: 原長 ${(n / sampleRate).toFixed(2)}s → ${(clip.length / sampleRate).toFixed(2)}s` +
      `（${(from / sampleRate).toFixed(2)}–${(to / sampleRate).toFixed(2)}s），音量 x${gain.toFixed(1)}，訊噪比約 ${snr} dB，區段數 ${runs.length}`,
  );
  if (!report) writeFileSync(join(outDir, name), out);
}
decoder.free();
