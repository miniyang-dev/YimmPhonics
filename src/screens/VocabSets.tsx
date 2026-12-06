import Zhuyin from '../Zhuyin';
import { useEffect, useState } from 'react';
import { getProfile, type VocabMode } from '../lib/storage';
import { SET_SIZE, loadVocab, setCount, type VocabWord } from '../lib/vocab';

const PAGE = 12;

/** 選要練哪一組單字：每組 10 個字，一頁 12 組，預設翻到還沒練過的那一頁 */
export default function VocabSets({
  avatar,
  mode,
  onBack,
  onStart,
}: {
  avatar: string;
  mode: VocabMode;
  onBack: () => void;
  onStart: (set: number) => void;
}) {
  const [all, setAll] = useState<VocabWord[] | null>(null);
  const stars = getProfile(avatar).vocab?.[mode] ?? {};
  const [page, setPage] = useState<number | null>(null);

  useEffect(() => {
    void loadVocab().then(setAll);
  }, []);

  if (!all) return <div className="screen center">⏳</div>;

  const sets = setCount(all.length);
  const pages = Math.ceil(sets / PAGE);
  // 第一個還沒拿到星星的組
  let next = 0;
  while (next < sets - 1 && stars[next] > 0) next++;
  const current = page ?? Math.floor(next / PAGE);

  return (
    <div className={'screen menu k-' + mode}>
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          🏠
        </button>
        <div className="page-title">
          <span className="emoji">{mode === 'listen' ? '👂' : '📖'}</span>
          {mode === 'listen' ? (
            <Zhuyin text="聽音選字" zhuyin="ㄊㄧㄥ ㄧㄣ ㄒㄩㄢˇ ㄗˋ" />
          ) : (
            <Zhuyin text="單字" zhuyin="ㄉㄢ ㄗˋ" />
          )}
        </div>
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
      </header>
      <div className="sets tray">
        {Array.from({ length: Math.min(PAGE, sets - current * PAGE) }, (_, k) => {
          const set = current * PAGE + k;
          const got = stars[set] ?? 0;
          return (
            <button
              key={set}
              className={'set-btn' + (set === next ? ' next' : '')}
              onClick={() => onStart(set)}
              aria-label={`第 ${set + 1} 組`}
            >
              <span className="set-num">{set + 1}</span>
              <span className="set-word letter">{all[set * SET_SIZE].word}</span>
              <span className="level-stars small">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={n <= got ? 'star on' : 'star'}>
                    ★
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
