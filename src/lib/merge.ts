// 兩台裝置都玩過、各自有還沒寫進存檔的進度時，把兩邊合在一起（lib/sync.ts 用）。
// 原則是「不讓小朋友吃虧」：星星、答過幾次取大的，買過的東西取聯集；
// 設定、穿戴這類「選擇」以比較晚改的那邊為準。
import type { Profile, Store } from './storage';

type Nums = Record<string, number>;
const maxOf = (a: Nums | undefined, b: Nums | undefined): Nums => {
  const out: Nums = { ...(b ?? {}) };
  for (const [k, v] of Object.entries(a ?? {})) out[k] = Math.max(v, out[k] ?? 0);
  return out;
};
const union = <T>(a: T[] | undefined, b: T[] | undefined): T[] => [...new Set([...(a ?? []), ...(b ?? [])])];

function mergeDaily(a: Profile['daily'], b: Profile['daily']): Profile['daily'] {
  if (!a || !b) return a ?? b;
  if (a.date !== b.date) return a.date > b.date ? a : b;
  return {
    date: a.date,
    rounds: Math.max(a.rounds, b.rounds),
    claimed: !!(a.claimed || b.claimed),
    done: union(a.done, b.done),
  };
}

/** 每天答錯的紀錄：同一天同一項取大的（兩邊都有的那幾次不要算兩遍） */
function mergeSlips(a: Profile['slips'], b: Profile['slips']): Profile['slips'] {
  if (!a || !b) return a ?? b;
  const out: NonNullable<Profile['slips']> = {};
  for (const day of union(Object.keys(a), Object.keys(b)).sort().slice(-14)) {
    const d: (typeof out)[string] = {};
    for (const kind of ['w', 's', 'a'] as const) {
      if (a[day]?.[kind] || b[day]?.[kind]) d[kind] = maxOf(a[day]?.[kind], b[day]?.[kind]);
    }
    out[day] = d;
  }
  return out;
}

/** newer 是比較晚改的那一份 */
function mergeProfile(newer: Profile, older: Profile): Profile {
  const sounds: Profile['sounds'] = { ...older.sounds };
  for (const [k, v] of Object.entries(newer.sounds)) {
    if (!sounds[k] || v.seen >= sounds[k].seen) sounds[k] = v;
  }
  const vocab: Profile['vocab'] = {};
  for (const mode of ['listen', 'cards', 'spell'] as const) {
    if (newer.vocab?.[mode] || older.vocab?.[mode]) vocab[mode] = maxOf(newer.vocab?.[mode], older.vocab?.[mode]);
  }
  return {
    ...older,
    ...newer,
    stars: maxOf(newer.stars, older.stars),
    sounds,
    coins: Math.max(newer.coins ?? 0, older.coins ?? 0),
    owned: union(newer.owned, older.owned),
    wearing: newer.wearing ?? older.wearing,
    // 年級是家長的選擇：比較晚改的那邊沒選過，就用另一邊選的
    grade: newer.grade ?? older.grade,
    vocab,
    sentences: maxOf(newer.sentences, older.sentences),
    // 錯字本兩邊的字都留：多複習一次沒關係，漏掉才可惜
    wrong: { ...(older.wrong ?? {}), ...(newer.wrong ?? {}) },
    misses: maxOf(newer.misses, older.misses),
    wrongSentences: { ...(older.wrongSentences ?? {}), ...(newer.wrongSentences ?? {}) },
    daily: mergeDaily(newer.daily, older.daily),
    days: maxOf(newer.days, older.days),
    slips: mergeSlips(newer.slips, older.slips),
  };
}

/** 合併兩份進度。小朋友的順序以比較晚改的那份為準，只在另一份有的接在後面。 */
export function mergeStores(a: Store, b: Store): Store {
  const [newer, older] = (a.updatedAt ?? 0) >= (b.updatedAt ?? 0) ? [a, b] : [b, a];
  const profiles: Record<string, Profile> = {};
  for (const avatar of union(Object.keys(newer.profiles), Object.keys(older.profiles))) {
    const n = newer.profiles[avatar];
    const o = older.profiles[avatar];
    profiles[avatar] = n && o ? mergeProfile(n, o) : (n ?? o);
  }
  return { ...older, ...newer, profiles };
}
