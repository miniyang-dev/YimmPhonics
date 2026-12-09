// 畫面切換與開局：決定現在顯示哪個畫面、開始一輪要先準備什麼、一輪結束後記分數和金幣。
// 各畫面本身在 screens/ 底下。
import { useEffect, useRef, useState } from 'react';
import { levels, type Level } from './data';
import { setVolume, stopAudio } from './lib/audio';
import { QUESTIONS_PER_LEVEL } from './lib/quiz';
import { coinsFor } from './lib/shop';
import { VOCAB_MODES } from './lib/modes';
import {
  addCoins,
  addRound,
  clearSentenceWrong,
  clearVocabWrong,
  getGrade,
  getProfile,
  getRestAfter,
  getSpecialText,
  getVolume,
  listProfiles,
  pruneSentenceWrong,
  recordSentenceStars,
  recordSentenceWrong,
  recordStars,
  recordVocabStars,
  recordVocabWrong,
  renameProfile,
  subscribeStore,
  type QuestKind,
  type VocabMode,
} from './lib/storage';
import {
  SET_SIZE,
  commonPool,
  listenPool,
  loadVocab,
  packsFor,
  setCount,
  themeKey,
  vocabStars,
  wordsOfSet,
  type VocabItem,
  type VocabWord,
} from './lib/vocab';
import { shuffle } from './lib/random';
import { buildSpecialRound, parseSpecial, resolveSpecial } from './lib/special';
import { themesFor, unitGrade } from './lib/grades';
import {
  buildRound,
  buildReview,
  loadPatterns,
  patternsFor,
  sentenceKey,
  wrongKey,
  type SentenceQuestion,
} from './lib/sentences';
import { Loading } from './components/ui';
import Profiles from './screens/Profiles';
import Hub from './screens/Hub';
import { LevelScreen, PhonicsLevels, PhonicsUnits } from './screens/Phonics';
import Result from './screens/Result';
import Shop from './screens/Shop';
import VocabRun from './screens/VocabRun';
import VocabSets from './screens/VocabSets';
import SentenceSets from './screens/SentenceSets';
import SentenceRun from './screens/SentenceRun';
import type { Screen } from './screens/types';

setVolume(getVolume());

/** 複習一輪最多幾個字 */
const REVIEW_SIZE = 10;

/** 一輪結束要記的東西 */
type RoundEnd = {
  stars: number;
  coins: number;
  /** 算今日任務的哪一關（複習、加強練習不算） */
  quest?: QuestKind;
  /** 結算畫面「回選單」回到哪裡 */
  back: Screen;
  replay?: () => void;
  next?: () => void;
};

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
  /** 載入題庫後再做 then；這段時間畫面換了（或又按了一次）就放棄 */
  const withData = <T,>(load: Promise<T>, then: (v: T) => void) => {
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
    withData(loadVocab(), (all) => {
      setVocab(all);
      setScreen({ name: 'vocabRun', mode, set, run: ++run.current });
    });
  };
  /** 玩一個主題包 */
  const startTheme = (mode: VocabMode, id: string) => {
    withData(Promise.all([loadVocab(), packsFor(mode)]), ([all, allThemes]) => {
      // 只排這個年級看得到的主題包，「下一包」才不會跑到更高年級（補字母的題庫不分年級）
      const themes = avatar && VOCAB_MODES[mode].byGrade ? themesFor(allThemes, getGrade(avatar)) : allThemes;
      const at = themes.findIndex((t) => t.id === id);
      if (at < 0) return;
      setVocab(all);
      setScreen({ name: 'themeRun', mode, themes, at, run: ++run.current });
    });
  };
  /** 玩一個句型：只排這個年級看得到的句型，「下一包」才不會跑到更高年級 */
  const startSentence = (id: string) => {
    withData(loadPatterns(), (all) => {
      const patterns = avatar ? patternsFor(all, getGrade(avatar)) : all;
      const at = patterns.findIndex((p) => p.id === id);
      if (at < 0) return;
      setScreen({ name: 'sentenceRun', patterns, at, questions: buildRound(patterns[at]), run: ++run.current });
    });
  };
  /** 錯句本：挑最多一輪的句子，照當初錯的題型再考一次（不分年級：錯過的都要複習） */
  const startSentenceReview = () => {
    if (!avatar) return;
    withData(loadPatterns(), (all) => {
      const keys = new Set(all.flatMap((p) => p.items.map(wrongKey)));
      pruneSentenceWrong(avatar, (k) => keys.has(k));
      const questions = buildReview(getProfile(avatar).wrongSentences ?? {}, all);
      if (questions.length === 0) return;
      setScreen({ name: 'sentenceReview', questions, run: ++run.current });
    });
  };
  /** 從錯字本挑幾個字來複習；每個字照當初錯的題型出，選項從它原本那一組挑 */
  const startReview = () => {
    if (!avatar) return;
    withData(loadVocab(), (all) => {
      const items = reviewItems(getProfile(avatar).wrong ?? {}, all);
      if (items.length === 0) return;
      setVocab(all);
      setScreen({ name: 'review', items, run: ++run.current });
    });
  };
  /** 考前練習：只用家長指定的那幾個字出題 */
  const startSpecial = () => {
    withData(loadVocab(), (all) => {
      const words = resolveSpecial(parseSpecial(getSpecialText()), all);
      if (words.length === 0) return;
      const { learn, items } = buildSpecialRound(words, all);
      setVocab(all);
      // 錯字本只認得詞庫裡的字
      const known = new Set(words.filter((w) => w.known).map((w) => w.word));
      setScreen({ name: 'special', learn, items, known, run: ++run.current });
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

  /** 一輪結束：加金幣、算一輪，然後顯示結算畫面 */
  const endRound = ({ stars, coins, quest, back, replay, next }: RoundEnd) => {
    addCoins(avatar, coins);
    addRound(avatar, quest);
    played.current++;
    setScreen({ name: 'result', stars, coins, back, replay, next });
  };
  // 單字題答對、答錯時的錯字本：ok 回傳 false 的字不進錯字本（家長另外指定中文的字、詞庫沒有的字）
  const vocabBook = (ok: (item: VocabItem) => boolean = () => true) => ({
    onWrong: (item: VocabItem) => ok(item) && recordVocabWrong(avatar, item.target.word, item.mode),
    onRight: (item: VocabItem, firstTry: boolean) => firstTry && clearVocabWrong(avatar, item.target.word),
  });
  const sentenceBook = {
    onWrong: (q: SentenceQuestion) => recordSentenceWrong(avatar, wrongKey(q.item), q.kind, q.pattern.id),
    onRight: (q: SentenceQuestion, firstTry: boolean) => firstTry && clearSentenceWrong(avatar, wrongKey(q.item)),
  };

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
            const stars = vocabStars(firstTry, QUESTIONS_PER_LEVEL);
            recordStars(avatar, level.id, stars);
            endRound({
              stars,
              coins: coinsFor(firstTry, QUESTIONS_PER_LEVEL),
              quest: 'phonics',
              back: { name: 'phonics', unit: level.unit },
              replay: () => startLevel(level),
              next: next ? () => startLevel(next) : undefined,
            });
          }}
        />
      );
    }
    case 'sentenceSets':
      return <SentenceSets avatar={avatar} onBack={hub} onStart={startSentence} onReview={startSentenceReview} />;
    case 'sentenceRun': {
      const { patterns, at, questions } = screen;
      const pattern = patterns[at];
      const next = patterns[at + 1];
      return (
        <SentenceRun
          key={screen.run}
          questions={questions}
          onExit={() => go({ name: 'sentenceSets' })}
          {...sentenceBook}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            recordSentenceStars(avatar, sentenceKey(pattern.id), stars);
            endRound({
              stars,
              coins: coinsFor(firstTry, total),
              back: { name: 'sentenceSets' },
              replay: () => startSentence(pattern.id),
              next: next ? () => startSentence(next.id) : undefined,
            });
          }}
        />
      );
    }
    case 'sentenceReview':
      return (
        <SentenceRun
          key={screen.run}
          questions={screen.questions}
          onExit={() => go({ name: 'sentenceSets' })}
          {...sentenceBook}
          onFinish={(firstTry, total) => {
            const left = Object.keys(getProfile(avatar).wrongSentences ?? {}).length;
            endRound({
              stars: vocabStars(firstTry, total),
              // 複習錯過的句子：金幣加倍（跟錯字本一樣）
              coins: coinsFor(firstTry, total) * 2,
              back: { name: 'sentenceSets' },
              replay: left > 0 ? startSentenceReview : undefined,
            });
          }}
        />
      );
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
    case 'vocabRun': {
      const { mode, set } = screen;
      if (!vocab) return <Loading />;
      const words = wordsOfSet(vocab, set);
      const hasNext = set + 1 < setCount(vocab.length);
      return (
        <VocabRun
          key={screen.run}
          learn={mode === 'cards' ? words : undefined}
          // 聽音選字的選項從「學到這裡為止的字」裡找長得像的；單字題的選項用同一組的字
          items={words.map((target) => ({ target, mode, pool: mode === 'listen' ? listenPool(vocab, set) : words }))}
          onExit={() => go({ name: 'vocabSets', mode, tab: 'all' })}
          {...vocabBook()}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            recordVocabStars(avatar, mode, set, stars);
            endRound({
              stars,
              coins: coinsFor(firstTry, total),
              quest: VOCAB_MODES[mode].quest,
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
      if (!vocab) return <Loading />;
      const theme = themes[at];
      const words = theme.words;
      const next = themes[at + 1];
      // 聽音選字的選項：這一包的字加上最常用的字，從裡面找長得像的
      const pool = mode === 'listen' ? [...words, ...commonPool(vocab, words)] : words;
      return (
        <VocabRun
          key={screen.run}
          learn={mode === 'cards' ? words : undefined}
          items={words.map((target) => ({ target, mode, pool }))}
          onExit={() => go({ name: 'vocabSets', mode, tab: 'themes' })}
          // 這一包另外指定中文的字（May=五月）詞庫裡是別的意思，不進錯字本
          {...vocabBook((item) => !item.target.plain)}
          onFinish={(firstTry, total) => {
            const stars = vocabStars(firstTry, total);
            recordVocabStars(avatar, mode, themeKey(theme.id), stars);
            endRound({
              stars,
              coins: coinsFor(firstTry, total),
              quest: VOCAB_MODES[mode].quest,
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
          {...vocabBook()}
          onFinish={(firstTry, total) => {
            const left = Object.keys(getProfile(avatar).wrong ?? {}).length;
            endRound({
              stars: vocabStars(firstTry, total),
              // 複習錯過的字：金幣加倍
              coins: coinsFor(firstTry, total) * 2,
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
          {...vocabBook((item) => known.has(item.target.word))}
          onFinish={(firstTry, total) => {
            endRound({ stars: vocabStars(firstTry, total), coins: coinsFor(firstTry, total), back: { name: 'hub' }, replay: startSpecial });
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

/** 錯字本複習的題目：最多 REVIEW_SIZE 個字，每個字照當初錯的題型出，選項從它原本那一組挑 */
function reviewItems(wrong: Record<string, VocabMode>, all: VocabWord[]): VocabItem[] {
  const index = new Map(all.map((w, i) => [w.word, i]));
  const items: VocabItem[] = [];
  for (const word of shuffle(Object.keys(wrong))) {
    const i = index.get(word);
    if (i === undefined) continue;
    const set = Math.floor(i / SET_SIZE);
    const mode = wrong[word];
    items.push({ target: all[i], mode, pool: mode === 'listen' ? listenPool(all, set) : wordsOfSet(all, set) });
    if (items.length >= REVIEW_SIZE) break;
  }
  return items;
}
