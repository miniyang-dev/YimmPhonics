import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import Zhuyin, { nameLayout } from '../Zhuyin';
import { getGrade, getProfile } from '../lib/storage';
import { loadPatterns, patternsFor, sentenceKey, wrongKey, type Pattern } from '../lib/sentences';

const PAGE = 12;

/** 選要練哪一個句型：只列這個年級（含更低年級）的，一頁 12 個，預設翻到還沒練過的那一頁 */
export default function SentenceSets({
  avatar,
  onBack,
  onStart,
  onReview,
}: {
  avatar: string;
  onBack: () => void;
  onStart: (id: string) => void;
  /** 錯句本：複習答錯過的句子 */
  onReview: () => void;
}) {
  const [all, setAll] = useState<Pattern[] | null>(null);
  const [page, setPage] = useState<number | null>(null);
  useEffect(() => {
    void loadPatterns().then(setAll);
  }, []);
  if (!all) return <div className="screen center"><Emoji e="⏳" /></div>;

  const patterns = patternsFor(all, getGrade(avatar));
  const profile = getProfile(avatar);
  const stars = profile.sentences ?? {};
  // 只算題庫裡還有的句子（句子改過，舊的不算）
  const known = new Set(all.flatMap((p) => p.items.map(wrongKey)));
  const wrongCount = Object.keys(profile.wrongSentences ?? {}).filter((k) => known.has(k)).length;
  const got = (p: Pattern) => stars[sentenceKey(p.id)] ?? 0;
  const pages = Math.max(1, Math.ceil(patterns.length / PAGE));
  const next = Math.max(0, patterns.findIndex((p) => got(p) === 0));
  const current = Math.min(page ?? Math.floor(next / PAGE), pages - 1);

  return (
    <div className="screen menu k-sentence">
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          <Emoji e="🏠" />
        </button>
        <div className="page-title">
          <span className="emoji"><Emoji e="💬" /></span>
          <Zhuyin text="句子" zhuyin="ㄐㄩˋ ˙ㄗ" />
        </div>
        <button
          className={'wrong-book' + (wrongCount === 0 ? ' empty' : '')}
          disabled={wrongCount === 0}
          onClick={onReview}
          aria-label={wrongCount > 0 ? `錯句本：複習錯過的句子，還有 ${wrongCount} 句` : '錯句本：現在沒有錯過的句子'}
        >
          <span className="emoji"><Emoji e="📕" /></span>
          <Zhuyin text="錯句本" zhuyin="ㄘㄨㄛˋ ㄐㄩˋ ㄅㄣˇ" />
          <span className="review-count">{wrongCount > 0 ? wrongCount : '✓'}</span>
        </button>
        {pages > 1 && (
          <div className="pager">
            <button className="round" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="上一頁">
              ◀
            </button>
            <span className="pager-num">
              {current + 1} / {pages}
            </span>
            <button className="round" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} aria-label="下一頁">
              ▶
            </button>
          </div>
        )}
      </header>
      <div className="sets tray themes">
        {patterns.slice(current * PAGE, (current + 1) * PAGE).map((p) => (
          <button
            key={p.id}
            className={
              'set-btn theme-btn' +
              (p.zh.length >= 4 ? ' long' : '') +
              (nameLayout(p.zh).twoLine ? ' two-line' : '') +
              (p === patterns[next] ? ' next' : '')
            }
            onClick={() => onStart(p.id)}
            // 五個字以上排成兩行，字才不會縮得太小；--n 是一行最多幾個字
            style={{ ['--n' as string]: nameLayout(p.zh).n, ['--w' as string]: nameLayout(p.zh).w }}
            aria-label={`${p.zh}，${p.items.length} 句`}
          >
            <span className="theme-icon emoji"><Emoji e={p.emoji} /></span>
            <Zhuyin text={p.zh} zhuyin={p.zhuyin} />
            <span className="level-stars small">
              {[1, 2, 3].map((n) => (
                <span key={n} className={n <= got(p) ? 'star on' : 'star'}>
                  ★
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
