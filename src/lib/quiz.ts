import { letters, words, type Level, type Word } from '../data';
import type { SoundStat } from './storage';

export type Question =
  | { kind: 'bubbles'; target: string; options: string[] }
  | { kind: 'blocks'; word: Word; tray: string[]; hint: boolean[] };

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
  // 泡泡的干擾項與積木的多餘字母只用這個單元教的字母
  const all = letters.filter((l) => l.unit <= level.unit).map((l) => l.letter);
  const half = QUESTIONS_PER_LEVEL / 2;

  // 聽音戳泡泡：主角字母至少一半，其餘從學過的音裡依答對率加權抽
  const targets: string[] = [];
  for (let i = 0; i < half; i++) {
    targets.push(i < half / 2 ? level.hero : weightedPick(level.known, (l) => weight(stats[l])));
  }
  const bubbles: Question[] = shuffle(targets).map((target) => ({
    kind: 'bubbles',
    target,
    options: shuffle([target, ...shuffle(all.filter((l) => l !== target)).slice(0, level.bubbles - 1)]),
  }));

  // 拼字積木：優先含主角字母的字。為了讓圖片一看就懂，單字會用到還沒教的字母，
  // 那些格子一律顯示淡淡的提示字母；前兩關連學過的字母也提示，後兩關不提示且多一個干擾字母。
  const pool = shuffle(words).sort(
    (a, b) => Number(b.sounds.includes(level.hero)) - Number(a.sounds.includes(level.hero)),
  );
  const blocks: Question[] = shuffle(pool.slice(0, half)).map((word) => {
    const extra = level.hint ? [] : shuffle(all.filter((l) => !word.sounds.includes(l))).slice(0, 1);
    return {
      kind: 'blocks',
      word,
      tray: shuffle([...word.sounds, ...extra]),
      hint: word.sounds.map((s) => level.hint || !level.known.includes(s)),
    };
  });

  return [...bubbles, ...blocks];
}

export function starsFor(firstTry: number): number {
  if (firstTry >= QUESTIONS_PER_LEVEL - 1) return 3;
  if (firstTry >= QUESTIONS_PER_LEVEL - 3) return 2;
  return 1;
}
