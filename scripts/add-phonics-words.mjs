// 一次加一批發音練習字到 src/data/phonics.json（會算注音、檢查拆音，magic e 的字自動補 spell／says）。
// 用法：node scripts/add-phonics-words.mjs <清單檔> [--yes]
//   清單檔一行一個字：單元 | 英文 | 拆成的音（空白隔開，用 phonics.json 裡 letter 的寫法） | 中文 | 圖
//   預設只檢查不寫入，加 --yes 才寫。加完跑 scripts/gen-audio.ps1 產生音檔（已有的不會重做）。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zhuyinOf } from './zhuyin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const file = join(here, '..', 'src', 'data', 'phonics.json');
const [list, ...flags] = process.argv.slice(2);
if (!list) {
  console.log('用法：node scripts/add-phonics-words.mjs <清單檔> [--yes]');
  process.exit(1);
}
const text = readFileSync(file, 'utf8');
const data = JSON.parse(text);
const unitOf = new Map(data.letters.map((l) => [l.letter, l.unit]));
const have = new Set(data.words.map((w) => w.word));
const problems = [];
const lines = [];
for (const raw of readFileSync(list, 'utf8').split('\n')) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [u, word, s, zh, image] = line.split('|').map((x) => x.trim());
  const unit = Number(u);
  const sounds = s.split(/\s+/);
  if (have.has(word)) {
    problems.push(`${word} 已經有了`);
    continue;
  }
  have.add(word);
  for (const x of sounds) {
    if (!unitOf.has(x)) problems.push(`${word}: 沒有 ${x} 這個音`);
    else if (unitOf.get(x) > unit) problems.push(`${word}: ${x} 是第 ${unitOf.get(x)} 單元才教的（這個字放在第 ${unit} 單元）`);
  }
  // magic e：c a_e k → 拼字 c a k e，最後的 e 不發音
  const magic = sounds.findIndex((x) => x.includes('_'));
  const spell = magic < 0 ? null : [...sounds.map((x) => (x.includes('_') ? x[0] : x)), 'e'];
  const letters = (spell ?? sounds).map((x) => (x === 'oo2' ? 'oo' : x)).join('');
  if (letters !== word) problems.push(`${word}: 拆的音拼起來是 ${letters}`);
  const zhuyin = zhuyinOf(zh);
  if (!zhuyin) problems.push(`${word}: ${zh} 取不到注音`);
  const q = (a) => '[' + a.map((x) => JSON.stringify(x)).join(', ') + ']';
  lines.push(
    `    { "word": ${JSON.stringify(word)}, "sounds": ${q(sounds)}, ` +
      (spell ? `"spell": ${q(spell)}, "says": ${q([...sounds, ''])}, ` : '') +
      `"zh": ${JSON.stringify(zh)}, "zhuyin": ${JSON.stringify(zhuyin ?? '')}, "image": ${JSON.stringify(image)}, "unit": ${unit} }`,
  );
}
for (const p of problems) console.log('⚠ ' + p);
console.log(`${lines.length} 個字` + (problems.length ? `，${problems.length} 個問題` : ''));
if (problems.length || !flags.includes('--yes')) {
  console.log(problems.length ? '有問題，沒有寫入。' : '只檢查，沒有寫入（加 --yes 才寫）。');
  process.exit(problems.length ? 1 : 0);
}
// 接在最後一個字後面（words 陣列的結尾是「 }\n  ],\n  "prompts"」）
const end = text.indexOf('\n  ],\n  "prompts"');
if (end < 0) throw new Error('找不到 words 的結尾');
const out = text.slice(0, end) + ',\n' + lines.join(',\n') + text.slice(end);
JSON.parse(out);
writeFileSync(file, out);
console.log('已寫入', file);
