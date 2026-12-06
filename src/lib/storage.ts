// 進度存在裝置上（localStorage），用頭像區分不同小孩。

export type SoundStat = { seen: number; correct: number };
export type Profile = {
  stars: Record<string, number>;
  sounds: Record<string, SoundStat>;
};
type Store = { profiles: Record<string, Profile> };

const KEY = 'yimm-phonics-v1';
export const AVATARS = ['🐰', '🐻', '🐱', '🐶', '🐼', '🦊'];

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
