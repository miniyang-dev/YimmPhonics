// 電腦上的存檔：用這台電腦的 pnpm dev／preview 開遊戲時，進度也會寫進專案資料夾的 saves/progress.json
// （vite.config.ts 的 progressFile）。放在靜態主機上沒有這個網址，就只存在瀏覽器裡。
//
// iPad 和電腦可能同時開著，所以：
// - 存檔有版號（rev），由電腦那邊每寫一次加 1。寫入時要帶「我是根據第幾版改的」，
//   版號對不上（別的裝置先寫了）電腦會拒絕（409）並回傳最新的存檔，這邊合併兩份後再寫一次。
// - 切到背景、關掉分頁前立刻寫入；回到前景時重新對一次存檔。
// - 寫入失敗會一直重試（間隔慢慢拉長），改動不會被丟掉。
import { mergeStores } from './merge';
import { familyHeaders } from './family';
import {
  getSyncBase,
  normalizeStore,
  onSaved,
  patchSyncMeta,
  readStore,
  replaceStore,
  saveMerged,
  setSyncBase,
  type Store,
} from './storage';

const FILE_URL = './__progress';
/** 合併連續好幾次改動（答一題會寫好幾次） */
const DEBOUNCE_MS = 300;
/** 讀存檔最多等多久 */
const PULL_TIMEOUT_MS = 4000;
/** 寫存檔最多等多久（網路半斷時不要讓後面的同步一直排隊） */
const PUSH_TIMEOUT_MS = 15000;
const RETRY_MIN_MS = 2000;
const RETRY_MAX_MS = 30000;
/** keepalive 的請求有大小上限（瀏覽器約 64KB） */
const KEEPALIVE_MAX = 60000;

/**
 * unknown：還沒連上（或暫時連不上，會重試）；on：有存檔；off：靜態主機，沒有這個功能；
 * locked：對外網站的家庭模式，這台裝置還沒點過邀請連結（或連結被停用了），不能讀寫存檔
 */
let state: 'unknown' | 'on' | 'off' | 'locked' = 'unknown';
let savedAt: number | undefined;
let timer: number | undefined;
let retryMs = 0;
// 讀寫存檔一次只做一件，避免舊的寫入比新的晚到
let chain: Promise<void> = Promise.resolve();
const serial = (task: () => Promise<void>) => (chain = chain.then(task, task));

const isDirty = (s: Readonly<Store>) => s.updatedAt !== undefined && s.updatedAt !== s.syncedAt;

/** 等 ms 之後做 task；沒指定就是「連上了就寫、還沒連上就讀」 */
function schedule(ms: number, task?: () => Promise<void>) {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void serial(task ?? (state === 'on' ? () => push(false) : pull)), ms);
}
/** 失敗了：間隔慢慢拉長，再做一次同一件事 */
function retryLater(task: () => Promise<void>) {
  retryMs = Math.min(RETRY_MAX_MS, Math.max(RETRY_MIN_MS, retryMs * 2));
  schedule(retryMs, task);
}

/** 把目前的進度寫進存檔 */
async function push(keepalive: boolean): Promise<void> {
  const snap = readStore();
  if (state !== 'on' || !isDirty(snap)) return;
  // snap 就是記憶體裡那一份，之後的改動會直接改到它：送出時的時間要先記下來
  const sentAt = snap.updatedAt;
  const body = JSON.stringify(snap);
  const ctl = new AbortController();
  const t = window.setTimeout(() => ctl.abort(), PUSH_TIMEOUT_MS);
  try {
    const res = await fetch(FILE_URL, {
      method: 'PUT',
      body,
      headers: { 'Content-Type': 'application/json', ...familyHeaders() },
      keepalive: keepalive && body.length < KEEPALIVE_MAX,
      signal: ctl.signal,
    });
    if (res.status === 401 || res.status === 403) {
      state = 'locked';
      return;
    }
    if (res.status === 409) {
      // 別的裝置先寫了：合併後再寫
      const file = normalizeStore(await res.json());
      if (!file) throw new Error('bad file');
      mergeIn(file);
      schedule(0);
      return;
    }
    if (!res.ok) throw new Error(String(res.status));
    const { rev } = (await res.json()) as { rev: number };
    patchSyncMeta((s) => {
      s.rev = rev;
      // 寫入的這段時間又有新的改動，就還不算一致
      if (s.updatedAt === sentAt) s.syncedAt = sentAt;
    });
    // 存檔現在就是剛送出的這一份：下次合併以它為基準
    setSyncBase(body);
    savedAt = Date.now();
    retryMs = 0;
    if (isDirty(readStore())) schedule(DEBOUNCE_MS);
  } catch {
    retryLater(() => push(false));
  } finally {
    window.clearTimeout(t);
  }
}

/** 存檔有別的裝置的改動：這邊沒有新改動就直接換成存檔的，有就合併 */
function mergeIn(file: Store) {
  const local = readStore();
  // 這邊沒有改動才直接換掉。小朋友全被刪光、還沒寫進去的也算改動，不能被存檔蓋回來
  if (!isDirty(local)) {
    replaceStore({ ...file, syncedAt: file.updatedAt });
  } else {
    saveMerged({ ...mergeStores(local, file, getSyncBase()), rev: file.rev, syncedAt: local.syncedAt });
  }
  // 合併後的結果已經包含存檔的內容：之後再合併要以這份存檔為基準，不然它的改動會被算兩次
  setSyncBase(JSON.stringify(file));
}

/** 讀存檔，跟這邊的進度對一次 */
async function pull(): Promise<void> {
  if (state === 'off' || state === 'locked') return;
  try {
    const ctl = new AbortController();
    const t = window.setTimeout(() => ctl.abort(), PULL_TIMEOUT_MS);
    const res = await fetch(FILE_URL, { cache: 'no-store', signal: ctl.signal, headers: familyHeaders() });
    window.clearTimeout(t);
    if (res.status === 401 || res.status === 403) {
      state = 'locked';
      return;
    }
    // 靜態主機沒有這個網址：會是 404，或回首頁的 HTML
    if (res.status !== 204 && !(res.ok && (res.headers.get('Content-Type') ?? '').includes('json'))) {
      state = 'off';
      return;
    }
    state = 'on';
    retryMs = 0;
    const file = res.status === 204 ? null : normalizeStore(await res.json());
    const local = readStore();
    const hasFile = !!file && Object.keys(file.profiles).length > 0;
    if (!file || !hasFile) {
      // 還沒有存檔（或是空的）：把這邊的寫進去
      patchSyncMeta((s) => (s.rev = file?.rev ?? 0));
      if (Object.keys(local.profiles).length > 0) {
        patchSyncMeta((s) => (s.syncedAt = undefined));
        await push(false);
      }
      return;
    }
    if (local.rev !== undefined && local.rev === file.rev) {
      // 存檔沒被別的裝置改過，就是這邊上次同步的那一份（舊版沒存基準的，從這裡補上）；這邊有新改動就寫進去
      setSyncBase(JSON.stringify(file));
      if (isDirty(local)) await push(false);
      return;
    }
    mergeIn(file);
    if (isDirty(readStore())) await push(false);
  } catch {
    // 連不上（Wi-Fi 斷了、電腦睡著）：等一下再讀一次，改動先留在瀏覽器裡
    retryLater(pull);
  }
}

/** 開啟時先跟存檔對一次，要在畫面出來之前做完（main.tsx） */
export function syncWithFile(): Promise<void> {
  onSaved(() => {
    if (state === 'on') schedule(DEBOUNCE_MS);
  });
  // 切到背景（iPad 按 Home、切 App）會被凍結：馬上寫，不等計時器
  const flushNow = () => {
    if (state !== 'on' || !isDirty(readStore())) return;
    window.clearTimeout(timer);
    void serial(() => push(true));
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
    else void serial(pull); // 回到前景：別的裝置可能玩過了
  });
  window.addEventListener('pagehide', flushNow);
  window.addEventListener('online', () => void serial(pull));
  return serial(pull);
}

/** 給家長設定頁看：有沒有在存檔、最後一次寫入的時間 */
export function fileSaveStatus(): { on: boolean; at?: number } {
  return { on: state === 'on', at: savedAt ?? readStore().syncedAt };
}

/** 對外網站的家庭模式，這台裝置還沒有能用的邀請連結（main.tsx 會改顯示說明畫面） */
export const needsInvite = () => state === 'locked';
