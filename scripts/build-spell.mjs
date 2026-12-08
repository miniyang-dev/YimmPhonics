// 補字母的題庫：scripts/spell.txt → src/data/spell.json（格式跟 vocab.json 的主題包一樣）。
// 用法：node scripts/build-spell.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zhuyinOf } from './zhuyin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const outFile = join(here, '..', 'src', 'data', 'spell.json');
const vocab = JSON.parse(readFileSync(join(here, '..', 'src', 'data', 'vocab.json'), 'utf8'));
const have = new Set(vocab.words.map((w) => w[0].toLowerCase()));
const han = (s) => s.replace(/[^\p{Script=Han}]/gu, '');

const packs = [];
const problems = [];
let cur = null;
for (const raw of readFileSync(join(here, 'spell.txt'), 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  if (line.startsWith('@')) {
    const [id, emoji, zh] = line.slice(1).split('|').map((s) => s.trim());
    const zy = zhuyinOf(han(zh));
    if (!zy) problems.push(`${id} 的名稱取不到注音`);
    if (packs.some((p) => p.id === id)) problems.push(`代號 ${id} 重複`);
    cur = { id, emoji, zh, zhuyin: zy ?? '', words: [] };
    packs.push(cur);
    continue;
  }
  for (const pair of line.split(/\s+/)) {
    const [word, zh] = pair.split('=');
    if (!/^[a-z]+$/i.test(word)) problems.push(`${cur.id}: ${word} 只能是一個英文字`);
    if (!/[aeiou]/i.test(word)) problems.push(`${cur.id}: ${word} 沒有母音可以挖`);
    if (zh) {
      const zy = zhuyinOf(han(zh));
      if (!zy) problems.push(`${cur.id}: ${word}=${zh} 取不到注音`);
      cur.words.push([word, zh, zy ?? '']);
    } else {
      if (!have.has(word.toLowerCase())) problems.push(`${cur.id}: ${word} 不在詞庫裡（要寫 ${word}=中文）`);
      cur.words.push(word);
    }
  }
}
for (const p of packs) {
  if (p.words.length < 6 || p.words.length > 10) problems.push(`${p.id} 有 ${p.words.length} 個字（要 6～10 個）`);
  const names = p.words.map((w) => (Array.isArray(w) ? w[0] : w).toLowerCase());
  for (const n of names.filter((n, i) => names.indexOf(n) !== i)) problems.push(`${p.id}: ${n} 重複`);
}
if (problems.length) {
  for (const p of problems) console.log('⚠ ' + p);
  process.exit(1);
}
writeFileSync(outFile, '{\n"packs": [\n' + packs.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n}\n');
console.log(`補字母 ${packs.length} 包、${packs.reduce((n, p) => n + p.words.length, 0)} 個字 → ${outFile}`);
