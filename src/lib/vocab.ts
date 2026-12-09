// 5000 個基礎單字（scripts/build-vocab.mjs 從 ECDICT 產生）。資料約 190KB，用到單字模式時才載入。
import { shuffle } from './random';
import type { VocabMode } from './storage';

export type VocabWord = {
  word: string;
  ipa: string;
  zh: string;
  zhuyin: string;
  emoji?: string;
  /** 不要配圖（家長自己改了中文意思，原本的照片可能對不上） */
  plain?: boolean;
};

/** 一組幾個字 */
export const SET_SIZE = 10;
/** 「常用字」：詞庫最前面這麼多個（詞庫照常用程度排） */
const COMMON_WORDS = 600;

/** 一題單字題：考哪個字、用哪種題型、選項從哪些字裡挑 */
export type VocabItem = { target: VocabWord; mode: VocabMode; pool: VocabWord[] };

/** 最常用的字扣掉 exclude 裡的（大小寫不分）：找相似字、湊選項用 */
export function commonPool(all: VocabWord[], exclude: { word: string }[]): VocabWord[] {
  const mine = new Set(exclude.map((w) => w.word.toLowerCase()));
  return all.slice(0, COMMON_WORDS).filter((w) => !mine.has(w.word.toLowerCase()));
}
/** 聽音選字找相似字的範圍：學到第 set 組為止的字，再多看後面一些；至少要有常用字那麼多才找得到夠像的 */
export const listenPool = (all: VocabWord[], set: number) => all.slice(0, Math.max(COMMON_WORDS, (set + 1) * SET_SIZE + 300));

/** 主題包：學校基本字依主題分成一包一包（scripts/vocab-themes.txt），一包玩一輪 */
export type Theme = { id: string; emoji: string; zh: string; zhuyin: string; words: VocabWord[] };
type RawTheme = { id: string; emoji: string; zh: string; zhuyin: string; words: (string | string[])[] };

/** 主題包裡的字換成詞庫的資料；另外指定中文的（May=五月、wig=假髮）用指定的，不配圖 */
function resolveThemes(raw: RawTheme[], index: Map<string, VocabWord>): Theme[] {
  return raw.map((t) => ({
    ...t,
    words: t.words.flatMap((e): VocabWord[] => {
      const [word, zh, zhuyin] = typeof e === 'string' ? [e] : e;
      const base = index.get(word.toLowerCase());
      // 照片和圖是配詞庫原本意思的，所以不顯示
      if (zh) return [{ ipa: '', ...base, word, zh, zhuyin, emoji: undefined, plain: true }];
      return base ? [base] : [];
    }),
  }));
}

let cache: Promise<{ all: VocabWord[]; themes: Theme[] }> | null = null;
function load() {
  cache ??= import('../data/vocab.json').then((m) => {
    const all = (m.default.words as string[][]).map(([word, ipa, zh, zhuyin, emoji]) => ({ word, ipa, zh, zhuyin, emoji }));
    const index = new Map(all.map((w) => [w.word.toLowerCase(), w]));
    const themes = resolveThemes((m.default as { themes?: RawTheme[] }).themes ?? [], index);
    return { all, themes };
  });
  return cache;
}
export function loadVocab(): Promise<VocabWord[]> {
  return load().then((d) => d.all);
}
export function loadThemes(): Promise<Theme[]> {
  return load().then((d) => d.themes);
}
/** 補字母的題庫（scripts/spell.txt）：格式跟主題包一樣，一包玩一輪 */
let spellCache: Promise<Theme[]> | null = null;
export function loadSpellPacks(): Promise<Theme[]> {
  spellCache ??= Promise.all([load(), import('../data/spell.json')]).then(([d, m]) =>
    resolveThemes(m.default.packs as RawTheme[], new Map(d.all.map((w) => [w.word.toLowerCase(), w]))),
  );
  return spellCache;
}
/** 這種練習用哪些主題包：補字母有自己的題庫（不分年級），其他的用單字主題包 */
export const packsFor = (mode: VocabMode) => (mode === 'spell' ? loadSpellPacks() : loadThemes());

export type SpellQuestion = { before: string; after: string; answer: string; options: string[] };
const VOWELS = ['a', 'e', 'i', 'o', 'u'];
/** 補字母：隨機挖掉一個母音，選項是答案加另外兩個母音。沒有母音、或不是單一個字的出不了（回傳 null） */
export function spellOf(word: string): SpellQuestion | null {
  if (!/^[a-z]+$/i.test(word)) return null;
  const at = shuffle([...word].flatMap((c, i) => (VOWELS.includes(c.toLowerCase()) ? [i] : [])))[0];
  if (at === undefined) return null;
  const answer = word[at].toLowerCase();
  const options = shuffle([answer, ...shuffle(VOWELS.filter((v) => v !== answer)).slice(0, 2)]);
  return { before: word.slice(0, at), after: word.slice(at + 1), answer, options };
}
/** 主題包的星星存在哪個欄位（跟編號的組別放在同一張表，用前綴分開） */
export const themeKey = (id: string) => 't:' + id;

export function setCount(total: number): number {
  return Math.ceil(total / SET_SIZE);
}
export function wordsOfSet(all: VocabWord[], set: number): VocabWord[] {
  return all.slice(set * SET_SIZE, (set + 1) * SET_SIZE);
}

// 意思太接近、看英文選中文時兩個都算對的字：不會同時出現在選項裡
const SYNONYMS = [
  'child kid', 'look see', 'say talk', 'no not', 'on over', 'out outside', 'learn study', 'nice great',
  'place area', 'sofa couch', 'boss shopkeeper', 'string rope', 'pin nail', 'earth world', 'country national',
  'foreign abroad', 'holiday vacation', 'ago past', 'smell taste', 'coat jacket', 'mouse rat', 'store shop',
  'market supermarket', 'boat ship', 'cup glass', 'run jog', 'motorcycle scooter', 'waiter waitress',
  'actor actress', 'loud noisy', 'course subject', 'little small', 'big large', 'happy glad', 'sad unhappy',
  'begin start', 'end finish', 'fast quick', 'gift present', 'speak talk', 'say speak', 'hear listen',
  'laugh smile', 'kid friend', 'beach sea', 'cousin relative',
].map((g) => g.split(' '));
const synonymOf = new Map<string, Set<string>>();
for (const g of SYNONYMS)
  for (const w of g) {
    const s = synonymOf.get(w) ?? new Set<string>();
    g.forEach((x) => x !== w && s.add(x));
    synonymOf.set(w, s);
  }

/** 兩個字的中文會不會讓人分不出來：一樣、去掉詞尾的「的」後一樣，或列在同義字裡 */
export function sameMeaning(a: VocabWord, b: VocabWord): boolean {
  if (synonymOf.get(a.word.toLowerCase())?.has(b.word.toLowerCase())) return true;
  const core = (w: VocabWord) => (w.zh.length > 1 ? w.zh.replace(/[的地]$/, '') : w.zh);
  return core(a) === core(b);
}

/** 每題的三個選項：正確答案＋同一組裡另外兩個（意思不能跟答案或彼此太像，免得兩個都對） */
export function optionsFor(target: VocabWord, set: VocabWord[]): VocabWord[] {
  const others = shuffle(set.filter((w) => w.word !== target.word && !sameMeaning(w, target)));
  const picked: VocabWord[] = [];
  for (const w of others) {
    if (picked.length >= 2) break;
    if (!picked.some((p) => sameMeaning(p, w))) picked.push(w);
  }
  return shuffle([target, ...picked]);
}

/** 兩個字差幾個字母（編輯距離） */
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

/**
 * 聽音選字的三個選項：正確答案＋兩個「長得像、聽起來也像」的字（cat / cap / cut），
 * 這樣不能只靠第一個字母猜。念起來一模一樣的字（two / too）不會拿來當選項。
 */
export function similarOptions(target: VocabWord, pool: VocabWord[]): VocabWord[] {
  const t = target.word.toLowerCase();
  const scored = pool
    .filter((w) => w.word.toLowerCase() !== t && !(w.ipa && w.ipa === target.ipa))
    .map((w) => {
      const x = w.word.toLowerCase();
      // 開頭一樣的更容易混淆，排前面一點
      return { w, d: distance(t, x) - (x[0] === t[0] ? 0.5 : 0) + Math.abs(x.length - t.length) * 0.25 };
    })
    .sort((a, b) => a.d - b.d);
  // 從最像的幾個裡隨機挑兩個，每次玩不會都一樣
  const picked = shuffle(scored.slice(0, 5)).slice(0, 2).map((s) => s.w);
  return shuffle([target, ...picked]);
}

export function vocabStars(firstTry: number, total: number): number {
  if (firstTry >= total - 1) return 3;
  if (firstTry >= total - 3) return 2;
  return 1;
}
