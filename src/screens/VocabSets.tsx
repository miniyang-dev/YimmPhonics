import Zhuyin, { nameLayout } from '../Zhuyin';
import { Loading, PAGE, Pager, Stars } from '../components/ui';
import Emoji from '../Emoji';
import { useEffect, useState } from 'react';
import { getGrade, getProfile, type VocabMode } from '../lib/storage';
import { showAllWords, themesFor } from '../lib/grades';
import { VOCAB_MODES } from '../lib/modes';
import { SET_SIZE, loadVocab, packsFor, setCount, themeKey, type Theme, type VocabWord } from '../lib/vocab';

/**
 * 「主題」是學校基本字分成的一包一包，只列這個年級看得到的；
 * 「全部」是 5000 字照常用度排的編號組，很多是國中以上的字，只有 5-6 年級才有。
 */
export type VocabTab = 'themes' | 'all';

/** 選要練哪些單字：先選主題包或編號組，一頁 12 個，預設翻到還沒練過的那一頁 */
export default function VocabSets({
  avatar,
  mode,
  tab: startTab,
  onBack,
  onStart,
  onTheme,
}: {
  avatar: string;
  mode: VocabMode;
  tab?: VocabTab;
  onBack: () => void;
  onStart: (set: number) => void;
  onTheme: (id: string) => void;
}) {
  const [data, setData] = useState<{ all: VocabWord[]; themes: Theme[] } | null>(null);
  const stars = getProfile(avatar).vocab?.[mode] ?? {};
  const [tab, setTab] = useState<VocabTab>(startTab ?? 'themes');
  const [page, setPage] = useState<number | null>(null);

  useEffect(() => {
    void Promise.all([loadVocab(), packsFor(mode)]).then(([all, themes]) => setData({ all, themes }));
  }, [mode]);

  if (!data) return <Loading />;
  const grade = getGrade(avatar);
  const all = data.all;
  // 補字母有自己的題庫，不分年級，也沒有「全部」
  const { byGrade } = VOCAB_MODES[mode];
  const themes = byGrade ? themesFor(data.themes, grade) : data.themes;
  const allowAll = byGrade && showAllWords(grade);

  const showThemes = (tab === 'themes' || !allowAll) && themes.length > 0;
  const total = showThemes ? themes.length : setCount(all.length);
  const got = (i: number) => stars[showThemes ? themeKey(themes[i].id) : i] ?? 0;
  const pages = Math.ceil(total / PAGE);
  // 第一個還沒拿到星星的
  let next = 0;
  while (next < total - 1 && got(next) > 0) next++;
  const current = Math.min(page ?? Math.floor(next / PAGE), pages - 1);
  const switchTab = (t: VocabTab) => {
    setTab(t);
    setPage(null);
  };

  return (
    <div className={'screen menu k-' + mode}>
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          <Emoji e="🏠" />
        </button>
        <div className="page-title">
          <span className="emoji"><Emoji e={VOCAB_MODES[mode].icon} /></span>
          <Zhuyin text={VOCAB_MODES[mode].zh} zhuyin={VOCAB_MODES[mode].zhuyin} />
        </div>
        {themes.length > 0 && allowAll && (
          <div className="seg" role="tablist" aria-label="要練哪一種">
            <button role="tab" aria-selected={showThemes} className={showThemes ? 'on' : ''} onClick={() => switchTab('themes')}>
              <Zhuyin text="主題" zhuyin="ㄓㄨˇ ㄊㄧˊ" />
            </button>
            <button role="tab" aria-selected={!showThemes} className={showThemes ? '' : 'on'} onClick={() => switchTab('all')}>
              <Zhuyin text="全部" zhuyin="ㄑㄩㄢˊ ㄅㄨˋ" />
            </button>
          </div>
        )}
        <Pager page={current} pages={pages} onPage={setPage} />
      </header>
      <div className={'sets tray' + (showThemes ? ' themes' : '')}>
        {Array.from({ length: Math.min(PAGE, total - current * PAGE) }, (_, k) => {
          const i = current * PAGE + k;
          const theme = showThemes ? themes[i] : null;
          return (
            <button
              key={theme ? theme.id : i}
              className={
                'set-btn' +
                (theme ? ' theme-btn' + (theme.zh.length >= 4 ? ' long' : '') + (nameLayout(theme.zh).twoLine ? ' two-line' : '') : '') +
                (i === next ? ' next' : '')
              }
              // 名稱太長排成兩行，--n 是一行最多幾個字寬（字的大小照這個算）
              style={theme ? { ['--n' as string]: nameLayout(theme.zh).n, ['--w' as string]: nameLayout(theme.zh).w } : undefined}
              onClick={() => (theme ? onTheme(theme.id) : onStart(i))}
              aria-label={theme ? `${theme.zh}，${theme.words.length} 個字` : `第 ${i + 1} 組`}
            >
              {theme ? (
                <>
                  <span className="theme-icon emoji"><Emoji e={theme.emoji} /></span>
                  <Zhuyin text={theme.zh} zhuyin={theme.zhuyin} />
                </>
              ) : (
                <>
                  <span className="set-num">{i + 1}</span>
                  <span className="set-word letter">{all[i * SET_SIZE].word}</span>
                </>
              )}
              <Stars stars={got(i)} small />
            </button>
          );
        })}
      </div>
    </div>
  );
}
