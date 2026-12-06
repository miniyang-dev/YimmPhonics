import { useEffect, useMemo, useRef, useState } from 'react';
import { levels, promptClip, type Level } from './data';
import Bubbles from './games/Bubbles';
import Blocks from './games/Blocks';
import { playSeq, setVolume, stopAudio } from './lib/audio';
import { buildLevel, starsFor } from './lib/quiz';
import {
  AVATARS,
  getProfile,
  getVolume,
  listProfiles,
  recordSound,
  recordStars,
  renameProfile,
  totalStars,
} from './lib/storage';
import Profiles from './screens/Profiles';

setVolume(getVolume());

/** 一次玩幾關就請他休息（不做成停不下來的設計） */
const LEVELS_PER_SITTING = 3;

type Screen =
  | { name: 'profiles' }
  | { name: 'home' }
  | { name: 'level'; level: Level; run: number }
  | { name: 'result'; level: Level; stars: number };

export default function App() {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'profiles' });
  const played = useRef(0);
  const run = useRef(0);

  const start = (level: Level) => setScreen({ name: 'level', level, run: ++run.current });
  const home = () => {
    stopAudio();
    setScreen({ name: 'home' });
  };

  if (screen.name === 'profiles' || !avatar) {
    return (
      <Profiles
        onPick={(a) => {
          setAvatar(a);
          played.current = 0;
          setScreen({ name: 'home' });
        }}
      />
    );
  }
  if (screen.name === 'home') {
    return (
      <Home
        avatar={avatar}
        onSwitch={() => setScreen({ name: 'profiles' })}
        onChangeAvatar={(to) => {
          renameProfile(avatar, to);
          setAvatar(to);
        }}
        onStart={start}
      />
    );
  }
  if (screen.name === 'level') {
    return (
      <LevelScreen
        key={screen.run}
        avatar={avatar}
        level={screen.level}
        onExit={home}
        onFinish={(stars) => {
          recordStars(avatar, screen.level.id, stars);
          played.current++;
          setScreen({ name: 'result', level: screen.level, stars });
        }}
      />
    );
  }
  const next = levels[levels.findIndex((l) => l.id === screen.level.id) + 1];
  return (
    <Result
      stars={screen.stars}
      rest={played.current >= LEVELS_PER_SITTING}
      onHome={home}
      onReplay={() => start(screen.level)}
      onNext={next ? () => start(next) : undefined}
    />
  );
}

function Home({
  avatar,
  onSwitch,
  onChangeAvatar,
  onStart,
}: {
  avatar: string;
  onSwitch: () => void;
  onChangeAvatar: (to: string) => void;
  onStart: (level: Level) => void;
}) {
  const [picking, setPicking] = useState(false);
  const profile = getProfile(avatar);
  return (
    <div className="screen">
      <header className="topbar">
        <button className="round" onClick={() => setPicking(true)} aria-label="換動物或換人">
          {avatar}
        </button>
        <div className="total-stars">⭐ {totalStars(avatar)}</div>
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


/** 小朋友自己選想當哪隻動物；別人用掉的不能選。右下角可以換人。 */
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
  onFinish: (stars: number) => void;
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
    else onFinish(starsFor(firstTries.current));
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="回首頁">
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
  rest,
  onHome,
  onReplay,
  onNext,
}: {
  stars: number;
  rest: boolean;
  onHome: () => void;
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
      {rest && <div className="rest">🌙</div>}
      <div className="result-actions">
        <button className="round large" onClick={onHome} aria-label="回首頁">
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
