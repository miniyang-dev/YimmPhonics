// 兩台裝置都玩過、各自有還沒寫進存檔的進度時，把兩邊合在一起（lib/sync.ts 用）。
//
// 有「共同基準」（上次跟存檔一致時的那一份，lib/storage.ts getSyncBase）時做三方合併：
//   - 次數、金幣這類會累加的：存檔的值 ＋ 這台自己加減的量（兩台各賺 5 枚，合起來是 10 枚；花掉的也扣得掉）
//   - 年級、穿戴這類「選擇」：這台有改過就用這台的，沒改過就用存檔的
//   - 錯字本：這台新加的加進去、這台訂正掉的拿掉
//   - 小朋友：任何一邊刪掉（或換動物）的就不要再出現
// 沒有基準（舊版、第一次同步）時退回兩方合併：星星、次數取大的，買過的東西取聯集，選擇以比較晚改的那邊為準。
// 不管哪一種，星星都取大的、買過的東西都取聯集：不讓小朋友吃虧。
import { DAY_KEEP, SLIP_DAYS, keepRecent, type Profile, type SlipKind, type Store, type VocabMode } from './storage';

type Nums = Record<string, number>;
const VOCAB_MODES: VocabMode[] = ['listen', 'cards', 'spell'];
const SLIP_KINDS: SlipKind[] = ['w', 's', 'a'];

const union = <T>(a: T[] | undefined, b: T[] | undefined): T[] => [...new Set([...(a ?? []), ...(b ?? [])])];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const maxOf = (a: Nums | undefined, b: Nums | undefined): Nums => {
  const out: Nums = { ...(b ?? {}) };
  for (const [k, v] of Object.entries(a ?? {})) out[k] = Math.max(v, out[k] ?? 0);
  return out;
};
/** 會累加的數字：有基準就是「存檔 ＋ 這台的增減」，沒有就取大的 */
const count = (mine: number, file: number, base: number | undefined) =>
  base === undefined ? Math.max(mine, file) : Math.max(0, file + mine - base);
function counts(mine: Nums | undefined, file: Nums | undefined, base: Nums | undefined, hasBase: boolean): Nums {
  const out: Nums = {};
  for (const k of union(Object.keys(file ?? {}), Object.keys(mine ?? {}))) {
    const n = count(mine?.[k] ?? 0, file?.[k] ?? 0, hasBase ? (base?.[k] ?? 0) : undefined);
    if (n > 0) out[k] = n;
  }
  return out;
}
/** 選擇：有基準時這台改過才用這台的；沒有基準時用比較晚改的那邊 */
function pick<T>(mine: T, file: T, base: T, hasBase: boolean, mineNewer: boolean): T {
  if (hasBase) return same(mine, base) ? file : mine;
  return mineNewer ? (mine ?? file) : (file ?? mine);
}
/** 錯字本這類「有就是要複習」的清單 */
function entries<V>(
  mine: Record<string, V> | undefined,
  file: Record<string, V> | undefined,
  base: Record<string, V> | undefined,
  hasBase: boolean,
): Record<string, V> {
  if (!hasBase) return { ...(file ?? {}), ...(mine ?? {}) };
  const out = { ...(file ?? {}) };
  for (const [k, v] of Object.entries(mine ?? {})) if (!base || !(k in base)) out[k] = v; // 這台新加的
  for (const k of Object.keys(base ?? {})) if (!mine || !(k in mine)) delete out[k]; // 這台訂正掉的
  return out;
}

function mergeDaily(mine: Profile['daily'], file: Profile['daily'], base: Profile['daily']): Profile['daily'] {
  if (!mine || !file) return mine ?? file;
  if (mine.date !== file.date) return mine.date > file.date ? mine : file;
  return {
    date: mine.date,
    rounds: count(mine.rounds, file.rounds, base?.date === mine.date ? base.rounds : undefined),
    claimed: !!(mine.claimed || file.claimed) || undefined,
    done: union(mine.done, file.done),
  };
}

function mergeSounds(mine: Profile['sounds'], file: Profile['sounds'], base: Profile['sounds'] | undefined, hasBase: boolean) {
  const out: Profile['sounds'] = {};
  for (const k of union(Object.keys(file), Object.keys(mine))) {
    const m = mine[k] ?? { seen: 0, correct: 0 };
    const f = file[k] ?? { seen: 0, correct: 0 };
    const b = hasBase ? (base?.[k] ?? { seen: 0, correct: 0 }) : undefined;
    out[k] = { seen: count(m.seen, f.seen, b?.seen), correct: count(m.correct, f.correct, b?.correct) };
  }
  return out;
}

function mergeSlips(mine: Profile['slips'], file: Profile['slips'], base: Profile['slips'], hasBase: boolean): Profile['slips'] {
  if (!mine || !file) return mine ?? file;
  const out: NonNullable<Profile['slips']> = {};
  for (const day of union(Object.keys(file), Object.keys(mine))) {
    const d: (typeof out)[string] = {};
    for (const kind of SLIP_KINDS) {
      const n = counts(mine[day]?.[kind], file[day]?.[kind], base?.[day]?.[kind], hasBase);
      if (Object.keys(n).length > 0) d[kind] = n;
    }
    out[day] = d;
  }
  return keepRecent(out, SLIP_DAYS);
}

/** base：這個小朋友在共同基準裡的樣子（基準裡沒有他就是 undefined，當作兩方合併） */
function mergeProfile(mine: Profile, file: Profile, base: Profile | undefined, mineNewer: boolean): Profile {
  const has = !!base;
  const vocab: Profile['vocab'] = {};
  for (const mode of VOCAB_MODES) {
    if (mine.vocab?.[mode] || file.vocab?.[mode]) vocab[mode] = maxOf(mine.vocab?.[mode], file.vocab?.[mode]);
  }
  const days = counts(mine.days, file.days, base?.days, has);
  return {
    ...file,
    ...mine,
    stars: maxOf(mine.stars, file.stars),
    sounds: mergeSounds(mine.sounds, file.sounds, base?.sounds, has),
    coins: count(mine.coins ?? 0, file.coins ?? 0, base ? (base.coins ?? 0) : undefined),
    owned: union(file.owned, mine.owned),
    wearing: pick(mine.wearing, file.wearing, base?.wearing, has, mineNewer),
    grade: pick(mine.grade, file.grade, base?.grade, has, mineNewer),
    vocab,
    sentences: maxOf(mine.sentences, file.sentences),
    wrong: entries(mine.wrong, file.wrong, base?.wrong, has),
    wrongSentences: entries(mine.wrongSentences, file.wrongSentences, base?.wrongSentences, has),
    misses: counts(mine.misses, file.misses, base?.misses, has),
    daily: mergeDaily(mine.daily, file.daily, base?.daily),
    days: Object.keys(days).length ? keepRecent(days, DAY_KEEP) : undefined,
    slips: mergeSlips(mine.slips, file.slips, base?.slips, has),
    at: Math.max(mine.at ?? 0, file.at ?? 0) || undefined,
  };
}

/**
 * 合併這台的進度（mine）和存檔的新版本（file）。base 是上次兩邊一致時的那一份，沒有就傳 undefined。
 * 版號、同步時間由呼叫的人處理。小朋友的順序以存檔為準，這台新加的接在後面。
 */
export function mergeStores(mine: Store, file: Store, base: Store | undefined): Store {
  const mineNewer = (mine.updatedAt ?? 0) >= (file.updatedAt ?? 0);
  const profiles: Record<string, Profile> = {};
  for (const avatar of union(Object.keys(file.profiles), Object.keys(mine.profiles))) {
    const m = mine.profiles[avatar];
    const f = file.profiles[avatar];
    const b = base?.profiles[avatar];
    // 基準裡有、某一邊沒有：那邊刪掉了（或換了動物），不要讓他復活
    if (b && (!m || !f)) continue;
    if (m && f) {
      const newer = m.at !== undefined && f.at !== undefined ? m.at >= f.at : mineNewer;
      profiles[avatar] = mergeProfile(m, f, b, newer);
    } else {
      profiles[avatar] = (m ?? f)!;
    }
  }
  const has = !!base;
  return {
    ...file,
    ...mine,
    profiles,
    restAfter: pick(mine.restAfter, file.restAfter, base?.restAfter, has, mineNewer),
    special: pick(mine.special, file.special, base?.special, has, mineNewer),
    backupAt: [mine.backupAt, file.backupAt].filter(Boolean).sort().pop(),
  };
}
