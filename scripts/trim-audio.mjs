// 裁掉 public/audio 底下 wav 檔前後的靜音並把音量拉到一致（16-bit PCM mono）。
// gen-audio.ps1 產生的檔案前後各有約半秒靜音，不裁的話連續念 s-a-t 會拖很久。
// 用法：node scripts/trim-audio.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'public', 'audio');
const THRESHOLD = 200; // 低於這個振幅當作靜音
const PAD = 0.03; // 前後各留 30ms，避免爆音

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.wav') ? [p] : [];
  });
}

for (const file of walk(root)) {
  const buf = readFileSync(file);
  const rate = buf.readUInt32LE(24);
  const dataAt = buf.indexOf('data') + 8;
  const n = (buf.length - dataAt) >> 1;
  const s = new Int16Array(n);
  for (let i = 0; i < n; i++) s[i] = buf.readInt16LE(dataAt + i * 2);

  let first = 0;
  let last = n - 1;
  let peak = 1;
  while (first < n && Math.abs(s[first]) < THRESHOLD) first++;
  while (last > first && Math.abs(s[last]) < THRESHOLD) last--;
  for (let i = first; i <= last; i++) peak = Math.max(peak, Math.abs(s[i]));
  if (first >= last) {
    console.warn('全是靜音，略過：', file);
    continue;
  }
  const pad = Math.round(rate * PAD);
  const from = Math.max(0, first - pad);
  const to = Math.min(n, last + pad + 1);
  const gain = Math.min(8, 29000 / peak);

  const out = Buffer.alloc(44 + (to - from) * 2);
  // 重寫標準 44 bytes 檔頭（SAPI 的 fmt 區塊是 18 bytes，不能直接照抄）
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + (to - from) * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(1, 22); // mono
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE((to - from) * 2, 40);
  for (let i = from; i < to; i++) out.writeInt16LE(Math.round(s[i] * gain), 44 + (i - from) * 2);
  writeFileSync(file, out);
  console.log(`${((to - from) / rate).toFixed(2)}s  x${gain.toFixed(1)}  ${file.slice(root.length + 1)}`);
}
