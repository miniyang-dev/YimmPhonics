// 進度與設定存在裝置上（localStorage）。小朋友用頭像區分，有幾個由家長在設定裡增減。

export type SoundStat = { seen: number; correct: number };
export type VocabMode = 'listen' | 'cards';
export type Slot = 'hat' | 'item' | 'bg';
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
};
type Store = { profiles: Record<string, Profile>; volume?: number };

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
export function recordVocabStars(avatar: string, mode: VocabMode, set: number, stars: number) {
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
