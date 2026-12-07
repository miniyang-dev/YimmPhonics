// 產生 LOGO：public/logo.svg（選小朋友畫面上的字標）、public/icon.svg（網頁圖示）。
// 字母是自己畫的圓頭單線筆畫，不靠字型：每台裝置（iPad、Windows）看起來都一樣。
//   node scripts/build-logo.mjs
// 主畫面圖示的 PNG（iPad 加到主畫面用）另外用 Edge 把 icon.svg 截圖成 public/apple-touch-icon.png。
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = join(import.meta.dirname, '..', 'public');
const INK = '#23395b';
const C = { coral: '#ff8a65', sun: '#ffc93c', leaf: '#5fcf80', sky: '#46b3f0' };

/** 五角星（i 的點換成星星：答對拿星星） */
function star(cx, cy, r, inner = 0.48) {
  const pts = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * inner : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')}Z`;
}

// ---- 大字 Yimm：基線 y=80，x 高 44，大寫高 18 ----
const m = (x) =>
  `M${x} 44 V80 M${x} 55 C${x} 48 ${x + 5} 44 ${x + 12} 44 C${x + 19} 44 ${x + 24} 48 ${x + 24} 55 V80 ` +
  `M${x + 24} 55 C${x + 24} 48 ${x + 29} 44 ${x + 36} 44 C${x + 43} 44 ${x + 48} 48 ${x + 48} 55 V80`;
const BIG = [
  { d: 'M8 20 L27 50 M46 20 L27 50 V80', color: C.coral },
  { d: 'M68 46 V80', color: C.sun, dot: star(69, 24, 10.5) },
  { d: m(90), color: C.leaf },
  { d: m(158), color: C.sky },
];
const BIG_W = 14;

// ---- 小字 PHONICS：基線 y=124，高 22 ----
const T = 102;
const B = 124;
const SMALL = [
  { w: 16, d: (x) => `M${x} ${B} V${T} H${x + 8} C${x + 13} ${T} ${x + 16} ${T + 3} ${x + 16} ${T + 6.5} C${x + 16} ${T + 10} ${x + 13} ${T + 13} ${x + 8} ${T + 13} H${x}` },
  { w: 16, d: (x) => `M${x} ${T} V${B} M${x + 16} ${T} V${B} M${x} ${T + 11} H${x + 16}` },
  { w: 20, d: (x) => `M${x + 10} ${T} C${x + 16} ${T} ${x + 20} ${T + 5} ${x + 20} ${T + 11} C${x + 20} ${T + 17} ${x + 16} ${B} ${x + 10} ${B} C${x + 4} ${B} ${x} ${T + 17} ${x} ${T + 11} C${x} ${T + 5} ${x + 4} ${T} ${x + 10} ${T}Z` },
  { w: 16, d: (x) => `M${x} ${B} V${T} L${x + 16} ${B} V${T}` },
  { w: 0, d: (x) => `M${x} ${T} V${B}` },
  { w: 17, d: (x) => `M${x + 17} ${T + 3.5} C${x + 15} ${T + 1} ${x + 12.5} ${T} ${x + 10} ${T} C${x + 4} ${T} ${x} ${T + 5} ${x} ${T + 11} C${x} ${T + 17} ${x + 4} ${B} ${x + 10} ${B} C${x + 12.5} ${B} ${x + 15} ${B - 1} ${x + 17} ${B - 3.5}` },
  { w: 15, d: (x) => `M${x + 15} ${T + 3} C${x + 13} ${T + 1} ${x + 10.5} ${T} ${x + 8} ${T} C${x + 3.5} ${T} ${x + 0.5} ${T + 2.5} ${x + 0.5} ${T + 5.8} C${x + 0.5} ${T + 9.5} ${x + 4} ${T + 10.3} ${x + 8} ${T + 11} C${x + 12} ${T + 11.7} ${x + 15.5} ${T + 13} ${x + 15.5} ${T + 16.5} C${x + 15.5} ${T + 20} ${x + 12.5} ${B} ${x + 8} ${B} C${x + 5} ${B} ${x + 2} ${B - 1} ${x} ${B - 3}` },
];
const GAP = 11;
const smallW = SMALL.reduce((s, l) => s + l.w, 0) + GAP * (SMALL.length - 1);
// 跟大字置中對齊（大字從 x=8 到 x=206）
let x = 8 + (198 - smallW) / 2;
const smallPath = SMALL.map((l) => {
  const d = l.d(Math.round(x * 10) / 10);
  x += l.w + GAP;
  return d;
}).join(' ');

const stroke = (d, color, w) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bigLayer = (shadow) =>
  BIG.map((l) => {
    const color = shadow ? INK : l.color;
    return stroke(l.d, color, BIG_W) + (l.dot ? `<path d="${l.dot}" fill="${color}" stroke="${color}" stroke-width="3" stroke-linejoin="round"/>` : '');
  }).join('');

// 跟遊戲裡的卡片一樣：底下一層淡淡的墨色，往下錯開一點，看起來是厚厚的一塊
const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 214 134" role="img" aria-label="Yimm Phonics">
<title>Yimm Phonics</title>
<g opacity="0.16" transform="translate(0 5)">${bigLayer(true)}</g>
${bigLayer(false)}
${stroke(smallPath, INK, 5.5)}
</svg>
`;
writeFileSync(join(out, 'logo.svg'), logo);

// 網頁圖示：天空藍圓角方塊上一個 Y，旁邊一顆星
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" rx="15" fill="#bfe8ff"/>
<g transform="translate(-1 4)" opacity="0.16">${stroke('M14 12 L30 37 M46 12 L30 37 V54', INK, 11)}</g>
${stroke('M14 12 L30 37 M46 12 L30 37 V54', C.coral, 11)}
<path d="${star(50, 47, 9)}" fill="${C.sun}" stroke="${C.sun}" stroke-width="2.5" stroke-linejoin="round"/>
</svg>
`;
writeFileSync(join(out, 'icon.svg'), icon);
console.log('logo.svg, icon.svg written; PHONICS width', smallW);
