// 句子：把 scripts/sentences.txt（格式寫在那個檔案開頭）轉成 src/data/sentences.json，並加上注音。
//
// 用法：node scripts/build-sentences.mjs
//   之後跑 scripts/gen-sentence-audio.py 產生缺的音檔（public/audio/sentences/），
//   有新的表情符號就再跑 node scripts/build-emoji.mjs。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zhuyinOf } from './zhuyin.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const outFile = join(here, '..', 'src', 'data', 'sentences.json');
const HAN = /\p{Script=Han}/u;
// 單獨成詞時讀音跟字典第一個讀音不同的字（句尾的「了」是語助詞，念輕聲ㄌㄜ）
const WORD_READING = { 了: '˙ㄌㄜ', 得: '˙ㄉㄜ', 咳嗽: 'ㄎㄜˊ ㄙㄡˋ' };

/** 音檔檔名：英文小寫、去掉撇號，其他符號換成 -（同一句話共用同一個檔案） */
const audioOf = (text) =>
  'sentences/' +
  text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') +
  '.mp3';

/** 中文（用空格分詞）→ 畫面上的文字（沒有空格）和注音（只有國字才有一組） */
function chinese(zh) {
  const groups = [];
  for (const word of zh.split(/\s+/).filter(Boolean)) {
    const han = [...word].filter((c) => HAN.test(c)).join('');
    if (!han) continue;
    const zy = WORD_READING[han] ?? zhuyinOf(han);
    if (!zy) throw new Error(`注音轉不出來：${word}`);
    groups.push(zy);
  }
  return { text: zh.replace(/\s+/g, ''), zhuyin: groups.join(' ') };
}

const problems = [];
const patterns = [];
let cur = null;
const lines = readFileSync(join(here, 'sentences.txt'), 'utf8').split(/\r?\n/);
lines.forEach((raw, n) => {
  const line = raw.trim();
  if (!line || line.startsWith('#')) return;
  const where = `第 ${n + 1} 行`;
  if (line.startsWith('@')) {
    const [id, emoji, zh, grade] = line.slice(1).split('|').map((s) => s.trim());
    if (!id || !emoji || !zh || !['1', '2', '3'].includes(grade)) problems.push(`${where}：句型的格式不對`);
    if (patterns.some((p) => p.id === id)) problems.push(`${where}：代號 ${id} 重複`);
    const { text, zhuyin } = chinese(zh);
    cur = { id, emoji, zh: text, zhuyin, grade: Number(grade), items: [] };
    patterns.push(cur);
    return;
  }
  if (!cur) return problems.push(`${where}：句子前面要先有 @ 開頭的句型`);
  if (line.startsWith('~')) {
    const pics = line.slice(1).trim().split(/\s+/);
    if (pics.length < 2) problems.push(`${where}：~ 後面要有至少兩張圖`);
    (cur.apart ??= []).push({ pics, where });
    return;
  }
  const [enRaw, zhRaw, pic] = line.split('|').map((s) => s.trim());
  if (!enRaw || !zhRaw || !pic) return problems.push(`${where}：要有英文、中文、圖三欄`);

  // 選字填空：[答案/錯的/錯的]
  const brackets = [...enRaw.matchAll(/\[([^\]]+)\]/g)];
  let blank;
  if (brackets.length > 1) problems.push(`${where}：一句只能有一個空格`);
  if (brackets.length === 1) {
    const options = brackets[0][1].split('/').map((s) => s.trim());
    if (options.length < 2 || new Set(options).size !== options.length) problems.push(`${where}：空格的選項要至少兩個、不能重複`);
    if (cur.grade === 1) problems.push(`${where}：1-2 年級的句型不放填空`);
    blank = { answer: options[0], options, text: enRaw.replace(brackets[0][0], '___') };
  }
  const en = enRaw.replace(/\[([^\]/]+)[^\]]*\]/, '$1');

  // 問句? 回答.
  const qa = en.match(/^(.+?\?)\s+(.+)$/);
  const item = { en, ...chineseItem(zhRaw), pic, audio: audioOf(en) };
  if (qa) {
    item.q = qa[1];
    item.a = qa[2];
    item.qAudio = audioOf(qa[1]);
    item.aAudio = audioOf(qa[2]);
    // 空格在回答裡：填空題顯示「回答」那一段
    if (blank && blank.text.startsWith(qa[1])) blank.text = blank.text.slice(qa[1].length).trim();
  }
  if (blank) item.blank = blank;
  if (cur.items.some((x) => x.pic === pic)) problems.push(`${where}：同一包裡的圖重複了（${pic}）`);
  if (cur.items.some((x) => x.en === en)) problems.push(`${where}：句子重複了`);
  cur.items.push(item);
});
function chineseItem(zh) {
  const { text, zhuyin } = chinese(zh);
  return { zh: text, zhuyin };
}
// 「~ 圖 圖」：意思太接近的句子，不會一起出現在選項裡
for (const p of patterns) {
  for (const { pics, where } of p.apart ?? []) {
    for (const pic of pics) {
      const it = p.items.find((x) => x.pic === pic);
      if (!it) { problems.push(`${where}：這一包沒有 ${pic} 這張圖`); continue; }
      it.apart = [...new Set([...(it.apart ?? []), ...pics.filter((x) => x !== pic)])];
    }
  }
  delete p.apart;
  for (const it of p.items)
    if (p.items.filter((x) => x !== it && !it.apart?.includes(x.pic)).length < 2)
      problems.push(`${p.id}：${it.en} 扣掉 ~ 之後，選項不夠三個`);
}
for (const p of patterns) if (p.items.length < 3) problems.push(`${p.id}：至少要 3 句（聽句選圖要 3 張圖）`);

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
writeFileSync(outFile, JSON.stringify({ patterns }, null, 1) + '\n');
const items = patterns.flatMap((p) => p.items);
const clips = new Set(items.flatMap((i) => [i.audio, i.qAudio, i.aAudio].filter(Boolean)));
console.log(
  `${patterns.length} 個句型、${items.length} 句（` +
    [1, 2, 3].map((g) => `${g}級 ${patterns.filter((p) => p.grade === g).length} 個`).join('、') +
    `），音檔 ${clips.size} 個 → ${outFile}`,
);
