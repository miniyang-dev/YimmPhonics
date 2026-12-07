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
type Store = {
  profiles: Record<string, Profile>;
  volume?: number;
  restAfter?: number;
  special?: string;
  /** 上次下載備份檔是哪一天 */
  backupAt?: string;
  /** 最後一次改動的時間（毫秒）：跟電腦上的存檔比誰比較新 */
  updatedAt?: number;
};

/** 預設玩幾輪就請他休息 */
export const DEFAULT_REST_AFTER = 5;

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
  s.updatedAt = Date.now();
  const json = JSON.stringify(s);
  try {
    localStorage.setItem(KEY, json);
  } catch {
    // 無痕模式等情況：只是不存進度
  }
  pushToFile(json);
}

// ---------- 電腦上的存檔 ----------
// 用這台電腦的 pnpm dev／preview 開遊戲時，進度也會寫進專案資料夾的 saves/progress.json（vite.config.ts 的 progressFile）。
// 瀏覽器的資料被清掉、換瀏覽器，開啟時會從檔案讀回來。放在靜態主機上沒有這個檔案，就只存在瀏覽器裡。
const FILE_URL = './__progress';
/** 有沒有存檔可用：null 是還不知道 */
let fileOn: boolean | null = null;
let fileSavedAt: number | undefined;
let pending: number | undefined;
let queued: string | undefined;

function pushToFile(json: string) {
  if (fileOn === false) return;
  queued = json;
  // 連續好幾次改動（答一題會寫好幾次）合成一次寫入
  window.clearTimeout(pending);
  pending = window.setTimeout(() => void flushToFile(), 300);
}
async function flushToFile() {
  if (queued === undefined || fileOn !== true) return;
  const body = queued;
  queued = undefined;
  try {
    const res = await fetch(FILE_URL, { method: 'PUT', body, headers: { 'Content-Type': 'application/json' }, keepalive: body.length < 60000 });
    if (res.ok) fileSavedAt = Date.now();
  } catch {
    // 伺服器關了：進度還在瀏覽器裡，下次開啟會再補寫
  }
}
/**
 * 開啟時跟電腦上的存檔對一次：瀏覽器這邊是空的、或存檔比較新，就用存檔的；不然把瀏覽器的寫進存檔。
 * 要在畫面出來之前做完（main.tsx）。
 */
export async function syncWithFile(): Promise<void> {
  try {
    const ctl = new AbortController();
    const timer = window.setTimeout(() => ctl.abort(), 2000);
    const res = await fetch(FILE_URL, { cache: 'no-store', signal: ctl.signal });
    window.clearTimeout(timer);
    // 靜態主機沒有這個網址：會是 404，或回首頁的 HTML
    if (res.status !== 204 && !(res.ok && (res.headers.get('Content-Type') ?? '').includes('json'))) {
      fileOn = false;
      return;
    }
    fileOn = true;
    const local = load();
    const hasLocal = Object.keys(local.profiles).length > 0;
    const inFile = res.status === 204 ? null : ((await res.json()) as Store);
    const hasFile = !!inFile?.profiles && Object.keys(inFile.profiles).length > 0;
    // 瀏覽器這邊有進度但從來沒跟存檔對過（加這個功能以前就在玩的）：以瀏覽器的為準
    const fileNewer = hasFile && local.updatedAt !== undefined && (inFile?.updatedAt ?? 0) > local.updatedAt;
    if (inFile && hasFile && (!hasLocal || fileNewer)) {
      try {
        localStorage.setItem(KEY, JSON.stringify(inFile));
      } catch {
        // 存不進瀏覽器就算了，這次照樣能玩
      }
      fileSavedAt = inFile.updatedAt;
    } else if (hasLocal) {
      queued = JSON.stringify({ ...local, updatedAt: local.updatedAt ?? Date.now() });
      await flushToFile();
    }
  } catch {
    fileOn = false;
  }
}
/** 給家長設定頁看：有沒有在存檔、最後一次寫入的時間 */
export function fileSaveStatus(): { on: boolean; at?: number } {
  return { on: fileOn === true, at: fileSavedAt };
}

/**
 * 請瀏覽器把這個網站的資料當成「要保留的」：空間不夠時不會自動清掉。
 * 瀏覽器可以不答應（Safari 多半不理），所以另外還有備份檔。回傳有沒有答應。
 */
export async function keepStorage(): Promise<boolean> {
  try {
    if (await navigator.storage?.persisted?.()) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

/** 備份檔的內容：所有小朋友的進度和家長的設定 */
type Backup = { app: 'yimm-phonics'; version: 1; savedAt: string; data: Store };
export function getBackupAt(): string | undefined {
  return load().backupAt;
}
/** 產生備份檔的文字，並記下今天備份過 */
export function makeBackup(): string {
  const s = load();
  s.backupAt = today();
  save(s);
  const backup: Backup = { app: 'yimm-phonics', version: 1, savedAt: new Date().toISOString(), data: s };
  return JSON.stringify(backup);
}
/** 看一份備份檔裡有什麼（不寫入）。不是這個遊戲的備份檔就回傳 null。 */
export function readBackup(text: string): { savedAt: string; kids: { avatar: string; stars: number }[]; data: Store } | null {
  try {
    const b = JSON.parse(text) as Partial<Backup>;
    const profiles = b.data?.profiles;
    if (b.app !== 'yimm-phonics' || !b.data || !profiles || typeof profiles !== 'object' || Array.isArray(profiles)) return null;
    const kids = Object.entries(profiles).map(([avatar, p]) => {
      if (!p || typeof p.stars !== 'object' || typeof p.sounds !== 'object') throw new Error('bad profile');
      const sum = (r: Record<string, number> | undefined) => Object.values(r ?? {}).reduce((a, n) => a + n, 0);
      return { avatar, stars: sum(p.stars) + sum(p.vocab?.listen) + sum(p.vocab?.cards) };
    });
    return { savedAt: b.savedAt ?? '', kids, data: b.data };
  } catch {
    return null;
  }
}
/** 用備份檔的內容整個換掉這台裝置上的進度（現在的會被蓋掉） */
export function restoreBackup(data: Store) {
  save(data);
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
      // 5～10 枚，大約是玩一、兩輪的量
      const coins = 5 + Math.floor(Math.random() * 6);
      p.coins = (p.coins ?? 0) + coins;
      reward = { coins };
    }
  });
  return reward;
}
