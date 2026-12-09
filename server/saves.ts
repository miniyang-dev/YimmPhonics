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
 * 網址（回應的格式和前端共用，見 shared/api.ts）：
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
import { randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { ID_RE, type Family, type FamilyRow, type PairClaim, type PairCode } from '../shared/api.ts';

const MAX_BODY = 5_000_000;
const MAX_ADMIN_BODY = 10_000;
/** 每個家庭留幾份每天的舊檔 */
const KEEP_DAILY = 14;

type Registry = Record<string, Family>;

const newFamilyId = () => randomBytes(16).toString('base64url');

function writeAtomic(file: string, text: string) {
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

function readRegistry(dir: string): Registry {
  try {
    const r = JSON.parse(readFileSync(join(dir, 'families.json'), 'utf8')) as unknown;
    return r && typeof r === 'object' && !Array.isArray(r) ? (r as Registry) : {};
  } catch {
    return {};
  }
}
function writeRegistry(dir: string, r: Registry) {
  mkdirSync(dir, { recursive: true });
  writeAtomic(join(dir, 'families.json'), JSON.stringify(r, null, 1));
}
/** 用代碼查名冊。代碼格式不對、或不是名冊自己的欄位（"__proto__"、"constructor"）都當作沒有，免得改到 Object.prototype */
const findFamily = (reg: Registry, id: unknown): Family | undefined =>
  typeof id === 'string' && ID_RE.test(id) && Object.hasOwn(reg, id) ? reg[id] : undefined;
const familyDir = (dir: string, id: string) => join(dir, 'families', id);

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sendJson = (res: ServerResponse, status: number, body: string) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(body);
};
/** 沒有內容的錯誤回應（403、404、405…） */
const deny = (res: ServerResponse, code: number) => {
  res.statusCode = code;
  res.end();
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
      deny(res, 413);
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    if (size <= max) done(Buffer.concat(chunks).toString('utf8'));
  });
}
/** 讀 JSON 內容；不是 JSON 物件就當作空的 {} */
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

/**
 * 猜錯次數的限制：每個來源、全部來源加起來，在 windowMs 內各最多幾次。
 * 請求一進來就先記一次（還沒讀內容、還沒比對），成功了才取消：
 * 要是等比對完才記，同時送一大堆請求時檢查的當下都還沒記到，就全部都能猜。
 */
function makeLimiter(windowMs: number, perSource: number, total: number) {
  let hits: { src: string; at: number }[] = [];
  /** 超過上限回傳 null；沒超過就先記下這次，回傳「成功了，這次不算」的函式 */
  return (src: string): (() => void) | null => {
    const now = Date.now();
    hits = hits.filter((h) => now - h.at < windowMs);
    if (hits.length >= total || hits.filter((h) => h.src === src).length >= perSource) return null;
    const hit = { src, at: now };
    hits.push(hit);
    return () => {
      hits = hits.filter((h) => h !== hit);
    };
  };
}
/** 來源：經過 Cloudflare 的是 CF-Connecting-IP，本機測試就用連線的位址 */
const sourceOf = (req: IncomingMessage) => header(req, 'cf-connecting-ip') ?? req.socket.remoteAddress ?? '?';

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
  if (req.method !== 'PUT') return deny(res, 405);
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
      deny(res, 400);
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
const isAdmin = (req: IncomingMessage, dir: string) => sameSecret(header(req, 'x-admin'), adminToken(dir));

/** 管理頁：列出、新增、改名／停用家庭 */
function handleAdmin(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method === 'GET') {
    const reg = readRegistry(dir);
    const list: FamilyRow[] = Object.entries(reg).map(([id, f]) => {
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
  if (req.method !== 'POST' && req.method !== 'PATCH') return deny(res, 405);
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
      const f = findFamily(reg, body.id);
      if (!f) return deny(res, 404);
      if (name) f.name = name;
      if (typeof body.disabled === 'boolean') {
        if (body.disabled) f.disabled = true;
        else delete f.disabled;
      }
      writeRegistry(dir, reg);
      sendJson(res, 200, JSON.stringify({ id: body.id, ...f }));
    } catch {
      deny(res, 400);
    }
  });
}

// ---------- 配對碼 ----------
const PAIR_MS = 10 * 60 * 1000;
const pairs = new Map<string, { id: string; exp: number }>();
const claimLimit = makeLimiter(PAIR_MS, 8, 100);

function makePair(id: string): PairCode {
  const now = Date.now();
  for (const [c, p] of pairs) if (p.exp < now || p.id === id) pairs.delete(c); // 一家同時只有一組
  let code: string;
  do code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  while (pairs.has(code));
  pairs.set(code, { id, exp: now + PAIR_MS });
  return { code, expiresAt: now + PAIR_MS };
}

/** 管理頁：幫某個家庭產生配對碼 */
function handleAdminPair(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method !== 'POST') return deny(res, 405);
  readJsonBody<{ id: unknown }>(req, res, (body) => {
    const id = typeof body.id === 'string' ? body.id : '';
    const fam = findFamily(readRegistry(dir), id);
    if (!fam || fam.disabled) return sendJson(res, 404, '{"error":"family"}');
    sendJson(res, 200, JSON.stringify(makePair(id)));
  });
}

/** 新裝置用配對碼換家庭代碼 */
function handleClaim(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method !== 'POST') return deny(res, 405);
  const now = Date.now();
  const forgive = claimLimit(sourceOf(req));
  if (!forgive) return sendJson(res, 429, '{"error":"wait"}');
  readBody(req, res, MAX_ADMIN_BODY, (text) => {
    let code = '';
    try {
      const c = (JSON.parse(text) as { code?: unknown }).code;
      code = typeof c === 'string' ? c.replace(/\D/g, '') : '';
    } catch {
      // 當作猜錯
    }
    const p = pairs.get(code);
    const fam = p && p.exp > now ? findFamily(readRegistry(dir), p.id) : undefined;
    if (!p || !fam || fam.disabled) return sendJson(res, 404, '{"error":"code"}');
    pairs.delete(code);
    forgive();
    const claim: PairClaim = { id: p.id, name: fam.name };
    sendJson(res, 200, JSON.stringify(claim));
  });
}

// ---------- 管理密碼 ----------
const loginLimit = makeLimiter(15 * 60 * 1000, 5, 30);
const passwordFile = (dir: string) => join(dir, 'admin-password.json');
/** 非同步的 scrypt：在背景執行緒算，一堆登入請求同時進來也不會卡住整台伺服器。格式跟以前的 scryptSync 一樣，舊密碼照樣對得上 */
const hashPassword = (pw: string, salt: string) =>
  new Promise<string>((resolve, reject) =>
    scrypt(pw.normalize('NFC'), salt, 32, (err, key) => (err ? reject(err) : resolve(key.toString('hex')))),
  );

function readPassword(dir: string): { salt: string; hash: string } | null {
  try {
    const p = JSON.parse(readFileSync(passwordFile(dir), 'utf8')) as { salt?: unknown; hash?: unknown };
    return typeof p.salt === 'string' && typeof p.hash === 'string' ? { salt: p.salt, hash: p.hash } : null;
  } catch {
    return null;
  }
}

/** GET 有沒有設過、POST 設定或修改（都要已經是管理者） */
function handlePassword(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method === 'GET') return sendJson(res, 200, JSON.stringify({ set: !!readPassword(dir) }));
  if (req.method !== 'POST') return deny(res, 405);
  readJsonBody<{ password: unknown }>(req, res, (body) => {
    const pw = typeof body.password === 'string' ? body.password : '';
    if ([...pw].length < 8 || pw.length > 200) return sendJson(res, 400, '{"error":"length"}');
    const salt = randomBytes(16).toString('hex');
    hashPassword(pw, salt)
      .then((hash) => {
        mkdirSync(dir, { recursive: true });
        writeAtomic(passwordFile(dir), JSON.stringify({ salt, hash }));
        sendJson(res, 200, '{"set":true}');
      })
      .catch(() => deny(res, 500));
  });
}

/** 用密碼換管理頁的鑰匙 */
function handleLogin(req: IncomingMessage, res: ServerResponse, dir: string) {
  if (req.method !== 'POST') return deny(res, 405);
  const forgive = loginLimit(sourceOf(req));
  if (!forgive) return sendJson(res, 429, '{"error":"wait"}');
  readJsonBody<{ password: unknown }>(req, res, async (body) => {
    try {
      const saved = readPassword(dir);
      const pw = typeof body.password === 'string' ? body.password : '';
      const ok = !!saved && pw.length <= 200 && sameSecret(await hashPassword(pw, saved.salt), saved.hash);
      if (!ok) return sendJson(res, 403, saved ? '{"error":"password"}' : '{"error":"unset"}');
      forgive();
      sendJson(res, 200, JSON.stringify({ token: adminToken(dir) }));
    } catch {
      deny(res, 500);
    }
  });
}

// ---------- 網址對照表 ----------
type Req = IncomingMessage;
type Res = ServerResponse;
type Route =
  /** 誰都能打（裡面自己限制次數） */
  | { auth: 'none'; run: (req: Req, res: Res, dir: string) => void }
  /** 要帶管理頁的鑰匙（X-Admin） */
  | { auth: 'admin'; run: (req: Req, res: Res, dir: string) => void }
  /** 要帶名冊裡、沒被停用的家庭代碼（X-Family） */
  | { auth: 'family'; run: (req: Req, res: Res, dir: string, id: string, fam: Family) => void };

const ROUTES = new Map<string, Route>([
  ['/__progress', { auth: 'family', run: (req, res, dir, id) => handleProgress(req, res, familyDir(dir, id), KEEP_DAILY) }],
  ['/__family', { auth: 'family', run: (_req, res, _dir, _id, fam) => sendJson(res, 200, JSON.stringify({ name: fam.name })) }],
  [
    '/__pair',
    { auth: 'family', run: (req, res, _dir, id) => (req.method === 'POST' ? sendJson(res, 200, JSON.stringify(makePair(id))) : deny(res, 405)) },
  ],
  ['/__pair/claim', { auth: 'none', run: handleClaim }],
  ['/__admin/login', { auth: 'none', run: handleLogin }],
  ['/__admin/families', { auth: 'admin', run: handleAdmin }],
  ['/__admin/password', { auth: 'admin', run: handlePassword }],
  ['/__admin/pair', { auth: 'admin', run: handleAdminPair }],
]);

export function savesMiddleware(dir: string, families: boolean) {
  if (families) adminToken(dir);
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = req.url?.split('?')[0] ?? '';
    // 存檔資料夾在專案裡，dev 伺服器預設會把它當靜態檔案送出去：擋掉
    if (path.startsWith('/saves')) return deny(res, 404);
    const route = ROUTES.get(path);
    if (!route) return next();
    res.setHeader('Cache-Control', 'no-store');
    if (!families) {
      // 一般模式（家裡）：整台一份存檔，沒有家庭和管理頁
      if (path !== '/__progress') return next();
      return handleProgress(req, res, dir, null);
    }
    if (route.auth === 'none') return route.run(req, res, dir);
    if (route.auth === 'admin') return isAdmin(req, dir) ? route.run(req, res, dir) : deny(res, 403);
    const id = header(req, 'x-family');
    if (!id) return sendJson(res, 401, '{"error":"family"}');
    const fam = findFamily(readRegistry(dir), id);
    if (!fam || fam.disabled) return sendJson(res, 403, '{"error":"family"}');
    return route.run(req, res, dir, id, fam);
  };
}
