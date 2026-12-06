import list from './data/emoji-list.json';

// 有圖的表情符號（scripts/build-emoji.mjs 從 Fluent Emoji 產生，圖檔在 public/emoji/）。
// 用圖不用系統字型，是因為每個平台的表情符號長得不一樣：角色的帽子位置、圖示大小都是照這套圖調的。
const has = new Set<string>(list as string[]);

/** 跟 scripts/build-emoji.mjs 的 keyOf 要一樣 */
function emojiKey(e: string): string {
  return [...e]
    .map((c) => c.codePointAt(0)!.toString(16))
    .filter((c) => c !== 'fe0f')
    .join('-');
}

/** 一個表情符號。有圖就畫圖（大小跟著字級走，1em 見方），沒有就照原樣用系統字型。 */
export default function Emoji({ e, className }: { e: string; className?: string }) {
  const key = emojiKey(e);
  if (!has.has(key)) return className ? <span className={className}>{e}</span> : <>{e}</>;
  return <img className={'emo' + (className ? ' ' + className : '')} src={`./emoji/${key}.svg`} alt={e} draggable={false} />;
}
