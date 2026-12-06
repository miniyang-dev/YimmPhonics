import { useEffect, useMemo, useRef, useState } from 'react';
import Character from './Character';
import Zhuyin from './Zhuyin';
import { levels, promptClip, type Level } from './data';
import Bubbles from './games/Bubbles';
import Blocks from './games/Blocks';
import { playSeq, setVolume, stopAudio } from './lib/audio';
import { buildLevel, QUESTIONS_PER_LEVEL, starsFor } from './lib/quiz';
import { coinsFor } from './lib/shop';
import {
  AVATARS,
  addCoins,
  getProfile,
  getVolume,
  listProfiles,
  recordSound,
  recordStars,
  recordVocabStars,
  renameProfile,
  totalStars,
  type VocabMode,
} from './lib/storage';
import { loadVocab, setCount, vocabStars, wordsOfSet, type VocabWord } from './lib/vocab';
import Profiles from './screens/Profiles';
import Shop from './screens/Shop';
import VocabRun from './screens/VocabRun';
import VocabSets from './screens/VocabSets';

setVolume(getVolume());

/** 一次玩幾輪就請他休息（不做成停不下來的設計） */
const ROUNDS_PER_SITTING = 3;

type Screen =
  | { name: 'profiles' }
  | { name: 'hub' }
  | { name: 'phonics' }
  | { name: 'level'; level: Level; run: number }
  | { name: 'vocabSets'; mode: VocabMode }
  | { name: 'vocabRun'; mode: VocabMode; set: number; run: number }
  | { name: 'shop' }
  | { name: 'result'; stars: number; coins: number; back: Screen; replay: () => void; next?: () => void };

export default function App() {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'profiles' });
  const [vocab, setVocab] = useState<VocabWord[] | null>(null);
  const played = useRef(0);
  const run = useRef(0);

  const go = (s: Screen) => {
    stopAudio();
    setScreen(s);
  };
  const hub = () => go({ name: 'hub' });
  const startLevel = (level: Level) => setScreen({ name: 'level', level, run: ++run.current });
  const startSet = (mode: VocabMode, set: number) => {
    void loadVocab().then((all) => {
      setVocab(all);
      setScreen({ name: 'vocabRun', mode, set, run: ++run.current });
    });
  };

  if (screen.name === 'profiles' || !avatar) {
    return (
      <Profiles
        onPick={(a) => {
          setAvatar(a);
          played.current = 0;
          setScreen({ name: 'hub' });
        }}
      />
    );
  }

  switch (screen.name) {
    case 'hub':
      return (
        <Hub
          avatar={avatar}
          onSwitch={() => go({ name: 'profiles' })}
          onChangeAvatar={(to) => {
            renameProfile(avatar, to);
            setAvatar(to);
          }}
          onOpen={go}
        />
      );
    case 'phonics':
      return <PhonicsLevels avatar={avatar} onBack={hub} onStart={startLevel} />;
    case 'shop':
      return <Shop avatar={avatar} onBack={hub} />;
    case 'vocabSets':
      return <VocabSets avatar={avatar} mode={screen.mode} onBack={hub} onStart={(set) => startSet(screen.mode, set)} />;
    case 'level': {
      const { level } = screen;
      const next = levels[levels.findIndex((l) => l.id === level.id) + 1];
      return (
        <LevelScreen
          key={screen.run}
          avatar={avatar}
          level={level}
          onExit={() => go({ name: 'phonics' })}
          onFinish={(firstTry) => {
            const stars = starsFor(firstTry);
            const coins = coinsFor(firstTry, QUESTIONS_PER_LEVEL);
            recordStars(avatar, level.id, stars);
            addCoins(avatar, coins);
            played.current++;
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'phonics' },
              replay: () => startLevel(level),
              next: next ? () => startLevel(next) : undefined,
            });
          }}
        />
      );
    }
    case 'vocabRun': {
      const { mode, set } = screen;
      if (!vocab) return <div className="screen center">⏳</div>;
      const hasNext = set + 1 < setCount(vocab.length);
      return (
        <VocabRun
          key={screen.run}
          mode={mode}
          words={wordsOfSet(vocab, set)}
          onExit={() => go({ name: 'vocabSets', mode })}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            const coins = coinsFor(firstTry, total);
            recordVocabStars(avatar, mode, set, stars);
            addCoins(avatar, coins);
            played.current++;
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'vocabSets', mode },
              replay: () => startSet(mode, set),
              next: hasNext ? () => startSet(mode, set + 1) : undefined,
            });
          }}
        />
      );
    }
    case 'result':
      return (
        <Result
          stars={screen.stars}
          coins={screen.coins}
          rest={played.current >= ROUNDS_PER_SITTING}
          onHome={hub}
          onBack={() => go(screen.back)}
          onReplay={screen.replay}
          onNext={screen.next}
        />
      );
  }
}

const MODES: { icon: string; zh: string; zhuyin: string; screen: Screen }[] = [
  { icon: '🔤', zh: '發音', zhuyin: 'ㄈㄚ ㄧㄣ', screen: { name: 'phonics' } },
  { icon: '👂', zh: '聽音選字', zhuyin: 'ㄊㄧㄥ ㄧㄣ ㄒㄩㄢˇ ㄗˋ', screen: { name: 'vocabSets', mode: 'listen' } },
  { icon: '📖', zh: '單字', zhuyin: 'ㄉㄢ ㄗˋ', screen: { name: 'vocabSets', mode: 'cards' } },
  { icon: '🛍️', zh: '商店', zhuyin: 'ㄕㄤ ㄉㄧㄢˋ', screen: { name: 'shop' } },
];

/** 首頁：自己的角色、金幣與星星，還有四個入口 */
function Hub({
  avatar,
  onSwitch,
  onChangeAvatar,
  onOpen,
}: {
  avatar: string;
  onSwitch: () => void;
  onChangeAvatar: (to: string) => void;
  onOpen: (s: Screen) => void;
}) {
  const [picking, setPicking] = useState(false);
  const coins = getProfile(avatar).coins ?? 0;
  return (
    <div className="screen">
      <header className="topbar">
        <div className="coins" aria-label={`金幣 ${coins}`}>
          🪙 {coins}
        </div>
        <div className="total-stars">⭐ {totalStars(avatar)}</div>
      </header>
      <div className="hub">
        <button className="hub-char" onClick={() => setPicking(true)} aria-label="換動物或換人">
          <Character avatar={avatar} size="min(30vw, 130px)" />
        </button>
        <div className="hub-modes">
          {MODES.map((m) => (
            <button key={m.zh} className="hub-mode" onClick={() => onOpen(m.screen)}>
              <span className="emoji">{m.icon}</span>
              <Zhuyin text={m.zh} zhuyin={m.zhuyin} />
            </button>
          ))}
        </div>
      </div>
      {picking && (
        <AnimalPicker
          avatar={avatar}
          onPick={(to) => {
            if (to !== avatar) onChangeAvatar(to);
            setPicking(false);
          }}
          onSwitch={onSwitch}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

function PhonicsLevels({
  avatar,
  onBack,
  onStart,
}: {
  avatar: string;
  onBack: () => void;
  onStart: (level: Level) => void;
}) {
  const profile = getProfile(avatar);
  return (
    <div className="screen">
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          🏠
        </button>
        <span className="mode-icon">🔤</span>
      </header>
      <div className="levels">
        {levels.map((level, i) => {
          const stars = profile.stars[level.id] ?? 0;
          const locked = i > 0 && !(profile.stars[levels[i - 1].id] > 0);
          return (
            <button
              key={level.id}
              className={'level-btn' + (locked ? ' locked' : '')}
              disabled={locked}
              onClick={() => onStart(level)}
              aria-label={`第 ${i + 1} 關`}
            >
              <span className="letter">{locked ? '🔒' : level.hero}</span>
              <span className="level-stars">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={n <= stars ? 'star on' : 'star'}>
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

/** 小朋友自己選想當哪隻動物；別人用掉的不能選。左下角可以換人。 */
function AnimalPicker({
  avatar,
  onPick,
  onSwitch,
  onClose,
}: {
  avatar: string;
  onPick: (to: string) => void;
  onSwitch: () => void;
  onClose: () => void;
}) {
  const taken = listProfiles().filter((a) => a !== avatar);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet animal-sheet" role="dialog" aria-label="選動物" onClick={(e) => e.stopPropagation()}>
        <div className="animal-grid">
          {AVATARS.filter((a) => !taken.includes(a)).map((a) => (
            <button
              key={a}
              className={'animal' + (a === avatar ? ' current' : '')}
              onClick={() => onPick(a)}
              aria-label={a === avatar ? `${a}（現在的）` : `換成 ${a}`}
            >
              {a}
            </button>
          ))}
        </div>
        <div className="animal-actions">
          <button className="round" onClick={onSwitch} aria-label="換人">
            👥
          </button>
          <button className="round primary" onClick={onClose} aria-label="關閉">
            ✓
          </button>
        </div>
      </div>
    </div>
  );
}

function LevelScreen({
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
    <div className="screen">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="離開">
          🏠
        </button>
        <div className="dots">
          {questions.map((_, i) => (
            <span key={i} className={'dot' + (i < index ? ' done' : i === index ? ' now' : '')} />
          ))}
        </div>
      </header>
      {q.kind === 'bubbles' ? (
        <Bubbles key={index} target={q.target} options={q.options} intro={intro} onAttempt={onAttempt} onDone={onDone} />
      ) : (
        <Blocks key={index} word={q.word} tray={q.tray} hint={q.hint} intro={intro} onAttempt={onAttempt} onDone={onDone} />
      )}
    </div>
  );
}

function Result({
  stars,
  coins,
  rest,
  onHome,
  onBack,
  onReplay,
  onNext,
}: {
  stars: number;
  coins: number;
  rest: boolean;
  onHome: () => void;
  onBack: () => void;
  onReplay: () => void;
  onNext?: () => void;
}) {
  useEffect(() => {
    void playSeq(rest ? [promptClip('done'), promptClip('rest')] : [promptClip('great'), promptClip('done')]);
  }, [rest]);

  return (
    <div className="screen center">
      <div className="result-stars">
        {[1, 2, 3].map((n) => (
          <span key={n} className={n <= stars ? 'star big on' : 'star big'} style={{ animationDelay: `${n * 0.25}s` }}>
            ★
          </span>
        ))}
      </div>
      <div className="result-coins" aria-label={`得到 ${coins} 個金幣`}>
        +{coins} 🪙
      </div>
      {rest && <div className="rest">🌙</div>}
      <div className="result-actions">
        <button className="round large" onClick={rest ? onHome : onBack} aria-label={rest ? '回首頁' : '回選單'}>
          🏠
        </button>
        {!rest && (
          <button className="round large" onClick={onReplay} aria-label="再玩一次">
            🔁
          </button>
        )}
        {!rest && onNext && (
          <button className="round large primary" onClick={onNext} aria-label="下一關">
            ▶
          </button>
        )}
      </div>
    </div>
  );
}
