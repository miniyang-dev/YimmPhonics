/**
 * 進度存檔的伺服器端（vite.config.ts 掛在 dev／preview 伺服器上）。
 *
 * 兩種模式：
 *   一般（家裡的 pnpm dev）：整台只有一份存檔 <dir>/progress.json，跟以前一樣。
 *   家庭模式（YIMM_FAMILIES=1，對外網站）：每個家庭一份存檔，家庭由家長在管理頁建立、用邀請連結發出去。
 *     - 連結長這樣：https://網站/#f=<家庭代碼>。代碼放在 # 後面，不會出現在伺服器或 Cloudflare 的紀錄裡。
 *     - 瀏覽器把代碼記住，之後每次讀寫存檔都帶 X-Family 標頭；沒帶或不在名冊裡就拒絕（401／403）。
 *     - 只有名冊裡的代碼能用，陌生人無法自己開存檔。代碼 128 位元隨機，猜不到。
 *     - 之後人多了要改成 LINE 登入：一個 LINE 帳號對到一個家庭代碼就好，存檔格式不用動。
 *
 * 檔案：
 *   <dir>/progress.json                 一般模式的存檔
 *   <dir>/families.json                 家庭名冊 { [代碼]: { name, createdAt, disabled? } }
 *   <dir>/families/<代碼>/progress.json  各家庭的存檔（每天第一次寫入前另存 progress-日期.json，留最近 14 份）
 *   <dir>/admin-token                   管理頁的鑰匙（第一次啟動時產生）
 *
 * 網址：
 *   GET  /__progress          存檔內容（還沒有存檔是 204）
 *   PUT  /__progress          寫入，回傳 { rev }；版號對不上回 409＋目前的存檔（見 src/lib/sync.ts）
 *   GET  /__family            這個家庭的名字 { name }（家庭模式）
 *   GET  /__admin/families    家庭列表（要帶 X-Admin 標頭）
 *   POST /__admin/families    新增家庭 { name } → { id, name }
 *   PATCH /__admin/families   改名或停用 { id, name?, disabled? }
 *   POST /__admin/pair        幫某個家庭產生配對碼 { id } → { code, expiresAt }
 *   POST /__pair              已經接上的裝置產生配對碼（帶 X-Family）→ { code, expiresAt }
 *   POST /__pair/claim        新裝置用配對碼換家庭代碼 { code } → { id, name }
 *
 * 配對碼：6 位數字、10 分鐘有效、用一次就失效，只存在記憶體裡（伺服器重開就沒了，再產生一次就好）。
 *   iPad 主畫面的 App、LINE 內建瀏覽器跟 Safari 的資料是分開的，點連結不一定開在要的地方，
 *   所以讓家長在新裝置上輸入 6 位數字就能接上。為了防止有人亂猜：
 *   同一個來源 10 分鐘內猜錯 8 次就先擋住，全部來源加起來 10 分鐘內錯 100 次也先暫停。
 *
 * 管理密碼（管理者不用記長連結）：
 *   GET  /__admin/password    有沒有設過密碼 { set }（要帶 X-Admin）
 *   POST /__admin/password    設定或修改密碼 { password }（要帶 X-Admin，至少 8 個字）
 *   POST /__admin/login       用密碼換管理頁的鑰匙 { password } → { token }
 *   密碼只存 scrypt 雜湊（<dir>/admin-password.json）。同一個來源 15 分鐘內錯 5 次、全部錯 30 次就先暫停。
 *   忘記密碼：用 <dir>/admin-token 組出管理連結（#admin=鑰匙）進去重設。
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';

const MAX_BODY = 5_000_000;
const MAX_ADMIN_BODY = 10_000;
/** 每個家庭留幾份每天的舊檔 */
const KEEP_DAILY = 14;
const ID_RE = /^[A-Za-z0-9_-]{22}$/;

export type Family = { name: string; createdAt: string; disabled?: boolean };
type Registry = Record<string, Family>;

export const newFamilyId = () => randomBytes(16).toString('base64url');

export function writeAtomic(file: string, text: string) {
  // 先寫暫存檔再改名，寫到一半當機也不會留下壞掉的存檔
  const tmp = file + '.tmp';
  writeFileSync(tmp, text);
  try {
    renameSync(tmp, file);
  } catch {
    // Windows 上存檔剛好被防毒或索引程式開著時改名會失敗：改用複製
    copyFileSync(tmp, file);
    rmSync(tmp, { force: true });
  }
}

export function readRegistry(dir: string): Registry {
  try {
    const r = JSON.parse(readFileSync(join(dir, 'families.json'), 'utf8')) as unknown;
    return r && typeof r === 'object' && !Array.isArray(r) ? (r as Registry) : {};
  } catch {
    return {};
  }
}
export function writeRegistry(dir: string, r: Registry) {
  mkdirSync(dir, { recursive: true });
  writeAtomic(join(dir, 'families.json'), JSON.stringify(r, null, 1));
}
export const familyDir = (dir: string, id: string) => join(dir, 'families', id);

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sendJson = (res: ServerResponse, status: number, body: string) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
};
const header = (req: IncomingMessage, name: string) => {
  const v = req.headers[name];
  return typeof v === 'string' ? v : undefined;
};
function readBody(req: IncomingMessage, res: ServerResponse, max: number, done: (text: string) => void) {
  const chunks: Buffer[] = [];
  let size = 0;
  req.on('data', (c: Buffer) => {
    size += c.length;
    if (size > max) {
      res.statusCode = 413;
      res.end();
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    if (size <= max) done(Buffer.concat(chunks).toString('utf8'));
  });
}

/** 一份存檔的讀寫（一般模式的整台存檔、家庭模式的某一家都用這個） */
function handleProgress(req: IncomingMessage, res: ServerResponse, dir: string, keepDaily: number | null) {
  const file = join(dir, 'progress.json');
  const currentRev = (): number => {
    try {
      const rev = (JSON.parse(readFileSync(file, 'utf8')) as { rev?: unknown }).rev;
      return typeof rev === 'number' ? rev : 0;
    } catch {
      return 0; // 還沒有存檔（或壞掉）
    }
  };
  if (req.method === 'GET') {
    if (!existsSync(file)) {
      res.statusCode = 204;
      return res.end();
    }
    return sendJson(res, 200, readFileSync(file, 'utf8'));
  }
  if (req.method !== 'PUT') {
    res.statusCode = 405;
    return res.end();
  }
  readBody(req, res, MAX_BODY, (text) => {
    try {
      const data = JSON.parse(text) as { profiles?: unknown; rev?: unknown };
      const p = data.profiles;
      if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('not a progress file');
      const cur = currentRev();
      if (existsSync(file) && (typeof data.rev === 'number' ? data.rev : 0) !== cur) {
        return sendJson(res, 409, readFileSync(file, 'utf8'));
      }
      mkdirSync(dir, { recursive: true });
      if (existsSync(file)) {
        // 每天第一次寫入前，先把原本的內容另存一份（那天開始前的樣子）
        const daily = join(dir, `progress-${today()}.json`);
        if (!existsSync(daily)) {
          copyFileSync(file, daily);
          if (keepDaily) {
            const old = readdirSync(dir).filter((f) => /^progress-\d{4}-\d\d-\d\d\.json$/.test(f)).sort();
            for (const f of old.slice(0, Math.max(0, old.length - keepDaily))) rmSync(join(dir, f), { force: true });
          }
        }
      }
      data.rev = cur + 1;
      writeAtomic(file, JSON.stringify(data));
      sendJson(res, 200, JSON.stringify({ rev: data.rev }));
    } catch {
      res.statusCode = 400;
      res.end();
    }
  });
}

function adminToken(dir: string): string {
  const f = join(dir, 'admin-token');
  if (!existsSync(f)) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(f, randomBytes(24).toString('base64url') + '\n', { mode: 0o600 });
  }
  return readFileSync(f, 'utf8').trim();
}
function sameSecret(a: string | undefined, b: string): boolean {
  if (!a) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** 管理頁：列出、新增、改名／停用家庭 */
function handleAdmin(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (!sameSecret(header(req, 'x-admin'), adminToken(dir))) {
    res.statusCode = 403;
    return res.end();
  }
  if (req.method === 'GET') {
    const reg = readRegistry(dir);
    const list = Object.entries(reg).map(([id, f]) => {
      const file = join(familyDir(dir, id), 'progress.json');
      let savedAt: string | undefined;
      let kids: string[] = [];
      try {
        savedAt = statSync(file).mtime.toISOString();
        kids = Object.keys((JSON.parse(readFileSync(file, 'utf8')) as { profiles?: object }).profiles ?? {});
      } catch {
        // 還沒玩過
      }
      return { id, ...f, savedAt, kids };
    });
    return sendJson(res, 200, JSON.stringify(list));
  }
  if (req.method !== 'POST' && req.method !== 'PATCH') {
    res.statusCode = 405;
    return res.end();
  }
  readBody(req, res, MAX_ADMIN_BODY, (text) => {
    try {
      const body = JSON.parse(text) as { id?: unknown; name?: unknown; disabled?: unknown };
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 40) : undefined;
      const reg = readRegistry(dir);
      if (req.method === 'POST') {
        if (!name) throw new Error('name');
        const id = newFamilyId();
        reg[id] = { name, createdAt: new Date().toISOString() };
        writeRegistry(dir, reg);
        return sendJson(res, 200, JSON.stringify({ id, name }));
      }
      const id = typeof body.id === 'string' ? body.id : '';
      const f = reg[id];
      if (!f) {
        res.statusCode = 404;
        return res.end();
      }
      if (name) f.name = name;
      if (typeof body.disabled === 'boolean') {
        if (body.disabled) f.disabled = true;
        else delete f.disabled;
      }
      writeRegistry(dir, reg);
      sendJson(res, 200, JSON.stringify({ id, ...f }));
    } catch {
      res.statusCode = 400;
      res.end();
    }
  });
}

// ---------- 配對碼 ----------
const PAIR_MS = 10 * 60 * 1000;
const FAIL_PER_SOURCE = 8;
const FAIL_TOTAL = 100;
const pairs = new Map<string, { id: string; exp: number }>();
let fails: { src: string; at: number }[] = [];

function makePair(id: string) {
  const now = Date.now();
  for (const [c, p] of pairs) if (p.exp < now || p.id === id) pairs.delete(c); // 一家同時只有一組
  let code: string;
  do code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  while (pairs.has(code));
  pairs.set(code, { id, exp: now + PAIR_MS });
  return { code, expiresAt: now + PAIR_MS };
}
/** 來源：經過 Cloudflare 的是 CF-Connecting-IP，本機測試就用連線的位址 */
const sourceOf = (req: IncomingMessage) => header(req, 'cf-connecting-ip') ?? req.socket.remoteAddress ?? '?';

function handleClaim(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  const now = Date.now();
  fails = fails.filter((f) => now - f.at < PAIR_MS);
  const src = sourceOf(req);
  if (fails.length >= FAIL_TOTAL || fails.filter((f) => f.src === src).length >= FAIL_PER_SOURCE) {
    return sendJson(res, 429, '{"error":"wait"}');
  }
  readBody(req, res, MAX_ADMIN_BODY, (text) => {
    let code = '';
    try {
      const c = (JSON.parse(text) as { code?: unknown }).code;
      code = typeof c === 'string' ? c.replace(/\D/g, '') : '';
    } catch {
      // 當作猜錯
    }
    const p = pairs.get(code);
    const fam = p && p.exp > now ? readRegistry(dir)[p.id] : undefined;
    if (!p || !fam || fam.disabled) {
      fails.push({ src, at: now });
      return sendJson(res, 404, '{"error":"code"}');
    }
    pairs.delete(code);
    sendJson(res, 200, JSON.stringify({ id: p.id, name: fam.name }));
  });
}

// ---------- 管理密碼 ----------
const LOGIN_MS = 15 * 60 * 1000;
const LOGIN_FAIL_PER_SOURCE = 5;
const LOGIN_FAIL_TOTAL = 30;
let loginFails: { src: string; at: number }[] = [];
const passwordFile = (dir: string) => join(dir, 'admin-password.json');
const hashPassword = (pw: string, salt: string) => scryptSync(pw.normalize('NFC'), salt, 32).toString('hex');

function readPassword(dir: string): { salt: string; hash: string } | null {
  try {
    const p = JSON.parse(readFileSync(passwordFile(dir), 'utf8')) as { salt?: unknown; hash?: unknown };
    return typeof p.salt === 'string' && typeof p.hash === 'string' ? { salt: p.salt, hash: p.hash } : null;
  } catch {
    return null;
  }
}
function readJsonBody<T>(req: IncomingMessage, res: ServerResponse, done: (body: Partial<T>) => void) {
  readBody(req, res, MAX_ADMIN_BODY, (text) => {
    let body: Partial<T> = {};
    try {
      const v = JSON.parse(text) as unknown;
      if (v && typeof v === 'object') body = v as Partial<T>;
    } catch {
      // 當作空的
    }
    done(body);
  });
}

/** GET 有沒有設過、POST 設定或修改（都要已經是管理者） */
function handlePassword(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (!sameSecret(header(req, 'x-admin'), adminToken(dir))) {
    res.statusCode = 403;
    return res.end();
  }
  if (req.method === 'GET') return sendJson(res, 200, JSON.stringify({ set: !!readPassword(dir) }));
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  readJsonBody<{ password: unknown }>(req, res, (body) => {
    const pw = typeof body.password === 'string' ? body.password : '';
    if ([...pw].length < 8 || pw.length > 200) return sendJson(res, 400, '{"error":"length"}');
    const salt = randomBytes(16).toString('hex');
    mkdirSync(dir, { recursive: true });
    writeAtomic(passwordFile(dir), JSON.stringify({ salt, hash: hashPassword(pw, salt) }));
    sendJson(res, 200, '{"set":true}');
  });
}

/** 用密碼換管理頁的鑰匙 */
function handleLogin(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    return res.end();
  }
  const now = Date.now();
  loginFails = loginFails.filter((f) => now - f.at < LOGIN_MS);
  const src = sourceOf(req);
  if (loginFails.length >= LOGIN_FAIL_TOTAL || loginFails.filter((f) => f.src === src).length >= LOGIN_FAIL_PER_SOURCE) {
    return sendJson(res, 429, '{"error":"wait"}');
  }
  readJsonBody<{ password: unknown }>(req, res, (body) => {
    const saved = readPassword(dir);
    const pw = typeof body.password === 'string' ? body.password : '';
    const ok = !!saved && pw.length <= 200 && sameSecret(hashPassword(pw, saved.salt), saved.hash);
    if (!ok) {
      loginFails.push({ src, at: now });
      return sendJson(res, 403, saved ? '{"error":"password"}' : '{"error":"unset"}');
    }
    sendJson(res, 200, JSON.stringify({ token: adminToken(dir) }));
  });
}

export function savesMiddleware(dir: string, families: boolean) {
  if (families) adminToken(dir);
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = req.url?.split('?')[0] ?? '';
    // 存檔資料夾在專案裡，dev 伺服器預設會把它當靜態檔案送出去：擋掉
    if (path.startsWith('/saves')) {
      res.statusCode = 404;
      return res.end();
    }
    const known = ['/__progress', '/__family', '/__admin/families', '/__admin/pair', '/__admin/password', '/__admin/login', '/__pair', '/__pair/claim'];
    if (!known.includes(path)) return next();
    res.setHeader('Cache-Control', 'no-store');
    if (!families) {
      if (path !== '/__progress') return next();
      return handleProgress(req, res, dir, null);
    }
    if (path === '/__admin/families') return handleAdmin(req, res, dir);
    if (path === '/__admin/password') return handlePassword(req, res, dir);
    if (path === '/__admin/login') return handleLogin(req, res, dir);
    if (path === '/__admin/pair') {
      if (!sameSecret(header(req, 'x-admin'), adminToken(dir)) || req.method !== 'POST') {
        res.statusCode = 403;
        return res.end();
      }
      return readBody(req, res, MAX_ADMIN_BODY, (text) => {
        let id = '';
        try {
          const v = (JSON.parse(text) as { id?: unknown }).id;
          id = typeof v === 'string' ? v : '';
        } catch {
          // 下面回 404
        }
        const fam = readRegistry(dir)[id];
        if (!fam || fam.disabled) return sendJson(res, 404, '{"error":"family"}');
        sendJson(res, 200, JSON.stringify(makePair(id)));
      });
    }
    if (path === '/__pair/claim') return handleClaim(req, res, dir);
    // 家庭模式：要帶名冊裡、沒被停用的家庭代碼
    const id = header(req, 'x-family');
    if (!id) return sendJson(res, 401, '{"error":"family"}');
    const fam = ID_RE.test(id) ? readRegistry(dir)[id] : undefined;
    if (!fam || fam.disabled) return sendJson(res, 403, '{"error":"family"}');
    if (path === '/__family') return sendJson(res, 200, JSON.stringify({ name: fam.name }));
    if (path === '/__pair') {
      if (req.method !== 'POST') {
        res.statusCode = 405;
        return res.end();
      }
      return sendJson(res, 200, JSON.stringify(makePair(id)));
    }
    return handleProgress(req, res, familyDir(dir, id), KEEP_DAILY);
  };
}
