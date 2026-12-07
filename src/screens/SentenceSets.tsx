import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import Zhuyin from '../Zhuyin';
import { getGrade, getProfile } from '../lib/storage';
import { loadPatterns, patternsFor, sentenceKey, type Pattern } from '../lib/sentences';

const PAGE = 12;

/** 選要練哪一個句型：只列這個年級（含更低年級）的，一頁 12 個，預設翻到還沒練過的那一頁 */
export default function SentenceSets({
  avatar,
  onBack,
  onStart,
}: {
  avatar: string;
  onBack: () => void;
  onStart: (id: string) => void;
}) {
  const [all, setAll] = useState<Pattern[] | null>(null);
  const [page, setPage] = useState<number | null>(null);
  useEffect(() => {
    void loadPatterns().then(setAll);
  }, []);
  if (!all) return <div className="screen center"><Emoji e="⏳" /></div>;

  const patterns = patternsFor(all, getGrade(avatar));
  const stars = getProfile(avatar).sentences ?? {};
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
            className={'set-btn theme-btn' + (p.zh.length >= 4 ? ' long' : '') + (p === patterns[next] ? ' next' : '')}
            onClick={() => onStart(p.id)}
            style={{ ['--n' as string]: [...p.zh].length }}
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
