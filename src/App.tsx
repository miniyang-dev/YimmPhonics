import { useEffect, useMemo, useRef, useState } from 'react';
import Emoji from './Emoji';
import FullscreenButton from './Fullscreen';
import Character from './Character';
import Zhuyin from './Zhuyin';
import { letters, levels, promptClip, showOf, units, type Level } from './data';
import Bubbles from './games/Bubbles';
import Blocks from './games/Blocks';
import { chime, playSeq, setVolume, stopAudio } from './lib/audio';
import { buildLevel, QUESTIONS_PER_LEVEL, starsFor } from './lib/quiz';
import { SHOP, coinsFor, shopItem } from './lib/shop';
import {
  AVATARS,
  questDone as isQuestDone,
  type QuestKind,
  addCoins,
  addRound,
  claimChest,
  clearVocabWrong,
  getDaily,
  getGrade,
  getProfile,
  getRestAfter,
  recordSentenceStars,
  recordSentenceWrong,
  clearSentenceWrong,
  pruneSentenceWrong,
  getSpecialText,
  getVolume,
  listProfiles,
  recordSound,
  recordStars,
  recordVocabStars,
  pruneVocabWrong,
  recordVocabWrong,
  renameProfile,
  subscribeStore,
  totalStars,
  type ChestReward,
  type VocabMode,
} from './lib/storage';
import {
  SET_SIZE,
  packsFor,
  loadVocab,
  setCount,
  shuffle,
  themeKey,
  vocabStars,
  wordsOfSet,
  type Theme,
  type VocabWord,
} from './lib/vocab';
import Profiles, { HoldButton, ParentSettings } from './screens/Profiles';
import Shop from './screens/Shop';
import VocabRun, { type VocabItem } from './screens/VocabRun';
import VocabSets, { type VocabTab } from './screens/VocabSets';
import { buildSpecialRound, parseSpecial, resolveSpecial } from './lib/special';
import { themesFor, unitGrade } from './lib/grades';
import {
  buildRound,
  buildReview,
  loadPatterns,
  patternsFor,
  sentenceKey,
  wrongKey,
  type Pattern,
  type SentenceQuestion,
} from './lib/sentences';
import SentenceSets from './screens/SentenceSets';
import SentenceRun from './screens/SentenceRun';

setVolume(getVolume());

/** 複習一輪最多幾個字 */
const REVIEW_SIZE = 10;
/** 聽音選字找相似字的範圍：學到這一組為止的字，再多看後面一些；至少 600 個才找得到夠像的 */
const listenPool = (all: VocabWord[], set: number) => all.slice(0, Math.max(600, (set + 1) * SET_SIZE + 300));
/** 寶箱可能送的裝飾：便宜的那些 */
const CHEST_GIFTS = SHOP.filter((i) => i.price <= 75).map((i) => i.id);

type Screen =
  | { name: 'profiles' }
  | { name: 'hub' }
  | { name: 'phonics'; unit?: number }
  | { name: 'level'; level: Level; run: number }
  | { name: 'vocabSets'; mode: VocabMode; tab?: VocabTab }
  | { name: 'vocabRun'; mode: VocabMode; set: number; run: number }
  | { name: 'themeRun'; mode: VocabMode; themes: Theme[]; at: number; run: number }
  | { name: 'review'; items: VocabItem[]; run: number }
  | { name: 'special'; learn: VocabWord[]; items: VocabItem[]; known: Set<string>; run: number }
  | { name: 'sentenceSets' }
  | { name: 'sentenceRun'; patterns: Pattern[]; at: number; questions: SentenceQuestion[]; run: number }
  | { name: 'sentenceReview'; questions: SentenceQuestion[]; run: number }
  | { name: 'shop' }
  | { name: 'result'; stars: number; coins: number; back: Screen; replay?: () => void; next?: () => void };

export default function App() {
  const [avatar, setAvatar] = useState<string | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'profiles' });
  const [vocab, setVocab] = useState<VocabWord[] | null>(null);
  const played = useRef(0);
  const run = useRef(0);
  // 開始一輪要先載入詞庫（第一次要一點時間）：載完之前小朋友又點了別的，就不要再跳過去
  const starting = useRef(0);
  const [, setTick] = useState(0);
  // 進度被整份換掉（另一台裝置玩過、從存檔讀回來）：重畫，星星和金幣才會是新的
  useEffect(() => subscribeStore(() => setTick((t) => t + 1)), []);
  // 正在玩的小朋友被別台裝置刪掉或換了動物：回到選小朋友
  useEffect(() => {
    if (avatar && !listProfiles().includes(avatar)) {
      setAvatar(null);
      setScreen({ name: 'profiles' });
    }
  });

  const go = (s: Screen) => {
    starting.current++;
    stopAudio();
    setScreen(s);
  };
  /** 載入詞庫後再做 then；這段時間畫面換了（或又按了一次）就放棄 */
  const withVocab = <T,>(load: Promise<T>, then: (v: T) => void) => {
    const my = ++starting.current;
    void load.then((v) => {
      if (my === starting.current) then(v);
    });
  };
  const hub = () => go({ name: 'hub' });
  const startLevel = (level: Level) => {
    starting.current++;
    setScreen({ name: 'level', level, run: ++run.current });
  };
  const startSet = (mode: VocabMode, set: number) => {
    withVocab(loadVocab(), (all) => {
      setVocab(all);
      setScreen({ name: 'vocabRun', mode, set, run: ++run.current });
    });
  };

  /** 玩一個主題包 */
  const startTheme = (mode: VocabMode, id: string) => {
    withVocab(Promise.all([loadVocab(), packsFor(mode)]), ([all, allThemes]) => {
      // 只排這個年級看得到的主題包，「下一包」才不會跑到更高年級（補字母的題庫不分年級）
      const themes = avatar && mode !== 'spell' ? themesFor(allThemes, getGrade(avatar)) : allThemes;
      const at = themes.findIndex((t) => t.id === id);
      if (at < 0) return;
      setVocab(all);
      setScreen({ name: 'themeRun', mode, themes, at, run: ++run.current });
    });
  };

  /** 玩一個句型：只排這個年級看得到的句型，「下一包」才不會跑到更高年級 */
  const startSentence = (id: string) => {
    withVocab(loadPatterns(), (all) => {
      const patterns = avatar ? patternsFor(all, getGrade(avatar)) : all;
      const at = patterns.findIndex((p) => p.id === id);
      if (at < 0) return;
      setScreen({ name: 'sentenceRun', patterns, at, questions: buildRound(patterns[at]), run: ++run.current });
    });
  };

  /** 錯句本：挑最多一輪的句子，照當初錯的題型再考一次（不分年級：錯過的都要複習） */
  const startSentenceReview = () => {
    if (!avatar) return;
    withVocab(loadPatterns(), (all) => {
      const keys = new Set(all.flatMap((p) => p.items.map(wrongKey)));
      pruneSentenceWrong(avatar, (k) => keys.has(k));
      const questions = buildReview(getProfile(avatar).wrongSentences ?? {}, all);
      if (questions.length === 0) return;
      setScreen({ name: 'sentenceReview', questions, run: ++run.current });
    });
  };
  const onSentenceWrong = (q: SentenceQuestion) => {
    if (avatar) recordSentenceWrong(avatar, wrongKey(q.item), q.kind, q.pattern.id);
  };
  const onSentenceRight = (q: SentenceQuestion, firstTry: boolean) => {
    if (avatar && firstTry) clearSentenceWrong(avatar, wrongKey(q.item));
  };

  /** 從錯字本挑幾個字來複習；每個字照當初錯的題型出，選項從它原本那一組挑 */
  const startReview = () => {
    if (!avatar) return;
    withVocab(loadVocab(), (all) => {
      const wrong = getProfile(avatar).wrong ?? {};
      const index = new Map(all.map((w, i) => [w.word, i]));
      const items: VocabItem[] = [];
      for (const word of shuffle(Object.keys(wrong))) {
        const i = index.get(word);
        if (i === undefined) continue;
        const set = Math.floor(i / SET_SIZE);
        items.push({
          target: all[i],
          mode: wrong[word],
          pool: wrong[word] === 'listen' ? listenPool(all, set) : wordsOfSet(all, set),
        });
        if (items.length >= REVIEW_SIZE) break;
      }
      if (items.length === 0) return;
      setVocab(all);
      setScreen({ name: 'review', items, run: ++run.current });
    });
  };
  /** 考前練習：只用家長指定的那幾個字出題 */
  const startSpecial = () => {
    withVocab(loadVocab(), (all) => {
      const words = resolveSpecial(parseSpecial(getSpecialText()), all);
      if (words.length === 0) return;
      const { learn, items } = buildSpecialRound(words, all);
      setVocab(all);
      setScreen({
        name: 'special',
        learn,
        items,
        // 錯字本只認得詞庫裡的字
        known: new Set(words.filter((w) => w.known).map((w) => w.word)),
        run: ++run.current,
      });
    });
  };
  const finishRound = (coins: number, kind?: QuestKind) => {
    if (!avatar) return;
    addCoins(avatar, coins);
    addRound(avatar, kind);
    played.current++;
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
          onReview={startReview}
          onSpecial={startSpecial}
        />
      );
    case 'phonics':
      return screen.unit === undefined ? (
        <PhonicsUnits avatar={avatar} onBack={hub} onOpen={(unit) => go({ name: 'phonics', unit })} />
      ) : (
        <PhonicsLevels avatar={avatar} unit={screen.unit} onBack={() => go({ name: 'phonics' })} onStart={startLevel} />
      );
    case 'sentenceSets':
      return <SentenceSets avatar={avatar} onBack={hub} onStart={startSentence} onReview={startSentenceReview} />;
    case 'sentenceReview':
      return (
        <SentenceRun
          key={screen.run}
          questions={screen.questions}
          onExit={() => go({ name: 'sentenceSets' })}
          onWrong={onSentenceWrong}
          onRight={onSentenceRight}
          onFinish={(firstTry, total) => {
            // 複習錯過的句子：金幣加倍（跟錯字本一樣）
            const coins = coinsFor(firstTry, total) * 2;
            finishRound(coins);
            const left = Object.keys(getProfile(avatar).wrongSentences ?? {}).length;
            setScreen({
              name: 'result',
              stars: vocabStars(firstTry, total),
              coins,
              back: { name: 'sentenceSets' },
              replay: left > 0 ? startSentenceReview : undefined,
            });
          }}
        />
      );
    case 'sentenceRun': {
      const { patterns, at, questions } = screen;
      const pattern = patterns[at];
      const next = patterns[at + 1];
      return (
        <SentenceRun
          key={screen.run}
          questions={questions}
          onExit={() => go({ name: 'sentenceSets' })}
          onWrong={onSentenceWrong}
          onRight={onSentenceRight}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            const coins = coinsFor(firstTry, total);
            recordSentenceStars(avatar, sentenceKey(pattern.id), stars);
            finishRound(coins);
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'sentenceSets' },
              replay: () => startSentence(pattern.id),
              next: next ? () => startSentence(next.id) : undefined,
            });
          }}
        />
      );
    }
    case 'shop':
      return <Shop avatar={avatar} onBack={hub} />;
    case 'vocabSets':
      return (
        <VocabSets
          avatar={avatar}
          mode={screen.mode}
          tab={screen.tab}
          onBack={hub}
          onStart={(set) => startSet(screen.mode, set)}
          onTheme={(id) => startTheme(screen.mode, id)}
        />
      );
    case 'level': {
      const { level } = screen;
      const after = levels[levels.findIndex((l) => l.id === level.id) + 1];
      // 下一關屬於更高年級的單元就不接下去
      const next = after && unitGrade(after.unit) <= getGrade(avatar) ? after : undefined;
      return (
        <LevelScreen
          key={screen.run}
          avatar={avatar}
          level={level}
          onExit={() => go({ name: 'phonics', unit: level.unit })}
          onFinish={(firstTry) => {
            const stars = starsFor(firstTry);
            const coins = coinsFor(firstTry, QUESTIONS_PER_LEVEL);
            recordStars(avatar, level.id, stars);
            finishRound(coins, 'phonics');
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'phonics', unit: level.unit },
              replay: () => startLevel(level),
              next: next ? () => startLevel(next) : undefined,
            });
          }}
        />
      );
    }
    case 'vocabRun': {
      const { mode, set } = screen;
      if (!vocab) return <div className="screen center"><Emoji e="⏳" /></div>;
      const hasNext = set + 1 < setCount(vocab.length);
      const words = wordsOfSet(vocab, set);
      return (
        <VocabRun
          key={screen.run}
          learn={mode === 'cards' ? words : undefined}
          // 聽音選字的選項從「學到這裡為止的字」裡找長得像的；單字題的選項用同一組的字
          items={words.map((target) => ({ target, mode, pool: mode === 'listen' ? listenPool(vocab, set) : words }))}
          onExit={() => go({ name: 'vocabSets', mode, tab: 'all' })}
          onWrong={(item) => recordVocabWrong(avatar, item.target.word, item.mode)}
          onRight={(item, firstTry) => firstTry && clearVocabWrong(avatar, item.target.word)}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            const coins = coinsFor(firstTry, total);
            recordVocabStars(avatar, mode, set, stars);
            finishRound(coins, questOf(mode));
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'vocabSets', mode, tab: 'all' },
              replay: () => startSet(mode, set),
              next: hasNext ? () => startSet(mode, set + 1) : undefined,
            });
          }}
        />
      );
    }
    case 'themeRun': {
      const { mode, themes, at } = screen;
      if (!vocab) return <div className="screen center"><Emoji e="⏳" /></div>;
      const theme = themes[at];
      const words = theme.words;
      const next = themes[at + 1];
      // 聽音選字的選項：這一包的字加上最常用的字，從裡面找長得像的
      const mine = new Set(words.map((w) => w.word.toLowerCase()));
      const pool = mode === 'listen' ? [...words, ...vocab.slice(0, 600).filter((w) => !mine.has(w.word.toLowerCase()))] : words;
      return (
        <VocabRun
          key={screen.run}
          learn={mode === 'cards' ? words : undefined}
          items={words.map((target) => ({ target, mode, pool }))}
          onExit={() => go({ name: 'vocabSets', mode, tab: 'themes' })}
          // 這一包另外指定中文的字（May=五月）詞庫裡是別的意思，不進錯字本
          onWrong={(item) => !item.target.plain && recordVocabWrong(avatar, item.target.word, item.mode)}
          onRight={(item, firstTry) => firstTry && clearVocabWrong(avatar, item.target.word)}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            const coins = coinsFor(firstTry, total);
            recordVocabStars(avatar, mode, themeKey(theme.id), stars);
            finishRound(coins, questOf(mode));
            setScreen({
              name: 'result',
              stars,
              coins,
              back: { name: 'vocabSets', mode, tab: 'themes' },
              replay: () => startTheme(mode, theme.id),
              next: next ? () => startTheme(mode, next.id) : undefined,
            });
          }}
        />
      );
    }
    case 'review':
      return (
        <VocabRun
          key={screen.run}
          items={screen.items}
          onExit={hub}
          onWrong={(item) => recordVocabWrong(avatar, item.target.word, item.mode)}
          onRight={(item, firstTry) => firstTry && clearVocabWrong(avatar, item.target.word)}
          onFinish={(firstTry, total) => {
            // 複習錯過的字：金幣加倍
            const coins = coinsFor(firstTry, total) * 2;
            finishRound(coins);
            const left = Object.keys(getProfile(avatar).wrong ?? {}).length;
            setScreen({
              name: 'result',
              stars: vocabStars(firstTry, total),
              coins,
              back: { name: 'hub' },
              replay: left > 0 ? startReview : undefined,
            });
          }}
        />
      );
    case 'special': {
      const { known } = screen;
      return (
        <VocabRun
          key={screen.run}
          learn={screen.learn}
          items={screen.items}
          onExit={hub}
          onWrong={(item) => known.has(item.target.word) && recordVocabWrong(avatar, item.target.word, item.mode)}
          onRight={(item, firstTry) => firstTry && clearVocabWrong(avatar, item.target.word)}
          onFinish={(firstTry, total) => {
            const coins = coinsFor(firstTry, total);
            finishRound(coins);
            setScreen({
              name: 'result',
              stars: vocabStars(firstTry, total),
              coins,
              back: { name: 'hub' },
              replay: startSpecial,
            });
          }}
        />
      );
    }
    case 'result':
      return (
        <Result
          avatar={avatar}
          stars={screen.stars}
          coins={screen.coins}
          // 一次玩幾輪就請他休息（家長可以調；0 是不提醒）
          rest={getRestAfter() > 0 && played.current >= getRestAfter()}
          onHome={hub}
          onBack={() => go(screen.back)}
          onReplay={screen.replay}
          onNext={screen.next}
        />
      );
  }
}

/** 這種單字練習算今日任務的哪一關：補字母是加強練習，不算 */
const questOf = (mode: VocabMode): QuestKind | undefined => (mode === 'spell' ? undefined : mode);

/** 三種練習：首頁的三張大卡，也是今日任務的三關（各過一關才能開寶箱） */
const PLAYS: { kind: QuestKind; icon: string; zh: string; zhuyin: string; screen: Screen }[] = [
  { kind: 'phonics', icon: '🔤', zh: '發音', zhuyin: 'ㄈㄚ ㄧㄣ', screen: { name: 'phonics' } },
  { kind: 'listen', icon: '👂', zh: '聽音選字', zhuyin: 'ㄊㄧㄥ ㄧㄣ ㄒㄩㄢˇ ㄗˋ', screen: { name: 'vocabSets', mode: 'listen' } },
  { kind: 'cards', icon: '📖', zh: '單字', zhuyin: 'ㄉㄢ ㄗˋ', screen: { name: 'vocabSets', mode: 'cards' } },
];

/** 首頁：一邊是「我」（角色、金幣、星星、商店），一邊是「今天要做的事」（三種練習與加強練習） */
function Hub({
  avatar,
  onSwitch,
  onChangeAvatar,
  onOpen,
  onReview,
  onSpecial,
}: {
  avatar: string;
  onSwitch: () => void;
  onChangeAvatar: (to: string) => void;
  onOpen: (s: Screen) => void;
  onReview: () => void;
  onSpecial: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  const [, refresh] = useState(0);
  const [reward, setReward] = useState<ChestReward | null>(null);
  // 先在背景載入詞庫：點錯字本、考前練習時馬上就能開始。
  // 順便把詞庫裡已經沒有的字從錯字本拿掉，免得按鈕顯示有字、點了卻沒反應
  useEffect(() => {
    let alive = true;
    void loadVocab().then((all) => {
      const known = new Set(all.map((w) => w.word));
      if (alive && pruneVocabWrong(avatar, (w) => known.has(w)) > 0) refresh((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [avatar]);
  const profile = getProfile(avatar);
  const coins = profile.coins ?? 0;
  const wrongCount = Object.keys(profile.wrong ?? {}).length;
  // 家長有設定考前練習的字才顯示入口
  const specialCount = parseSpecial(getSpecialText()).length;
  const daily = getDaily(avatar);
  // 今日任務：發音、聽音選字、單字各過一關
  const questDone = isQuestDone(daily.done);
  const left = PLAYS.filter((p) => !daily.done.includes(p.kind));
  // 還沒過的第一關：卡片上會有提示，小朋友不用想先玩哪個
  const next = left[0]?.kind;
  const chestReady = questDone && !daily.claimed;
  const openChest = () => {
    const r = claimChest(avatar, CHEST_GIFTS);
    if (r) {
      chime();
      setReward(r);
    }
  };
  return (
    <div className="screen home">
      <aside className="home-me">
        <button className="round home-back" onClick={onSwitch} aria-label="回上一頁：選小朋友">
          <span className="back-arrow" aria-hidden="true" />
        </button>
        <button className="home-char" onClick={() => setPicking(true)} aria-label="換動物或換人">
          <Character avatar={avatar} size="var(--home-char)" />
        </button>
        <div className="home-wallet">
          <div className="coins" aria-label={`金幣 ${coins}`}>
            <Emoji e="🪙" /> {coins}
          </div>
          <div className="total-stars" aria-label={`星星 ${totalStars(avatar)}`}>
            <Emoji e="⭐" /> {totalStars(avatar)}
          </div>
        </div>
        <button className="home-shop" onClick={() => onOpen({ name: 'shop' })}>
          <span className="emoji"><Emoji e="🛍️" /></span>
          <Zhuyin text="商店" zhuyin="ㄕㄤ ㄉㄧㄢˋ" />
        </button>
      </aside>
      <main className="home-today">
        <header className="home-head">
          <Zhuyin text="今日任務" zhuyin="ㄐㄧㄣ ㄖˋ ㄖㄣˋ ㄨˋ" />
          <button
            className={'chest-track' + (chestReady ? ' ready' : '') + (daily.claimed ? ' claimed' : '')}
            disabled={!chestReady}
            onClick={openChest}
            aria-label={
              daily.claimed
                ? '今天的寶箱已經開過了'
                : questDone
                  ? '打開今天的寶箱'
                  : `今天的任務：發音、聽音選字、單字各過一關，還差 ${left.map((p) => p.zh).join('、')}`
            }
          >
            {PLAYS.map((p) => (
              <span key={p.kind} className={'chest-seg' + (daily.done.includes(p.kind) ? ' on' : '')} />
            ))}
            <span className="chest-box emoji"><Emoji e={daily.claimed ? '✅' : '🎁'} /></span>
          </button>
          <HoldButton inline onHold={() => setSettings(true)} />
          <FullscreenButton />
        </header>
        <div className="home-plays">
          {PLAYS.map((p) => {
            const done = daily.done.includes(p.kind);
            const state = done ? ' done' : p.kind === next ? ' next' : '';
            return (
              <button
                key={p.kind}
                className={`play-card k-${p.kind}${state}`}
                onClick={() => onOpen(p.screen)}
                aria-label={p.zh + (done ? '（今天過關了）' : p.kind === next ? '（下一關）' : '')}
              >
                <span className="emoji"><Emoji e={p.icon} /></span>
                <Zhuyin text={p.zh} zhuyin={p.zhuyin} />
                {state && <span className="play-mark" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className={'home-extra ' + (specialCount > 0 ? 'n4' : 'n3')}>
          <button className="extra-card sentence" onClick={() => onOpen({ name: 'sentenceSets' })} aria-label="句子">
            <span className="emoji"><Emoji e="💬" /></span>
            <Zhuyin text="句子" zhuyin="ㄐㄩˋ ˙ㄗ" />
          </button>
          <button className="extra-card spell" onClick={() => onOpen({ name: 'vocabSets', mode: 'spell' })} aria-label="補字母">
            <span className="emoji"><Emoji e="🔡" /></span>
            <Zhuyin text="補字母" zhuyin="ㄅㄨˇ ㄗˋ ㄇㄨˇ" />
          </button>
          {specialCount > 0 && (
            <button className="extra-card special" onClick={onSpecial} aria-label={`考前練習：練習指定的 ${specialCount} 個字`}>
              <span className="emoji"><Emoji e="🌟" /></span>
              <Zhuyin text="考前練習" zhuyin="ㄎㄠˇ ㄑㄧㄢˊ ㄌㄧㄢˋ ㄒㄧˊ" />
              <span className="review-count">{specialCount}</span>
            </button>
          )}
          <button
            className={'extra-card' + (wrongCount === 0 ? ' empty' : '')}
            disabled={wrongCount === 0}
            onClick={onReview}
            aria-label={wrongCount > 0 ? `錯字本：複習錯過的字，還有 ${wrongCount} 個` : '錯字本：現在沒有錯過的字'}
          >
            <span className="emoji"><Emoji e="📕" /></span>
            <Zhuyin text="錯字本" zhuyin="ㄘㄨㄛˋ ㄗˋ ㄅㄣˇ" />
            <span className="review-count">{wrongCount > 0 ? wrongCount : '✓'}</span>
          </button>
        </div>
      </main>
      {reward && (
        <div className="sheet-backdrop" onClick={() => setReward(null)}>
          <button className="chest-reward" aria-label="收下">
            <span className="chest-open"><Emoji e="🎁" /></span>
            <span className="chest-prize">
              {'coins' in reward ? (
                <>
                  +{reward.coins} <Emoji e="🪙" />
                </>
              ) : (
                <Emoji e={shopItem(reward.item)?.emoji ?? '🎀'} />
              )}
            </span>
          </button>
        </div>
      )}
      {settings && (
        <ParentSettings
          kids={listProfiles()}
          onChange={() => {
            // 在設定裡把自己刪掉了：回選人頁
            if (!listProfiles().includes(avatar)) onSwitch();
            else refresh((n) => n + 1);
          }}
          onClose={() => setSettings(false)}
        />
      )}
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

/**
 * 發音：先選單元。只列這個年級（含更低年級）的單元。
 * 這個年級的單元要照順序過：前一個單元每一關都過了才打開，第一個一定打開；
 * 更低年級的單元當複習，全部打開（3-4 年級才開始用的小朋友不用先過完 1-2 年級）。
 */
function PhonicsUnits({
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

function PhonicsLevels({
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
            <Emoji e="👥" />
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
    <div className="screen play k-phonics">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="離開">
          <Emoji e="🏠" />
        </button>
        <div className="dots">
          {questions.map((_, i) => (
            <span key={i} className={'dot' + (i < index ? ' done' : i === index ? ' now' : '')} />
          ))}
        </div>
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

function Result({
  avatar,
  stars,
  coins,
  rest,
  onHome,
  onBack,
  onReplay,
  onNext,
}: {
  avatar: string;
  stars: number;
  coins: number;
  rest: boolean;
  onHome: () => void;
  onBack: () => void;
  onReplay?: () => void;
  onNext?: () => void;
}) {
  useEffect(() => {
    void playSeq(rest ? [promptClip('done'), promptClip('rest')] : [promptClip('great'), promptClip('done')]);
  }, [rest]);

  return (
    <div className="screen center">
      <div className="result-card">
        <div className="result-me">
          <Character avatar={avatar} size="var(--result-char)" />
        </div>
        <div className="result-main">
          <div className="result-stars">
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= stars ? 'star big on' : 'star big'} style={{ animationDelay: `${n * 0.25}s` }}>
                ★
              </span>
            ))}
          </div>
          <div className="result-coins" aria-label={`得到 ${coins} 個金幣`}>
            +{coins} <Emoji e="🪙" />
          </div>
          {rest && <div className="rest"><Emoji e="🌙" /></div>}
          <div className="result-actions">
            <button className="round large" onClick={rest ? onHome : onBack} aria-label={rest ? '回首頁' : '回選單'}>
              <Emoji e="🏠" />
            </button>
            {!rest && onReplay && (
              <button className="round large" onClick={onReplay} aria-label="再玩一次">
                <Emoji e="🔁" />
              </button>
            )}
            {!rest && onNext && (
              <button className="round large primary" onClick={onNext} aria-label="下一關">
                ▶
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
