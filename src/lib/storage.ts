// 進度與設定存在裝置上（localStorage）。小朋友用頭像區分，有幾個由家長在設定裡增減。
import { DEFAULT_GRADE, isGrade, type Grade } from './grades';

export type SoundStat = { seen: number; correct: number };
/** spell＝補字母（看中文、聽發音，選出挖掉的母音） */
export type VocabMode = 'listen' | 'cards' | 'spell';
export type Slot = 'hat' | 'item' | 'pal' | 'bg';
export type Profile = {
  /** 這個小朋友的資料最後一次改動的時間（毫秒）；兩台裝置合併、又沒有共同基準時，用來判斷哪邊比較新 */
  at?: number;
  /** 發音關卡的星星：音的代號 → 星星數 */
  stars: Record<string, number>;
  /** 家長選的年級（出題範圍，見 lib/grades.ts）；沒選過是 1-2 年級 */
  grade?: Grade;
  sounds: Record<string, SoundStat>;
  /** 練習賺到、還沒花掉的金幣 */
  coins?: number;
  /** 商店買過的東西（id） */
  owned?: string[];
  /** 現在穿戴的：每個位置一個 id */
  wearing?: Partial<Record<Slot, string>>;
  /** 句子各句型的星星：句型代號 → 星星數 */
  sentences?: Record<string, number>;
  /** 錯句本：答錯過、還沒在第一次就答對的句子（用音檔路徑當代號）→ 是在哪種題型錯的 */
  wrongSentences?: Record<string, string>;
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
  /** 最近每天答錯什麼（日期 → 種類 → 代號 → 次數），只留最近 14 天，給家長看「最近常錯什麼」 */
  slips?: Record<string, Slips>;
};
/** w 單字、s 句型（句型代號）、a 發音關卡的音 */
export type SlipKind = 'w' | 's' | 'a';
export type Slips = Partial<Record<SlipKind, Record<string, number>>>;
/** 答錯紀錄留幾天 */
export const SLIP_DAYS = 14;
/** 每天練幾輪留幾天 */
export const DAY_KEEP = 60;
/** 只留最近 keep 天（key 是 YYYY-MM-DD） */
export function keepRecent<T>(byDay: Record<string, T>, keep: number): Record<string, T> {
  const days = Object.keys(byDay).sort();
  if (days.length <= keep) return byDay;
  return Object.fromEntries(days.slice(-keep).map((d) => [d, byDay[d]]));
}

/** 今日任務要各過一關的三種練習：發音、聽音選字、單字 */
export type QuestKind = 'phonics' | 'listen' | 'cards';
export const QUEST_KINDS: QuestKind[] = ['phonics', 'listen', 'cards'];
export type ChestReward = { coins: number } | { item: string };
export type Store = {
  profiles: Record<string, Profile>;
  /** 舊版把音量存在這裡（會被同步到別台）；現在音量只存在這台裝置（VOLUME_KEY），這個欄位只用來讀舊的設定 */
  volume?: number;
  restAfter?: number;
  special?: string;
  /** 上次下載備份檔是哪一天 */
  backupAt?: string;
  /** 這台裝置最後一次改動的時間（毫秒） */
  updatedAt?: number;
  /** 電腦上的存檔（lib/sync.ts）：這份進度是根據存檔的第幾版改的。版號由電腦那邊給，不看各裝置的時鐘 */
  rev?: number;
  /** 最後一次跟存檔一致時的 updatedAt；跟 updatedAt 不同就表示有改動還沒寫進存檔 */
  syncedAt?: number;
};

/** 預設玩幾輪就請他休息 */
export const DEFAULT_REST_AFTER = 5;

const KEY = 'yimm-phonics-v1';
/** 上次跟存檔一致時的那一份（lib/sync.ts 合併時當共同基準） */
const BASE_KEY = KEY + '-base';
/** 音量是這台裝置的設定，不跟著進度同步 */
const VOLUME_KEY = 'yimm-volume';
/** 進度被換掉（從存檔讀回來、別的分頁改了）時發出的事件，畫面收到就重畫 */
const CHANGE_EVENT = 'yimm-store-change';
export const AVATARS = ['🐰', '🐻', '🐱', '🐶', '🐼', '🦊', '🐯', '🐸', '🐵', '🐧', '🦁', '🐨', '🐷', '🐮', '🐹', '🦄', '🐙', '🐢', '🦖', '🐳'];

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * 2026-12-08 以前，發音關卡的星星用「單元-第幾關」記（9-1 是第 9 單元第 1 關）。
 * 分級時調整了單元順序（magic e 移到 3-4 年級），改成用音的代號記，舊的照這張表換過來。
 * 這張表是調整前的順序，之後再改單元也不要動它。
 */
const OLD_LEVEL_IDS: Record<string, string> = {
  '1-1': 's', '1-2': 'a', '1-3': 't', '1-4': 'p', '2-1': 'i', '2-2': 'n', '2-3': 'm', '2-4': 'd',
  '3-1': 'g', '3-2': 'o', '3-3': 'c', '3-4': 'k', '4-1': 'ck', '4-2': 'e', '4-3': 'u', '4-4': 'r',
  '5-1': 'h', '5-2': 'b', '5-3': 'f', '5-4': 'l', '6-1': 'j', '6-2': 'v', '6-3': 'w', '6-4': 'x',
  '7-1': 'y', '7-2': 'z', '7-3': 'qu', '7-4': 'ff', '7-5': 'll', '7-6': 'ss', '7-7': 'zz',
  '8-1': 'sh', '8-2': 'ch', '8-3': 'th', '8-4': 'ng', '9-1': 'ai', '9-2': 'ee', '9-3': 'igh', '9-4': 'oa', '9-5': 'oo',
  '10-1': 'oo2', '10-2': 'ar', '10-3': 'ur', '10-4': 'ow', '10-5': 'oi', '10-6': 'or',
  '11-1': 'er', '11-2': 'a_e', '11-3': 'i_e', '11-4': 'o_e', '11-5': 'u_e', '11-6': 'air', '11-7': 'ear',
};
function migrateStars(stars: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(stars)) {
    const id = OLD_LEVEL_IDS[k] ?? k;
    out[id] = Math.max(out[id] ?? 0, v);
  }
  return out;
}

function normalizeDaily(d: unknown): Profile['daily'] {
  if (!isRecord(d) || typeof d.date !== 'string' || typeof d.rounds !== 'number') return undefined;
  return {
    date: d.date,
    rounds: d.rounds,
    claimed: d.claimed === true || undefined,
    done: Array.isArray(d.done) ? d.done.filter((k): k is QuestKind => QUEST_KINDS.includes(k as QuestKind)) : undefined,
  };
}

/**
 * 檢查並補齊一份進度（瀏覽器裡的、存檔讀回來的、備份檔的）。
 * 不像進度的資料回傳 null；個別壞掉的小朋友資料丟掉，缺的欄位補上空的。
 */
export function normalizeStore(x: unknown): Store | null {
  if (!isRecord(x) || !isRecord(x.profiles)) return null;
  const profiles: Record<string, Profile> = {};
  for (const [avatar, p] of Object.entries(x.profiles)) {
    if (!isRecord(p)) continue;
    profiles[avatar] = {
      ...(p as Partial<Profile>),
      stars: isRecord(p.stars) ? migrateStars(p.stars as Profile['stars']) : {},
      grade: isGrade(p.grade) ? p.grade : undefined,
      sounds: isRecord(p.sounds) ? (p.sounds as Profile['sounds']) : {},
      coins: typeof p.coins === 'number' && Number.isFinite(p.coins) ? p.coins : undefined,
      owned: Array.isArray(p.owned) ? p.owned.filter((id): id is string => typeof id === 'string') : undefined,
      daily: normalizeDaily(p.daily),
      wrong: isRecord(p.wrong) ? (p.wrong as Profile['wrong']) : undefined,
      wrongSentences: isRecord(p.wrongSentences) ? (p.wrongSentences as Profile['wrongSentences']) : undefined,
      misses: isRecord(p.misses) ? (p.misses as Profile['misses']) : undefined,
      days: isRecord(p.days) ? (p.days as Profile['days']) : undefined,
      slips: isRecord(p.slips) ? (p.slips as Profile['slips']) : undefined,
      at: typeof p.at === 'number' ? p.at : undefined,
    };
  }
  return { ...(x as Partial<Store>), profiles };
}

// 讀過一次就留在記憶體：畫面每次重畫都要讀好幾次，不用每次都解析整份 JSON
let cache: Store | null = null;
function load(): Store {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) cache = normalizeStore(JSON.parse(raw));
  } catch {
    // 壞掉的資料當作沒有
  }
  cache ??= { profiles: {} };
  return cache;
}
function writeLocal(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 無痕模式、空間滿了：記憶體裡的還在，這次照樣能玩，也照樣會寫進電腦上的存檔
  }
}
const savedListeners = new Set<() => void>();
function save(s: Store) {
  s.updatedAt = Date.now();
  cache = s;
  writeLocal(s);
  savedListeners.forEach((fn) => fn());
}
function emitChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}
if (typeof window !== 'undefined') {
  // 同一台裝置開了兩個分頁：另一個分頁改了就重讀
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    cache = null;
    emitChange();
  });
}

// ---------- 給 lib/sync.ts（電腦上的存檔）用 ----------

/** 每次進度有改動就呼叫 fn；回傳取消的函式 */
export function onSaved(fn: () => void): () => void {
  savedListeners.add(fn);
  return () => savedListeners.delete(fn);
}
/** 目前的整份進度（唯讀，要改請用下面兩個函式） */
export function readStore(): Readonly<Store> {
  return load();
}
/** 用存檔那邊的版本換掉（不算新的改動），並通知畫面重畫 */
export function replaceStore(s: Store) {
  cache = s;
  writeLocal(s);
  emitChange();
}
/**
 * 換到另一個家庭（打開了別家的邀請連結）：這台裝置原本的進度不能混進新的家庭，清空後再從那家的存檔讀。
 * 原本的資料另外留一份在 KEY-before-family，萬一有還沒寫進存檔的改動，還找得回來。
 */
export function resetStore() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) localStorage.setItem(KEY + '-before-family', raw);
    localStorage.removeItem(KEY);
    localStorage.removeItem(BASE_KEY);
  } catch {
    // 無痕模式：只清記憶體
  }
  cache = { profiles: {} };
  emitChange();
}
/** 合併後的結果：算是新的改動，要再寫回存檔 */
export function saveMerged(s: Store) {
  save(s);
  emitChange();
}
/** 只改版號這類同步用的欄位：不算改動、不觸發寫入 */
export function patchSyncMeta(fn: (s: Store) => void) {
  const s = load();
  fn(s);
  writeLocal(s);
}
/** 上次跟存檔一致時的那一份；沒有（舊版、剛換家庭）回傳 undefined */
export function getSyncBase(): Store | undefined {
  try {
    const raw = localStorage.getItem(BASE_KEY);
    return (raw && normalizeStore(JSON.parse(raw))) || undefined;
  } catch {
    return undefined;
  }
}
/** 記下跟存檔一致的那一份（傳 JSON 文字，通常就是剛寫進或剛讀到的存檔內容） */
export function setSyncBase(json: string) {
  try {
    localStorage.setItem(BASE_KEY, json);
  } catch {
    // 空間滿了：下次合併就退回沒有基準的做法
  }
}
/** 畫面訂閱「進度被整份換掉」；回傳取消訂閱的函式 */
export function subscribeStore(fn: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, fn);
  return () => window.removeEventListener(CHANGE_EVENT, fn);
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
    if (b.app !== 'yimm-phonics') return null;
    const data = normalizeStore(b.data);
    if (!data) return null;
    const kids = Object.entries(data.profiles).map(([avatar, p]) => ({ avatar, stars: profileStars(p) }));
    return { savedAt: b.savedAt ?? '', kids, data };
  } catch {
    return null;
  }
}
/** 用備份檔的內容整個換掉這台裝置上的進度（現在的會被蓋掉） */
export function restoreBackup(data: Store) {
  // 版號要接著目前的存檔，才寫得進去
  const { rev, syncedAt } = load();
  save({ ...data, rev, syncedAt });
  emitChange();
}

/** 目前有哪些小朋友（依加入順序） */
export function listProfiles(): string[] {
  return Object.keys(load().profiles);
}
export function addProfile(avatar: string) {
  const s = load();
  if (!s.profiles[avatar]) {
    s.profiles[avatar] = { stars: {}, sounds: {}, at: Date.now() };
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
  s.profiles = Object.fromEntries(Object.entries(s.profiles).map(([k, v]) => [k === from ? to : k, k === from ? { ...v, at: Date.now() } : v]));
  save(s);
}

export function getVolume(): number {
  try {
    const v = Number(localStorage.getItem(VOLUME_KEY) ?? NaN);
    if (Number.isFinite(v)) return Math.min(1, Math.max(0, v));
  } catch {
    // 讀不到就用舊的設定
  }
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
/** 考前練習的單字清單（家長打的原文，解析在 lib/special.ts） */
export function getSpecialText(): string {
  return load().special ?? '';
}
export function saveSpecialText(text: string) {
  const s = load();
  s.special = text;
  save(s);
}
export function saveVolume(v: number) {
  try {
    localStorage.setItem(VOLUME_KEY, String(v));
  } catch {
    // 無痕模式：這次照樣有效，只是下次要再調
  }
}

/** 這個小朋友的年級（出題範圍） */
export function getGrade(avatar: string): Grade {
  return getProfile(avatar).grade ?? DEFAULT_GRADE;
}
export function saveGrade(avatar: string, grade: Grade) {
  update(avatar, (p) => {
    p.grade = grade;
  });
}

export function getProfile(avatar: string): Profile {
  return load().profiles[avatar] ?? { stars: {}, sounds: {} };
}
/** 所有模式加起來的星星 */
export function totalStars(avatar: string): number {
  return profileStars(getProfile(avatar));
}
function profileStars(p: Profile): number {
  const sum = (r: Record<string, number> | undefined) => Object.values(r ?? {}).reduce((a, b) => a + b, 0);
  const vocab = Object.values(p.vocab ?? {}).reduce((a, r) => a + sum(r), 0);
  return sum(p.stars) + vocab + sum(p.sentences);
}
function update(avatar: string, fn: (p: Profile) => void) {
  const s = load();
  const p = s.profiles[avatar];
  // 這個小朋友已經被刪掉（例如別台裝置刪的、剛同步過來）：不要再建出一個空的
  if (!p) return;
  fn(p);
  p.at = Date.now();
  save(s);
}
/** 記一次今天答錯的（在 update 裡面用） */
function addSlip(p: Profile, kind: SlipKind, key: string) {
  const all = (p.slips ??= {});
  const t = today();
  const m = ((all[t] ??= {})[kind] ??= {});
  m[key] = (m[key] ?? 0) + 1;
  p.slips = keepRecent(all, SLIP_DAYS);
}
export function recordSound(avatar: string, sound: string, correct: boolean) {
  update(avatar, (p) => {
    const st = (p.sounds[sound] ??= { seen: 0, correct: 0 });
    st.seen++;
    if (correct) st.correct++;
    else addSlip(p, 'a', sound);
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

export function recordSentenceStars(avatar: string, key: string, stars: number) {
  update(avatar, (p) => {
    const m = (p.sentences ??= {});
    m[key] = Math.max(m[key] ?? 0, stars);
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
    addSlip(p, 'w', word);
  });
}
/** 單字題第一次就答對：從錯字本拿掉 */
export function clearVocabWrong(avatar: string, word: string) {
  if (!getProfile(avatar).wrong?.[word]) return; // 本來就不在錯字本：不用寫
  update(avatar, (p) => {
    if (p.wrong) delete p.wrong[word];
  });
}
/** 句子題答錯：記進錯句本；pattern 是這一句的句型代號 */
export function recordSentenceWrong(avatar: string, key: string, kind: string, pattern: string) {
  update(avatar, (p) => {
    (p.wrongSentences ??= {})[key] = kind;
    addSlip(p, 's', pattern);
  });
}
/** 句子題第一次就答對：從錯句本拿掉 */
export function clearSentenceWrong(avatar: string, key: string) {
  if (!getProfile(avatar).wrongSentences?.[key]) return;
  update(avatar, (p) => {
    if (p.wrongSentences) delete p.wrongSentences[key];
  });
}
/** 錯句本裡題庫已經沒有的句子（句子改過後）拿掉 */
export function pruneSentenceWrong(avatar: string, known: (key: string) => boolean) {
  const gone = Object.keys(getProfile(avatar).wrongSentences ?? {}).filter((k) => !known(k));
  if (gone.length > 0) {
    update(avatar, (p) => {
      for (const k of gone) delete p.wrongSentences?.[k];
    });
  }
}
/** 錯字本裡詞庫已經沒有的字（詞庫更新後）拿掉；回傳拿掉幾個 */
export function pruneVocabWrong(avatar: string, known: (word: string) => boolean): number {
  const gone = Object.keys(getProfile(avatar).wrong ?? {}).filter((w) => !known(w));
  if (gone.length > 0) {
    update(avatar, (p) => {
      for (const w of gone) delete p.wrong?.[w];
    });
  }
  return gone.length;
}

// ---------- 每日小任務 ----------

/** 裝置當地的日期（YYYY-MM-DD） */
export function dayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** 裝置當地的今天（YYYY-MM-DD） */
export function today(): string {
  return dayKey(new Date());
}
/** 最近 n 天（最後一個是今天） */
export function lastDays(n: number): Date[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (n - 1 - i));
    return d;
  });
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
    p.days = keepRecent(days, DAY_KEEP);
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
