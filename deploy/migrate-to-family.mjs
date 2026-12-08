// 對外網站改成家庭模式時，把原本那一份共用存檔（<dir>/progress.json）搬成一個家庭。
//
//   node deploy/migrate-to-family.mjs --dir ~/yimmphonics/saves --name 我們家           ← 只印出會做什麼
//   node deploy/migrate-to-family.mjs --dir ~/yimmphonics/saves --name 我們家 --yes     ← 真的搬
//
// 原本的 progress.json 改名成 progress-before-families.json 留著，不會刪掉。
// 已經有家庭用同一個名字就停下來，避免跑兩次搬出兩份。
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
const dir = opt('--dir');
const name = opt('--name');
const site = opt('--site') ?? 'https://phonics.yimmhub.com/';
const yes = args.includes('--yes');
if (!dir || !name) {
  console.error('用法：node deploy/migrate-to-family.mjs --dir <存檔資料夾> --name <家庭名稱> [--yes]');
  process.exit(1);
}

const src = join(dir, 'progress.json');
const regFile = join(dir, 'families.json');
const reg = existsSync(regFile) ? JSON.parse(readFileSync(regFile, 'utf8')) : {};
console.log('存檔資料夾：', dir);
if (Object.values(reg).some((f) => f.name === name)) {
  console.error(`已經有叫「${name}」的家庭，沒有動任何東西。`);
  process.exit(1);
}
if (!existsSync(src)) {
  console.error(`找不到 ${src}，沒有動任何東西。`);
  process.exit(1);
}
const data = JSON.parse(readFileSync(src, 'utf8'));
console.log(`原本的存檔：版號 ${data.rev}，小朋友 ${Object.keys(data.profiles ?? {}).join(' ') || '（沒有）'}`);

const id = randomBytes(16).toString('base64url');
const dest = join(dir, 'families', id);
console.log(`會新增家庭「${name}」，存檔搬到 families/<代碼>/progress.json，原本的檔案改名成 progress-before-families.json`);
if (!yes) {
  console.log('（這次只是預覽，加 --yes 才會真的搬）');
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
copyFileSync(src, join(dest, 'progress.json'));
reg[id] = { name, createdAt: new Date().toISOString() };
writeFileSync(regFile + '.tmp', JSON.stringify(reg, null, 1));
renameSync(regFile + '.tmp', regFile);
renameSync(src, join(dir, 'progress-before-families.json'));
console.log('搬好了。這一家的邀請連結：');
console.log(`  ${site}#f=${id}`);
