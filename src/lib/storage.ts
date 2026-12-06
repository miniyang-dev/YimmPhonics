// 進度與設定存在裝置上（localStorage）。小朋友用頭像區分，有幾個由家長在設定裡增減。

export type SoundStat = { seen: number; correct: number };
export type Profile = {
  stars: Record<string, number>;
  sounds: Record<string, SoundStat>;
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
export function totalStars(avatar: string): number {
  return Object.values(getProfile(avatar).stars).reduce((a, b) => a + b, 0);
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

/** 小朋友換動物：進度搬到新頭像，順序不變 */
export function renameProfile(from: string, to: string) {
  const s = load();
  if (!s.profiles[from] || s.profiles[to]) return;
  s.profiles = Object.fromEntries(Object.entries(s.profiles).map(([k, v]) => [k === from ? to : k, v]));
  save(s);
}
