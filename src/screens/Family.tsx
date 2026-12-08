// 家庭模式的畫面（對外網站，見 server/saves.ts）：
//   NeedInvite  還沒點過邀請連結時看到的說明
//   Admin       管理頁（#admin）：新增家庭、拿邀請連結、停用
//   FamilySection  家長設定裡的「我家的連結」
import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import {
  adminLogin,
  adminPasswordSet,
  adminToken,
  claimPairCode,
  familyId,
  familyLink,
  familyName,
  joinFamily,
  makePairCode,
  openAdmin,
  setAdminPassword,
  type PairCode,
} from '../lib/family';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt('複製這個連結：', text);
    return false;
  }
}
/** 有系統分享（iPad、手機）就用分享，可以直接傳 LINE；沒有就複製 */
async function shareLink(name: string, url: string): Promise<string> {
  if (navigator.share) {
    try {
      await navigator.share({ title: `Yimm Phonics｜${name}`, text: `${name}的 Yimm Phonics 連結（點開就能玩，進度會自動存）`, url });
      return '';
    } catch {
      return ''; // 取消分享
    }
  }
  return (await copyText(url)) ? '已複製連結' : '';
}

/** 從貼上的文字找出家庭代碼：整條邀請連結，或只有代碼 */
function codeFrom(text: string): string | null {
  const t = text.trim();
  return /#f=([A-Za-z0-9_-]{22})/.exec(t)?.[1] ?? (/^[A-Za-z0-9_-]{22}$/.test(t) ? t : null);
}

export function NeedInvite() {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  // 主畫面的 App、LINE 裡的瀏覽器跟 Safari 是分開的，點連結不一定會開在這裡：
  // 讓家長輸入另一台裝置給的 6 位數配對碼（也收整條邀請連結）
  const join = async () => {
    const link = codeFrom(text);
    if (link) return joinFamily(link);
    const digits = text.replace(/\D/g, '');
    if (digits.length !== 6) return setMsg('配對碼是 6 位數字。');
    setBusy(true);
    const r = await claimPairCode(digits);
    setBusy(false);
    if (r === 'wait') setMsg('試太多次了，請過 10 分鐘再試。');
    else if (!r) setMsg('配對碼不對或已經過期，請在另一台裝置重新產生一組。');
    else joinFamily(r);
  };
  return (
    <div className="screen center">
      <img className="logo" src="./logo.svg" alt="Yimm Phonics" draggable={false} />
      <div className="invite-card">
        <p className="invite-big">
          <Emoji e="💌" /> 輸入配對碼
        </p>
        <p>在已經能玩的裝置上打開「家長設定」→「我家的連結」→「產生配對碼」，把 6 位數字輸入在這裡。</p>
        <div className="admin-new">
          <input
            className="pair-input"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setMsg('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && void join()}
            placeholder="6 位數字"
            aria-label="配對碼"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="backup-btn primary" onClick={() => void join()} disabled={!text.trim() || busy}>
            進入
          </button>
        </div>
        {msg && <p className="hint warn">{msg}</p>}
        <p className="hint">
          第一次使用：請點家長傳給你的邀請連結。之前點過、現在又看到這個畫面，可能是瀏覽器的資料被清掉了，再點一次連結或輸入配對碼就好，進度都還在。
        </p>
      </div>
    </div>
  );
}

/** 配對碼大大地顯示，旁邊倒數 */
function PairCodeView({ pair }: { pair: PairCode }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((pair.expiresAt - now) / 1000));
  if (!left) return <p className="hint warn">配對碼過期了，再產生一組。</p>;
  return (
    <p className="pair-code" role="status">
      <b>
        {pair.code.slice(0, 3)} {pair.code.slice(3)}
      </b>
      <span>
        在新裝置輸入，{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} 內有效、用一次就失效
      </span>
    </p>
  );
}

/** 家長設定裡：這一家的連結，換裝置或給另一位家長用 */
export function FamilySection() {
  const id = familyId();
  const [name, setName] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [pair, setPair] = useState<PairCode | null>(null);
  useEffect(() => {
    if (id) void familyName().then(setName);
  }, [id]);
  if (!id || !name) return null;
  const url = familyLink(id);
  return (
    <section>
      <h3>我家的連結（{name}）</h3>
      <p className="hint">
        換一台平板或手機玩，或給另一位家長用：按「產生配對碼」，在那台裝置輸入 6 位數字；或把連結傳過去點開。
        大家看到的是同一份進度。連結就是你家的鑰匙，只傳給自己家人。
      </p>
      <div className="backup-row">
        <button
          className="backup-btn primary"
          onClick={() =>
            void makePairCode().then((p) => {
              setPair(p);
              setMsg(p ? '' : '產生不了配對碼，請確認有連上網路。');
            })
          }
        >
          產生配對碼
        </button>
        <button className="backup-btn" onClick={() => void shareLink(name, url).then(setMsg)}>
          分享連結
        </button>
        <button className="backup-btn" onClick={() => void copyText(url).then((ok) => setMsg(ok ? '已複製連結' : ''))}>
          複製連結
        </button>
      </div>
      {pair && <PairCodeView key={pair.code} pair={pair} />}
      {msg && (
        <p className="hint ok" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

/**
 * 家長設定最下面：網站管理者的入口。這台登入過就直接有「家庭管理」按鈕；
 * 沒有的話收起來，一般家長看到的只是一行小字。
 */
/** 管理密碼登入框（家長設定、沒有鑰匙時的管理頁都用這個） */
function AdminLogin({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const login = async () => {
    setBusy(true);
    const r = await adminLogin(pw);
    setBusy(false);
    if (r === 'ok') return onDone();
    setMsg(
      r === 'wait'
        ? '錯太多次了，請過 15 分鐘再試。'
        : r === 'unset'
          ? '還沒設定管理密碼：請先用管理連結打開管理頁設定一組。'
          : '密碼不對。',
    );
  };
  return (
    <>
      <div className="admin-new">
        <input
          type="password"
          value={pw}
          onChange={(e) => {
            setPw(e.target.value);
            setMsg('');
          }}
          onKeyDown={(e) => e.key === 'Enter' && pw && void login()}
          placeholder="管理密碼"
          aria-label="管理密碼"
          autoComplete="current-password"
        />
        <button className="backup-btn primary" onClick={() => void login()} disabled={!pw || busy}>
          登入
        </button>
      </div>
      {msg && <p className="hint warn">{msg}</p>}
    </>
  );
}

/**
 * 家長設定最下面：網站管理者的入口。這台登入過就直接有「家庭管理」按鈕；
 * 沒有的話收起來，一般家長看到的只是一行小字。
 */
export function AdminEntry() {
  const [open, setOpen] = useState(false);
  if (!familyId() && !adminToken()) return null; // 家裡的一般模式沒有家庭管理
  if (adminToken()) {
    return (
      <section>
        <h3>網站管理</h3>
        <div className="backup-row">
          <button className="backup-btn primary" onClick={openAdmin}>
            家庭管理
          </button>
        </div>
        <p className="hint">新增家庭、把邀請連結或配對碼給朋友。</p>
      </section>
    );
  }
  return (
    <section>
      {!open ? (
        <button className="link-btn" onClick={() => setOpen(true)}>
          我是網站管理者
        </button>
      ) : (
        <>
          <h3>網站管理者登入</h3>
          <p className="hint">一般家長不用理這裡。</p>
          <AdminLogin onDone={openAdmin} />
        </>
      )}
    </section>
  );
}

/** 管理頁：設定或修改管理密碼 */
function PasswordSection() {
  const [isSet, setIsSet] = useState<boolean | null>(null);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    void adminPasswordSet().then((v) => {
      setIsSet(v);
      setExpanded(v === false); // 還沒設就先打開；設好之後不自動收起來，才看得到「已經存好了」
    });
  }, []);
  const save = async () => {
    if ([...pw].length < 8) return setMsg('至少 8 個字。');
    if (pw !== pw2) return setMsg('兩次輸入的不一樣。');
    if (!(await setAdminPassword(pw))) return setMsg('沒有存成功，請再試一次。');
    setPw('');
    setPw2('');
    setIsSet(true);
    setMsg('已經存好了。之後在任何裝置的「家長設定」→「我是網站管理者」輸入這組密碼就能進來。');
  };
  return (
    <details className="admin-password" open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>
        管理密碼{isSet === null ? '' : isSet ? '（已設定）' : '（還沒設定，建議先設）'}
      </summary>
      <p className="hint">
        設好之後，換電腦或用手機也能從「家長設定」→「我是網站管理者」登入，不用記管理連結。
        請用至少 8 個字、別人猜不到的密碼。
      </p>
      <div className="admin-new">
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="新密碼" aria-label="新密碼" autoComplete="new-password" />
      </div>
      <div className="admin-new">
        <input
          type="password"
          value={pw2}
          onChange={(e) => setPw2(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void save()}
          placeholder="再輸入一次"
          aria-label="再輸入一次新密碼"
          autoComplete="new-password"
        />
        <button className="backup-btn primary" onClick={() => void save()} disabled={!pw || !pw2}>
          {isSet ? '修改' : '設定'}
        </button>
      </div>
      {msg && <p className="hint ok">{msg}</p>}
    </details>
  );
}

type FamilyRow = { id: string; name: string; createdAt: string; disabled?: boolean; savedAt?: string; kids: string[] };

const when = (iso?: string) => {
  if (!iso) return '還沒玩過';
  const d = new Date(iso);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function Admin() {
  const token = adminToken();
  const [rows, setRows] = useState<FamilyRow[] | null>(null);
  const [error, setError] = useState('');
  const [newName, setNewName] = useState('');
  const [msg, setMsg] = useState('');
  const [pair, setPair] = useState<{ name: string; pair: PairCode } | null>(null);

  const call = async (method: string, body?: object, url = './__admin/families'): Promise<Response | null> => {
    try {
      const res = await fetch(url, {
        method,
        cache: 'no-store',
        headers: { 'X-Admin': token ?? '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 403) {
        // 鑰匙換過了（或是舊的）：清掉，改顯示密碼登入
        localStorage.removeItem('yimm-admin');
        location.reload();
      } else if (!res.ok) setError(`伺服器回應 ${res.status}`);
      else return res;
    } catch {
      setError('連不上伺服器');
    }
    return null;
  };
  const reload = async () => {
    const res = await call('GET');
    if (res) setRows(((await res.json()) as FamilyRow[]).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  };
  useEffect(() => {
    if (token) void reload();
  }, []);

  const create = async () => {
    const name = newName.trim();
    if (!name) return;
    if (!(await call('POST', { name }))) return;
    setNewName('');
    setMsg(`已新增「${name}」，按「分享連結」傳給他們。`);
    await reload();
  };
  const pairFor = async (r: FamilyRow) => {
    const res = await call('POST', { id: r.id }, './__admin/pair');
    if (res) setPair({ name: r.name, pair: (await res.json()) as PairCode });
  };
  const rename = async (r: FamilyRow) => {
    const name = window.prompt('新的名字', r.name)?.trim();
    if (name && name !== r.name && (await call('PATCH', { id: r.id, name }))) await reload();
  };
  const toggle = async (r: FamilyRow) => {
    if (!r.disabled && !window.confirm(`要停用「${r.name}」嗎？他們的連結會打不開，進度保留著，之後可以再啟用。`)) return;
    if (await call('PATCH', { id: r.id, disabled: !r.disabled })) await reload();
  };

  return (
    <div className="screen admin">
      <h2>
        <Emoji e="🏠" /> 家庭管理
      </h2>
      {!token && (
        <>
          <p className="hint">請輸入管理密碼。</p>
          <AdminLogin onDone={() => location.reload()} />
        </>
      )}
      {error && <p className="hint warn">{error}</p>}
      {token && (
        <>
          <div className="admin-new">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void create()}
              placeholder="家庭名稱，例如：王小明家"
              maxLength={40}
              aria-label="新家庭的名稱"
            />
            <button className="backup-btn primary" onClick={() => void create()} disabled={!newName.trim()}>
              新增家庭
            </button>
          </div>
          {msg && (
            <p className="hint ok" role="status">
              {msg}
            </p>
          )}
          {pair && (
            <div className="admin-pair">
              <b>{pair.name}</b> 的配對碼（當面告訴對方，在他的裝置輸入）：
              <PairCodeView key={pair.pair.code} pair={pair.pair} />
            </div>
          )}
          <p className="hint">
            {rows ? `共 ${rows.length} 個家庭。` : '讀取中…'}
            每個家庭一條連結，傳給那一家的家長；連結就是鑰匙，不用帳號密碼。不想讓某家再用就停用（進度會保留）。
          </p>
          <ul className="admin-list">
            {rows?.map((r) => (
              <li key={r.id} className={r.disabled ? 'off' : ''}>
                <div className="admin-info">
                  <b>{r.name}</b>
                  {r.disabled && <span className="admin-tag">已停用</span>}
                  {r.kids.length ? <span className="admin-kids">{r.kids.join(' ')}</span> : <span className="admin-when">還沒有小朋友</span>}
                  <span className="admin-when">最後存檔 {when(r.savedAt)}</span>
                </div>
                <div className="admin-actions">
                  <button className="backup-btn primary" onClick={() => void shareLink(r.name, familyLink(r.id)).then(setMsg)} disabled={r.disabled}>
                    分享連結
                  </button>
                  <button className="backup-btn" onClick={() => void copyText(familyLink(r.id)).then((ok) => ok && setMsg(`已複製「${r.name}」的連結`))} disabled={r.disabled}>
                    複製
                  </button>
                  <button className="backup-btn" onClick={() => void pairFor(r)} disabled={r.disabled}>
                    配對碼
                  </button>
                  <button className="backup-btn" onClick={() => void rename(r)}>
                    改名
                  </button>
                  <button className="backup-btn" onClick={() => void toggle(r)}>
                    {r.disabled ? '啟用' : '停用'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <PasswordSection />
          <p className="hint">
            要回到遊戲：<a href="./">回首頁</a>
          </p>
        </>
      )}
    </div>
  );
}
