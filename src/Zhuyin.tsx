import type { ReactNode } from 'react';

const TONES = 'ˊˇˋ';
const HAN = /\p{Script=Han}/u;

/** 排起來大約幾個字寬：國字（含注音）算 1，標點（全形括號、頓號）沒有注音，算 3/4 個 */
export const visualLength = (s: string) => [...s].reduce((n, c) => n + (HAN.test(c) ? 1 : 0.75), 0);

/**
 * 選單按鈕上的名稱怎麼排：「職業（一）」從括號前斷成兩行；四個字以上平分成兩行（手機上一行四個字會小到看不清楚）；其他一行。
 * w 是最長那一行的字寬（兩行時一行排幾個字，styles.css 的 --w）；
 * n 是算字級用的字寬（styles.css 的 --n），至少算 3，兩個字的名稱才不會比旁邊的大一號。
 */
export function nameLayout(zh: string): { twoLine: boolean; n: number; w: number } {
  const p = zh.indexOf('（');
  const half = Math.ceil(zh.length / 2);
  const lines = p > 0 ? [zh.slice(0, p), zh.slice(p)] : zh.length >= 4 ? [zh.slice(0, half), zh.slice(half)] : [zh];
  const w = Math.max(...lines.map(visualLength));
  return { twoLine: lines.length > 1, n: Math.max(3, w), w };
}

/**
 * 一整句中文（可以有標點）：國字加注音，標點照原樣。
 * zhuyin 只有國字才有一組（標點不佔），例如「你好嗎？」對「ㄋㄧˇ ㄏㄠˇ ˙ㄇㄚ」。
 */
export function ZhuyinText({ text, zhuyin, name = false }: { text: string; zhuyin: string; name?: boolean }) {
  const groups = zhuyin.split(/\s+/);
  const out: ReactNode[] = [];
  let han = '';
  let zy: string[] = [];
  let g = 0;
  const flush = () => {
    if (han) out.push(<Zhuyin key={out.length} text={han} zhuyin={zy.join(' ')} />);
    han = '';
    zy = [];
  };
  for (const ch of text) {
    if (HAN.test(ch)) {
      han += ch;
      zy.push(groups[g++] ?? '');
    } else {
      flush();
      // 名稱排兩行時從括號前斷開（zy-break 平常不顯示，見 styles.css）
      if (name && ch === '（') out.push(<span key={out.length} className="zy-break" />);
      out.push(
        <span key={out.length} className="zy-punct" aria-hidden="true">
          {ch}
        </span>,
      );
    }
  }
  flush();
  // name：詞或名稱（不是一整句），跟一般的 Zhuyin 一樣用 .zhuyin 的字級、不換行
  return (
    <span
      className={name ? 'zhuyin zhuyin-text' : 'zhuyin-text'}
      aria-label={text}
      style={name ? { ['--zn' as string]: visualLength(text) } : undefined}
    >
      {out}
    </span>
  );
}

/**
 * 中文字旁邊加直式注音（跟課本一樣排在字的右邊）。
 * zhuyin：一個字一組、用空白隔開，例如「ㄕㄨㄟˇ ㄌㄨㄥˊ ㄊㄡˊ」。
 * 二、三、四聲的調號放在最後一個符號的右邊；輕聲的 ˙ 放在最上面；一聲不標。
 */
export default function Zhuyin({ text, zhuyin }: { text: string; zhuyin: string }) {
  const chars = [...text];
  // 有標點（「職業（一）」「矮的、短的」）：注音只對國字，交給 ZhuyinText 排，標點才不會吃掉注音
  if (chars.some((c) => !HAN.test(c))) return <ZhuyinText text={text} zhuyin={zhuyin} name />;
  const groups = zhuyin.split(/\s+/);
  // --zn：幾個字，選項按鈕用它把太長的詞縮小到放得下（styles.css）
  return (
    <span className="zhuyin" aria-label={text} style={{ ['--zn' as string]: chars.length }}>
      {chars.map((ch, i) => {
        const g = [...(groups[i] ?? '')];
        const light = g[0] === '˙';
        const tone = g.length && TONES.includes(g[g.length - 1]) ? g[g.length - 1] : '';
        const symbols = g.filter((c) => c !== '˙' && !TONES.includes(c));
        // 調號對齊最後一個符號的右上角
        const toneTop = `${(1.6 - symbols.length * 0.51 + (symbols.length - 1) * 1.02 - 0.35).toFixed(2)}em`;
        return (
          <span key={i} className="zy-char" aria-hidden="true">
            <span className="zy-han">{ch}</span>
            <span className="zy-bpmf">
              {light && <span className="zy-light">˙</span>}
              {symbols.map((c, j) => (
                <span key={j}>{c}</span>
              ))}
              {tone && (
                <span className="zy-tone" style={{ top: toneTop }}>
                  {tone}
                </span>
              )}
            </span>
          </span>
        );
      })}
    </span>
  );
}
