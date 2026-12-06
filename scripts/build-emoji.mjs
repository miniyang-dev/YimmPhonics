// 把專案裡用到的表情符號換成同一套圖（Fluent Emoji，Microsoft，MIT 授權），
// 這樣 Windows、iPad、Android 上看到的動物、帽子、圖示都長得一樣（系統內建的表情符號每家畫得不同）。
//
// 用法：node scripts/build-emoji.mjs
//   掃 src/ 裡所有出現過的表情符號 → public/emoji/<碼位>.svg，清單寫到 src/data/emoji-list.json。
//   加了新的表情符號（商店新東西、單字的圖、主題包的圖）之後要重跑一次；沒重跑也不會壞，只是那個符號會用系統的字型畫。
// 圖的來源是 devDependency @iconify-json/fluent-emoji（彩色版），名稱對照用 unicode-emoji-json。
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const require = createRequire(import.meta.url);
const byEmoji = require('unicode-emoji-json/data-by-emoji.json');
const set = JSON.parse(readFileSync(join(root, 'node_modules/@iconify-json/fluent-emoji/icons.json'), 'utf8'));

// Unicode 的名稱和 Fluent 的檔名對不上的
const ALIAS = { 'enraged-face': 'pouting-face', 'smiling-face-with-open-hands': 'hugging-face' };
const EMOJI =
  /(?:\p{Regional_Indicator}{2}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*)/gu;
/** 跟 src/Emoji.tsx 的 emojiKey 要一樣：各碼位的十六進位用 - 接起來，不含 fe0f */
const keyOf = (e) =>
  [...e]
    .map((c) => c.codePointAt(0).toString(16))
    .filter((c) => c !== 'fe0f')
    .join('-');

const used = new Set();
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|json)$/.test(f) && !/^(photo-|emoji-list)/.test(f)) for (const e of readFileSync(p, 'utf8').match(EMOJI) ?? []) used.add(e);
  }
};
walk(join(root, 'src'));

const outDir = join(root, 'public', 'emoji');
mkdirSync(outDir, { recursive: true });
// 只清這個資料夾裡自己產生的 svg
for (const f of readdirSync(outDir)) if (f.endsWith('.svg')) rmSync(join(outDir, f));

const keys = [];
const missing = [];
let bytes = 0;
for (const e of used) {
  const data = byEmoji[e] ?? byEmoji[e.replace(/️/g, '')] ?? byEmoji[e + '️'];
  if (!data) continue; // ★、▶ 這類不是表情符號的字
  let name = data.slug.replace(/_s_/g, 's_').replace(/_o_clock/g, '_oclock').replace(/_/g, '-');
  name = ALIAS[name] ?? name;
  const icon = set.icons[name] ?? set.icons[set.aliases?.[name]?.parent];
  if (!icon) {
    missing.push(`${e} (${name})`);
    continue;
  }
  const w = icon.width ?? set.width ?? 32;
  const h = icon.height ?? set.height ?? 32;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${icon.body}</svg>`;
  writeFileSync(join(outDir, keyOf(e) + '.svg'), svg);
  bytes += svg.length;
  keys.push(keyOf(e));
}
keys.sort();
writeFileSync(join(root, 'src', 'data', 'emoji-list.json'), JSON.stringify(keys) + '\n');
console.log(`寫到 ${outDir}：${keys.length} 張圖，共 ${(bytes / 1024 / 1024).toFixed(1)} MB`);
if (missing.length) console.log(`這套圖沒有的（畫面上會用系統字型畫）：${missing.join('、')}`);
