// 進度與設定存在裝置上（localStorage）。小朋友用頭像區分，有幾個由家長在設定裡增減。

export type SoundStat = { seen: number; correct: number };
export type VocabMode = 'listen' | 'cards';
export type Slot = 'hat' | 'item' | 'pal' | 'bg';
export type Profile = {
  /** 發音關卡的星星 */
  stars: Record<string, number>;
  sounds: Record<string, SoundStat>;
  /** 練習賺到、還沒花掉的金幣 */
  coins?: number;
  /** 商店買過的東西（id） */
  owned?: string[];
  /** 現在穿戴的：每個位置一個 id */
  wearing?: Partial<Record<Slot, string>>;
  /** 單字模式各組的星星：模式 → 第幾組 → 星星數 */
  vocab?: Partial<Record<VocabMode, Record<string, number>>>;
  /** 錯字本：答錯過、還沒在第一次就答對的單字 → 是在哪個模式錯的 */
  wrong?: Record<string, VocabMode>;
  /** 每個單字累計答錯幾次（給家長看，不會清掉） */
  misses?: Record<string, number>;
  /** 每日小任務：哪一天、那天完成幾輪、寶箱開了沒 */
  daily?: { date: string; rounds: number; claimed?: boolean; done?: QuestKind[] };
  /** 最近每天完成幾輪（日期 → 輪數），只留最近 60 天，給家長看 */
  days?: Record<string, number>;
};

/** 每天完成幾輪就可以開寶箱 */
/** 今日任務要各過一關的三種練習：發音、聽音選字、單字 */
export type QuestKind = 'phonics' | 'listen' | 'cards';
export const QUEST_KINDS: QuestKind[] = ['phonics', 'listen', 'cards'];
export type ChestReward = { coins: number } | { item: string };
type Store = { profiles: Record<string, Profile>; volume?: number; restAfter?: number; special?: string };

/** 預設玩幾輪就請他休息 */
export const DEFAULT_REST_AFTER = 10;

const KEY = 'yimm-phonics-v1';
export const AVATARS = ['🐰', '🐻', '🐱', '🐶', '🐼', '🦊', '🐯', '🐸', '🐵', '🐧', '🦁', '🐨', '🐷', '🐮', '🐹', '🦄', '🐙', '🐢', '🦖', '🐳'];

function load(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    // 壞掉的資料當作沒有
  }
  return { profiles: {} };
}
function save(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 無痕模式等情況：只是不存進度
  }
}

/** 目前有哪些小朋友（依加入順序） */
export function listProfiles(): string[] {
  return Object.keys(load().profiles);
}
export function addProfile(avatar: string) {
  const s = load();
  if (!s.profiles[avatar]) {
    s.profiles[avatar] = { stars: {}, sounds: {} };
    save(s);
  }
}
/** 連同進度一起刪掉，無法復原 */
export function removeProfile(avatar: string) {
  const s = load();
  delete s.profiles[avatar];
  save(s);
}
/** 小朋友換動物：進度搬到新頭像，順序不變 */
export function renameProfile(from: string, to: string) {
  const s = load();
  if (!s.profiles[from] || s.profiles[to]) return;
  s.profiles = Object.fromEntries(Object.entries(s.profiles).map(([k, v]) => [k === from ? to : k, v]));
  save(s);
}

export function getVolume(): number {
  return load().volume ?? 1;
}
/** 一次玩幾輪就請他休息；0 表示不提醒 */
export function getRestAfter(): number {
  return load().restAfter ?? DEFAULT_REST_AFTER;
}
export function saveRestAfter(n: number) {
  const s = load();
  s.restAfter = n;
  save(s);
}
/** 安親班練習的單字清單（家長打的原文，解析在 lib/special.ts） */
export function getSpecialText(): string {
  return load().special ?? '';
}
export function saveSpecialText(text: string) {
  const s = load();
  s.special = text;
  save(s);
}
export function saveVolume(v: number) {
  const s = load();
  s.volume = v;
  save(s);
}

export function getProfile(avatar: string): Profile {
  return load().profiles[avatar] ?? { stars: {}, sounds: {} };
}
/** 所有模式加起來的星星 */
export function totalStars(avatar: string): number {
  const p = getProfile(avatar);
  const sum = (r: Record<string, number> | undefined) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
  return sum(p.stars) + sum(p.vocab?.listen) + sum(p.vocab?.cards);
}
function update(avatar: string, fn: (p: Profile) => void) {
  const s = load();
  const p = s.profiles[avatar] ?? { stars: {}, sounds: {} };
  fn(p);
  s.profiles[avatar] = p;
  save(s);
}
export function recordSound(avatar: string, sound: string, correct: boolean) {
  update(avatar, (p) => {
    const st = (p.sounds[sound] ??= { seen: 0, correct: 0 });
    st.seen++;
    if (correct) st.correct++;
  });
}
export function recordStars(avatar: string, levelId: string, stars: number) {
  update(avatar, (p) => {
    p.stars[levelId] = Math.max(p.stars[levelId] ?? 0, stars);
  });
}
export function recordVocabStars(avatar: string, mode: VocabMode, set: number | string, stars: number) {
  update(avatar, (p) => {
    const v = (p.vocab ??= {});
    const m = (v[mode] ??= {});
    m[set] = Math.max(m[set] ?? 0, stars);
  });
}

export function addCoins(avatar: string, n: number) {
  update(avatar, (p) => {
    p.coins = (p.coins ?? 0) + n;
  });
}
/** 買東西：金幣夠才扣款，回傳有沒有買成 */
export function buyItem(avatar: string, id: string, price: number): boolean {
  let ok = false;
  update(avatar, (p) => {
    if ((p.coins ?? 0) < price || p.owned?.includes(id)) return;
    p.coins = (p.coins ?? 0) - price;
    p.owned = [...(p.owned ?? []), id];
    ok = true;
  });
  return ok;
}
/** 穿上或脫下（id 給 undefined 就是脫下） */
export function wearItem(avatar: string, slot: Slot, id: string | undefined) {
  update(avatar, (p) => {
    const w = { ...(p.wearing ?? {}) };
    if (id) w[slot] = id;
    else delete w[slot];
    p.wearing = w;
  });
}

// ---------- 錯字本 ----------

/** 單字題答錯：記進錯字本 */
export function recordVocabWrong(avatar: string, word: string, mode: VocabMode) {
  update(avatar, (p) => {
    (p.wrong ??= {})[word] = mode;
    const m = (p.misses ??= {});
    m[word] = (m[word] ?? 0) + 1;
  });
}
/** 單字題第一次就答對：從錯字本拿掉 */
export function clearVocabWrong(avatar: string, word: string) {
  update(avatar, (p) => {
    if (p.wrong) delete p.wrong[word];
  });
}

// ---------- 每日小任務 ----------

/** 裝置當地的今天（YYYY-MM-DD） */
export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** 今天的任務進度（換日就從 0 開始） */
export function getDaily(avatar: string): { rounds: number; claimed: boolean; done: QuestKind[] } {
  const d = getProfile(avatar).daily;
  return d && d.date === today()
    ? { rounds: d.rounds, claimed: !!d.claimed, done: d.done ?? [] }
    : { rounds: 0, claimed: false, done: [] };
}
/** 今日任務完成了沒：三種練習今天都各過一關 */
export const questDone = (done: QuestKind[]) => QUEST_KINDS.every((k) => done.includes(k));
/** 完成一輪練習。kind 是今日任務算的三種之一；錯字本複習不算任務，但一樣記進每天的輪數。 */
export function addRound(avatar: string, kind?: QuestKind) {
  update(avatar, (p) => {
    const t = today();
    if (p.daily?.date !== t) p.daily = { date: t, rounds: 0 };
    p.daily.rounds++;
    if (kind && !p.daily.done?.includes(kind)) p.daily.done = [...(p.daily.done ?? []), kind];
    const days = (p.days ??= {});
    days[t] = (days[t] ?? 0) + 1;
    const keep = Object.keys(days).sort().slice(-60);
    p.days = Object.fromEntries(keep.map((d) => [d, days[d]]));
  });
}
/**
 * 開今天的寶箱：任務完成而且還沒開過才有東西。
 * giftIds 是可能送的裝飾（已經有的不會再送）；大多數時候送金幣。
 */
export function claimChest(avatar: string, giftIds: string[]): ChestReward | null {
  let reward: ChestReward | null = null;
  update(avatar, (p) => {
    const d = p.daily;
    if (!d || d.date !== today() || !questDone(d.done ?? []) || d.claimed) return;
    d.claimed = true;
    const gifts = giftIds.filter((id) => !p.owned?.includes(id));
    if (gifts.length > 0 && Math.random() < 0.25) {
      const item = gifts[Math.floor(Math.random() * gifts.length)];
      p.owned = [...(p.owned ?? []), item];
      reward = { item };
    } else {
      const coins = 15 + Math.floor(Math.random() * 16);
      p.coins = (p.coins ?? 0) + coins;
      reward = { coins };
    }
  });
  return reward;
}
