import { Fragment, useEffect, useState } from 'react';
import Emoji from '../../Emoji';
import { letters, levels, showOf } from '../../data';
import { loadPatterns } from '../../lib/sentences';
import { VOCAB_MODES, VOCAB_MODE_IDS } from '../../lib/modes';
import { GRADES, unitGrade, type Grade } from '../../lib/grades';
import {
  questDone,
  getGrade,
  getProfile,
  saveGrade,
  today,
  totalStars,
  type SlipKind,
  dayKey,
  lastDays,
} from '../../lib/storage';

/** 家長看的進度：練了多少、今天練了沒、哪些字和音最常錯 */
export default function KidCard({ avatar, onRemove }: { avatar: string; onRemove: () => void }) {
  const p = getProfile(avatar);
  const [grade, setGrade] = useState<Grade>(() => getGrade(avatar));
  const done = (r: Record<string, number> | undefined) => Object.values(r ?? {}).filter((n) => n > 0).length;
  // 發音只算這個年級（含更低年級）範圍內的關卡
  const inGrade = levels.filter((l) => unitGrade(l.unit) <= grade);
  const phonics = inGrade.filter((l) => p.stars[l.id] > 0).length;
  const d = p.daily;
  const lastDay = !d ? '還沒練習過' : d.date === today() ? `今天 ${d.rounds} 輪` : `上次是 ${d.date}`;
  const quest = d && d.date === today() && questDone(d.done ?? []) ? '（今日任務完成）' : '';
  const missed = Object.entries(p.misses ?? {})
    .sort((x, y) => y[1] - x[1])
    .slice(0, 8);
  // 至少聽過 4 次、答對率不到七成的音
  const weak = Object.entries(p.sounds)
    .filter(([, st]) => st.seen >= 4 && st.correct / st.seen < 0.7)
    .sort((x, y) => x[1].correct / x[1].seen - y[1].correct / y[1].seen)
    .slice(0, 5);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // 最近 7 天每天練了幾輪（最右邊是今天）
  const week = lastDays(7).map((dt) => {
    const key = dayKey(dt);
    return { key, label: '日一二三四五六'[dt.getDay()], rounds: p.days?.[key] ?? 0 };
  });
  const weekMax = Math.max(1, ...week.map((d) => d.rounds));
  const activeDays = week.filter((d) => d.rounds > 0).length;
  // 每個練過的音的答對率，照教的順序排
  const practiced = letters.filter((l) => (p.sounds[l.letter]?.seen ?? 0) > 0);
  const wrongCount = Object.keys(p.wrong ?? {}).length;
  const wrongSentenceCount = Object.keys(p.wrongSentences ?? {}).length;
  // 最近 7 天各種題目答錯幾次（多的在前面，各列 5 個）
  const recent = (kind: SlipKind) => {
    const sum: Record<string, number> = {};
    for (const [day, v] of Object.entries(p.slips ?? {})) {
      if (day < week[0].key) continue;
      for (const [k, n] of Object.entries(v[kind] ?? {})) sum[k] = (sum[k] ?? 0) + n;
    }
    return Object.entries(sum)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 5);
  };
  const slipPatterns = recent('s');
  const slipWords = recent('w');
  const slipSounds = recent('a');
  const anySlip = slipPatterns.length + slipWords.length + slipSounds.length > 0;
  // 句型的中文名稱：點開而且有句型要列的時候才載入句子資料
  const [patternNames, setPatternNames] = useState<Record<string, string>>({});
  const needNames = expanded && slipPatterns.length > 0;
  useEffect(() => {
    if (!needNames) return;
    let alive = true;
    void loadPatterns().then((all) => {
      if (alive) setPatternNames(Object.fromEntries(all.map((x) => [x.id, x.zh])));
    });
    return () => {
      alive = false;
    };
  }, [needNames]);
  const gradeLabel = GRADES.find((g) => g.grade === grade)?.label ?? '';
  return (
    <div className={'kid-card' + (expanded ? ' open' : '')}>
      <button className="kid-sum" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} aria-label={`${avatar} 的學習紀錄`}>
        <span className="kid-face"><Emoji e={avatar} /></span>
        <span className="kid-brief">
          <b>
            <Emoji e="⭐" /> {totalStars(avatar)}
            <span className="kid-grade">{gradeLabel}</span>
          </b>
          <small>
            {activeDays ? `這週練 ${activeDays} 天` : '這週還沒練'}
            {wrongCount > 0 && `・錯字 ${wrongCount}`}
          </small>
        </span>
        <span className="mini-week" aria-hidden="true">
          {week.map((d) => (
            <i key={d.key} data-on={d.rounds > 0} style={{ height: `${(d.rounds / weekMax) * 18 + 4}px` }} />
          ))}
        </span>
        <span className="chev" aria-hidden="true" />
      </button>
      {expanded && (
        <div className="kid-detail">
          <div className="grade-row" role="radiogroup" aria-label={`${avatar} 的年級`}>
            <span className="grade-label">年級</span>
            {GRADES.map((g) => (
              <button
                key={g.grade}
                role="radio"
                aria-checked={grade === g.grade}
                className={'rest-opt' + (grade === g.grade ? ' on' : '')}
                onClick={() => {
                  setGrade(g.grade);
                  saveGrade(avatar, g.grade);
                }}
              >
                {g.label}
              </button>
            ))}
          </div>
          <section className="kid-weak" aria-label="最近 7 天常錯的">
            <h4>最近 7 天常錯的</h4>
            {anySlip ? (
              <dl className="kid-stats">
                {slipPatterns.length > 0 && (
                  <>
                    <dt>句子</dt>
                    <dd>{slipPatterns.map(([id, n]) => `${patternNames[id] ?? '…'} ×${n}`).join('、')}</dd>
                  </>
                )}
                {slipWords.length > 0 && (
                  <>
                    <dt>單字</dt>
                    <dd className="en">{slipWords.map(([w, n]) => `${w} ×${n}`).join('、')}</dd>
                  </>
                )}
                {slipSounds.length > 0 && (
                  <>
                    <dt>發音</dt>
                    <dd className="en">{slipSounds.map(([snd, n]) => `${showOf(snd)} ×${n}`).join('、')}</dd>
                  </>
                )}
              </dl>
            ) : (
              <p>{activeDays ? '沒有記到答錯的題目。' : '這 7 天還沒練習。'}</p>
            )}
            {(wrongCount > 0 || wrongSentenceCount > 0) && (
              <p className="kid-weak-todo">
                還沒訂正：
                {[wrongCount > 0 && `錯字本 ${wrongCount} 個字`, wrongSentenceCount > 0 && `錯句本 ${wrongSentenceCount} 句`]
                  .filter(Boolean)
                  .join('、')}
              </p>
            )}
          </section>
          <dl className="kid-stats">
            <dt>練習</dt>
            <dd>
              {lastDay}
              {quest}
            </dd>
            <dt>金幣</dt>
            <dd>{p.coins ?? 0}</dd>
            <dt>發音</dt>
            <dd>
              過了 {phonics} / {inGrade.length} 關
            </dd>
            {VOCAB_MODE_IDS.map((m) => (
              <Fragment key={m}>
                <dt>{VOCAB_MODES[m].zh}</dt>
                <dd>
                  練過 {done(p.vocab?.[m])} {VOCAB_MODES[m].unit}
                </dd>
              </Fragment>
            ))}
            <dt>累計常錯的字</dt>
            <dd className="en">{missed.length ? missed.map(([w, n]) => `${w} ×${n}`).join('、') : '—'}</dd>
            <dt>累計弱的音</dt>
            <dd className="en">
              {weak.length ? weak.map(([snd, st]) => `${snd}（${st.correct}/${st.seen}）`).join('、') : '—'}
            </dd>
          </dl>
          <div className="week" aria-label={`最近 7 天有 ${activeDays} 天練習`}>
            {week.map((d) => (
              <div key={d.key} className="week-day">
                <span className="week-num">{d.rounds || ''}</span>
                <span className="week-bar" style={{ height: `${(d.rounds / weekMax) * 36 + (d.rounds ? 4 : 2)}px` }} data-on={d.rounds > 0} />
                <span className="week-label">{d.label}</span>
              </div>
            ))}
          </div>
          {practiced.length > 0 && (
            <>
              <button className="kid-more" onClick={() => setOpen(!open)} aria-expanded={open}>
                {open ? '收起' : `每個音的答對率（${practiced.length} 個）`}
              </button>
              {open && (
                <div className="sound-grid">
                  {practiced.map((l) => {
                    const st = p.sounds[l.letter];
                    const pct = Math.round((st.correct / st.seen) * 100);
                    return (
                      <div key={l.letter} className={'sound-cell' + (pct < 70 ? ' low' : pct >= 90 ? ' high' : '')}>
                        <span className="en">{showOf(l.letter)}</span>
                        <span>{pct}%</span>
                        <small>{st.seen} 次</small>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          <button className="kid-delete" onClick={onRemove}>
            刪除這位小朋友
          </button>
        </div>
      )}
    </div>
  );
}
