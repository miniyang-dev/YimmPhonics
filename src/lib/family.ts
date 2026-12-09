// 家庭代碼（對外網站的家庭模式，見 server/saves.ts）。
// 家長在管理頁產生邀請連結 https://網站/#f=<代碼>，打開一次這台裝置就記住，之後讀寫存檔都帶著它。
import { ID_RE, type PairClaim, type PairCode } from '../../shared/api';
import { resetStore } from './storage';

const FAMILY_KEY = 'yimm-family';
const ADMIN_KEY = 'yimm-admin';

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // 無痕模式：這次照樣能用，關掉就要再點一次連結
  }
};
const remove = (k: string) => {
  try {
    localStorage.removeItem(k);
  } catch {
    // 無痕模式：本來就沒存進去
  }
};

let memFamily: string | null = null;
/** 這台裝置屬於哪個家庭（沒點過邀請連結是 null） */
export function familyId(): string | null {
  return memFamily ?? get(FAMILY_KEY);
}
export function adminToken(): string | null {
  return get(ADMIN_KEY);
}
export const familyLink = (id: string) => `${location.origin}${location.pathname}#f=${id}`;

/**
 * 開啟時看網址 # 後面有沒有邀請連結或管理頁的代碼：有就記住，並從網址拿掉（免得被截圖、轉傳出去）。
 * 回傳要不要顯示管理頁。
 */
export function takeCodesFromUrl(): { admin: boolean } {
  const params = new URLSearchParams(location.hash.slice(1));
  const f = params.get('f');
  const admin = params.get('admin');
  if (f && ID_RE.test(f) && f !== familyId()) {
    // 換了家庭（或第一次加入）：原本的進度不是這一家的，清掉再從存檔讀
    resetStore();
    memFamily = f;
    set(FAMILY_KEY, f);
  }
  if (admin) set(ADMIN_KEY, admin);
  // 管理頁的鑰匙拿掉、留下 #admin：重新整理或加書籤還是回到管理頁
  if (f || admin) history.replaceState(null, '', location.pathname + location.search + (admin ? '#admin' : ''));
  return { admin: !!admin || params.has('admin') };
}

/** 讀寫存檔要帶的標頭 */
export function familyHeaders(): Record<string, string> {
  const id = familyId();
  return id ? { 'X-Family': id } : {};
}

/** 這個家庭的名字（家長設定裡顯示） */
export async function familyName(): Promise<string | null> {
  try {
    const res = await fetch('./__family', { headers: familyHeaders(), cache: 'no-store' });
    if (!res.ok || !(res.headers.get('Content-Type') ?? '').includes('json')) return null;
    return ((await res.json()) as { name?: string }).name ?? null;
  } catch {
    return null;
  }
}

/** 這台（已經接上的）裝置產生配對碼，給新裝置輸入 */
export async function makePairCode(): Promise<PairCode | null> {
  try {
    const res = await fetch('./__pair', { method: 'POST', headers: familyHeaders(), cache: 'no-store' });
    return res.ok ? ((await res.json()) as PairCode) : null;
  } catch {
    return null;
  }
}

/** 新裝置用配對碼換家庭代碼：成功回傳代碼，'wait' 是猜錯太多次要等一下，null 是碼不對 */
export async function claimPairCode(code: string): Promise<string | 'wait' | null> {
  try {
    const res = await fetch('./__pair/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
    });
    if (res.status === 429) return 'wait';
    if (!res.ok) return null;
    const { id } = (await res.json()) as Partial<PairClaim>;
    return id && ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** 用管理密碼登入：成功就把鑰匙記在這台。回傳 'ok'、'wait'（錯太多次）、'unset'（還沒設密碼）或 'wrong' */
export async function adminLogin(password: string): Promise<'ok' | 'wait' | 'unset' | 'wrong'> {
  try {
    const res = await fetch('./__admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      cache: 'no-store',
    });
    if (res.status === 429) return 'wait';
    const body = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
    if (res.ok && body.token) {
      set(ADMIN_KEY, body.token);
      return 'ok';
    }
    return body.error === 'unset' ? 'unset' : 'wrong';
  } catch {
    return 'wrong';
  }
}

/** 管理頁：有沒有設過管理密碼（null 是讀不到） */
export async function adminPasswordSet(): Promise<boolean | null> {
  try {
    const res = await fetch('./__admin/password', { headers: { 'X-Admin': adminToken() ?? '' }, cache: 'no-store' });
    return res.ok ? ((await res.json()) as { set: boolean }).set : null;
  } catch {
    return null;
  }
}
export async function setAdminPassword(password: string): Promise<boolean> {
  try {
    const res = await fetch('./__admin/password', {
      method: 'POST',
      headers: { 'X-Admin': adminToken() ?? '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      cache: 'no-store',
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * 管理頁打 /__admin/... 的 API，成功回傳 Response，失敗回傳 null。
 * 鑰匙不對（換過了或是舊的）：清掉，重新載入成密碼登入；其他失敗把訊息交給 onError。
 */
export async function adminFetch(url: string, method: string, body: object | undefined, onError: (msg: string) => void): Promise<Response | null> {
  try {
    const res = await fetch(url, {
      method,
      cache: 'no-store',
      headers: { 'X-Admin': adminToken() ?? '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 403) {
      remove(ADMIN_KEY);
      location.reload();
    } else if (!res.ok) onError(`伺服器回應 ${res.status}`);
    else return res;
  } catch {
    onError('連不上伺服器');
  }
  return null;
}

/** 打開管理頁（main.tsx 收到 #admin 會重新載入成管理頁） */
export function openAdmin() {
  location.hash = 'admin';
}

/** 加入某個家庭：跟點邀請連結一樣走 #f=（main.tsx 收到會重新載入，清掉這台原本的進度再讀那家的） */
export function joinFamily(id: string) {
  location.hash = 'f=' + id;
}
