import { useMemo, useRef, useState } from 'react';
import Emoji from '../Emoji';
import Zhuyin from '../Zhuyin';
import { letters, levels, showOf, units, type Level } from '../data';
import Bubbles from '../games/Bubbles';
import Blocks from '../games/Blocks';
import { buildLevel } from '../lib/quiz';
import { getGrade, getProfile, recordSound } from '../lib/storage';
import { unitGrade } from '../lib/grades';
import { Dots, Stars } from '../components/ui';

/**
 * 發音：先選單元。只列這個年級（含更低年級）的單元。
 * 這個年級的單元要照順序過：前一個單元每一關都過了才打開，第一個一定打開；
 * 更低年級的單元當複習，全部打開（3-4 年級才開始用的小朋友不用先過完 1-2 年級）。
 */
export function PhonicsUnits({
  avatar,
  onBack,
  onOpen,
}: {
  avatar: string;
  onBack: () => void;
  onOpen: (unit: number) => void;
}) {
  const stars = getProfile(avatar).stars;
  const grade = getGrade(avatar);
  const shown = units.filter((u) => unitGrade(u) <= grade);
  const firstOfGrade = shown.find((u) => unitGrade(u) === grade);
  const passed = (unit: number) => levels.filter((l) => l.unit === unit).every((l) => stars[l.id] > 0);
  const isLocked = (unit: number, i: number) =>
    unitGrade(unit) === grade && unit !== firstOfGrade && i > 0 && !passed(shown[i - 1]);
  // 下一個要玩的單元：這個年級第一個還沒全過的（都過了就看更低年級有沒有漏的）
  const nextUnit = shown.find((u) => unitGrade(u) === grade && !passed(u)) ?? shown.find((u) => !passed(u));
  return (
    <div className="screen menu k-phonics">
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          <Emoji e="🏠" />
        </button>
        <div className="page-title">
          <span className="emoji"><Emoji e="🔤" /></span>
          <Zhuyin text="發音" zhuyin="ㄈㄚ ㄧㄣ" />
        </div>
      </header>
      <div className="units tray">
        {shown.map((unit, i) => {
          const mine = levels.filter((l) => l.unit === unit);
          const locked = isLocked(unit, i);
          const got = mine.reduce((sum, l) => sum + (stars[l.id] ?? 0), 0);
          const shown = [...new Set(letters.filter((l) => l.unit === unit).map((l) => showOf(l.letter)))];
          return (
            <button
              key={unit}
              className={'unit-btn' + (locked ? ' locked' : '') + (passed(unit) ? ' passed' : '') + (unit === nextUnit ? ' next' : '')}
              disabled={locked}
              onClick={() => onOpen(unit)}
              aria-label={`第 ${unit} 單元`}
            >
              <span className="unit-num">{locked ? <Emoji e="🔒" /> : unit}</span>
              <span className="unit-letters letter">{shown.join(' ')}</span>
              <span className="unit-stars">
                <Emoji e="⭐" /> {got}/{mine.length * 3}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function PhonicsLevels({
  avatar,
  unit,
  onBack,
  onStart,
}: {
  avatar: string;
  unit: number;
  onBack: () => void;
  onStart: (level: Level) => void;
}) {
  const profile = getProfile(avatar);
  const mine = levels.filter((l) => l.unit === unit);
  // 下一關：第一個還沒拿到星星的
  const nextLevel = mine.find((l) => !(profile.stars[l.id] > 0))?.id;
  return (
    <div className="screen menu k-phonics">
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回單元選單">
          <span className="back-arrow" aria-hidden="true" />
        </button>
        <div className="page-title">
          <span className="emoji"><Emoji e="🔤" /></span>
          <Zhuyin text="發音" zhuyin="ㄈㄚ ㄧㄣ" />
          <span className="page-chip">{unit}</span>
        </div>
      </header>
      <div className={'levels tray' + (mine.length > 4 ? ' many' : '')}>
        {mine.map((level, i) => {
          const stars = profile.stars[level.id] ?? 0;
          const locked = i > 0 && !(profile.stars[mine[i - 1].id] > 0);
          return (
            <button
              key={level.id}
              className={'level-btn' + (locked ? ' locked' : '') + (level.id === nextLevel ? ' next' : '')}
              disabled={locked}
              onClick={() => onStart(level)}
              aria-label={`第 ${i + 1} 關`}
            >
              <span className={'letter len' + showOf(level.hero).length}>{locked ? <Emoji e="🔒" /> : showOf(level.hero)}</span>
              <Stars stars={stars} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function LevelScreen({
  avatar,
  level,
  onExit,
  onFinish,
}: {
  avatar: string;
  level: Level;
  onExit: () => void;
  onFinish: (firstTry: number) => void;
}) {
  const questions = useMemo(() => buildLevel(level, getProfile(avatar).sounds), [avatar, level]);
  const [index, setIndex] = useState(0);
  const firstTries = useRef(0);
  const q = questions[index];
  const intro = questions.findIndex((x) => x.kind === q.kind) === index;

  const onAttempt = (sound: string, correct: boolean) => recordSound(avatar, sound, correct);
  const onDone = (firstTry: boolean) => {
    if (firstTry) firstTries.current++;
    if (index + 1 < questions.length) setIndex(index + 1);
    else onFinish(firstTries.current);
  };

  return (
    <div className="screen play k-phonics">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="離開">
          <Emoji e="🏠" />
        </button>
        <Dots count={questions.length} at={index} />
        <span className="play-kind emoji" aria-hidden="true">
          <Emoji e="🔤" />
        </span>
      </header>
      {q.kind === 'bubbles' ? (
        <Bubbles key={index} target={q.target} options={q.options} intro={intro} onAttempt={onAttempt} onDone={onDone} />
      ) : (
        <Blocks key={index} word={q.word} tray={q.tray} hint={q.hint} intro={intro} onAttempt={onAttempt} onDone={onDone} />
      )}
    </div>
  );
}
