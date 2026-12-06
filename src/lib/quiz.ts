import { letters, sameSound, words, type Level, type Word } from '../data';
import type { SoundStat } from './storage';

export type Question =
  | { kind: 'bubbles'; target: string; options: string[] }
  | { kind: 'blocks'; word: Word; tray: string[]; hint: boolean[] };

/** 這個字要排的積木 */
export const tilesOf = (w: Word): string[] => w.spell ?? w.sounds;

export const QUESTIONS_PER_LEVEL = 8;

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 答對率低的音權重高：沒看過算 0.5，全錯的權重是全對的 4 倍 */
function weight(stat: SoundStat | undefined): number {
  const acc = stat && stat.seen > 0 ? stat.correct / stat.seen : 0.5;
  return 1 + 3 * (1 - acc);
}
function weightedPick<T>(items: T[], w: (t: T) => number): T {
  const total = items.reduce((s, t) => s + w(t), 0);
  let r = Math.random() * total;
  for (const t of items) {
    r -= w(t);
    if (r <= 0) return t;
  }
  return items[items.length - 1];
}

export function buildLevel(level: Level, stats: Record<string, SoundStat>): Question[] {
  // 泡泡的干擾項與積木的多餘字母：這個單元的音優先，不夠再用前面單元教過的
  const mine = letters.filter((l) => l.unit === level.unit).map((l) => l.letter);
  const earlier = letters.filter((l) => l.unit < level.unit).map((l) => l.letter);
  const all = [...mine, ...earlier];
  const half = QUESTIONS_PER_LEVEL / 2;
  /** 挑 n 個跟 avoid 裡每個音都分得出來、彼此也分得出來的音 */
  const distractors = (avoid: string[], n: number): string[] => {
    const picked: string[] = [];
    for (const l of [...shuffle(mine), ...shuffle(earlier)]) {
      if (picked.length >= n) break;
      if ([...avoid, ...picked].some((x) => sameSound(x, l))) continue;
      picked.push(l);
    }
    return picked;
  };

  // 聽音戳泡泡：一半是這一關的主角字母，另一半從這個單元的其他字母裡抽
  // （答對率低的音權重高），而且同一關裡盡量不重複，才不會整關都在找同一個字母。
  const targets: string[] = [];
  for (let i = 0; i < half; i++) {
    if (i < half / 2) {
      targets.push(level.hero);
      continue;
    }
    // 第一個從這個單元抽，第二個從所有教過的音裡抽（順便複習前面的單元）
    const from = i === half / 2 && mine.length > 1 ? mine : all;
    const others = from.filter((l) => l !== level.hero);
    const fresh = others.filter((l) => !targets.some((t) => sameSound(t, l)));
    targets.push(weightedPick(fresh.length ? fresh : others, (l) => weight(stats[l])));
  }
  const bubbles: Question[] = shuffle(targets).map((target) => ({
    kind: 'bubbles',
    target,
    options: shuffle([target, ...distractors([target], level.bubbles - 1)]),
  }));

  // 拼字積木：優先含主角字母的字。為了讓圖片一看就懂，單字會用到還沒教的字母，
  // 那些格子一律顯示淡淡的提示字母；前兩關連學過的字母也提示，後兩關不提示且多一個干擾字母。
  // 先用這個單元的字，不夠再拿前面單元的字來補。
  const rank = (w: Word) => Number(w.sounds.includes(level.hero)) * 2 + Number(w.unit === level.unit);
  const pool = shuffle(words.filter((w) => w.unit <= Math.max(level.unit, 1))).sort((a, b) => rank(b) - rank(a));
  const blocks: Question[] = shuffle(pool.slice(0, half)).map((word) => {
    const tiles = tilesOf(word);
    // 多的那一塊不用 a_e 這種寫法（積木是一個字母一塊，放進來只會混淆），也不能跟要念的音同音
    const extra = level.hint ? [] : distractors([...tiles, ...word.sounds], 3).filter((l) => !l.includes('_')).slice(0, 1);
    return {
      kind: 'blocks',
      word,
      tray: shuffle([...tiles, ...extra]),
      // 不發音的那一塊（字尾的 e）一律提示：這是要他看出規則，不是要他猜
      hint: tiles.map((s, i) => level.hint || !level.known.includes(s) || word.says?.[i] === ''),
    };
  });

  return [...bubbles, ...blocks];
}

export function starsFor(firstTry: number): number {
  if (firstTry >= QUESTIONS_PER_LEVEL - 1) return 3;
  if (firstTry >= QUESTIONS_PER_LEVEL - 3) return 2;
  return 1;
}
