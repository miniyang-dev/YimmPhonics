import type { ReactNode } from 'react';

const TONES = 'ˊˇˋ';
const HAN = /\p{Script=Han}/u;

/**
 * 一整句中文（可以有標點）：國字加注音，標點照原樣。
 * zhuyin 只有國字才有一組（標點不佔），例如「你好嗎？」對「ㄋㄧˇ ㄏㄠˇ ˙ㄇㄚ」。
 */
export function ZhuyinText({ text, zhuyin }: { text: string; zhuyin: string }) {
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
      out.push(
        <span key={out.length} className="zy-punct" aria-hidden="true">
          {ch}
        </span>,
      );
    }
  }
  flush();
  return (
    <span className="zhuyin-text" aria-label={text}>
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
  if (chars.some((c) => !HAN.test(c))) return <ZhuyinText text={text} zhuyin={zhuyin} />;
  const groups = zhuyin.split(/\s+/);
  return (
    <span className="zhuyin" aria-label={text}>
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
