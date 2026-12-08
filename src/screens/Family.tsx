// 家庭模式的畫面（對外網站，見 server/saves.ts）：
//   NeedInvite  還沒點過邀請連結時看到的說明
//   Admin       管理頁（#admin）：新增家庭、拿邀請連結、停用
//   FamilySection  家長設定裡的「我家的連結」
import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import { adminToken, familyId, familyLink, familyName } from '../lib/family';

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
  const [bad, setBad] = useState(false);
  // 主畫面的 App、LINE 裡的瀏覽器跟 Safari 是分開的，點連結不一定會開在這裡：讓家長把連結貼進來
  const join = () => {
    const code = codeFrom(text);
    if (!code) return setBad(true);
    location.hash = 'f=' + code; // main.tsx 收到 hashchange 會重新載入
  };
  return (
    <div className="screen center">
      <img className="logo" src="./logo.svg" alt="Yimm Phonics" draggable={false} />
      <div className="invite-card">
        <p className="invite-big">
          <Emoji e="💌" /> 要用邀請連結進來喔
        </p>
        <p>
          這個網站要用家長拿到的邀請連結打開，才會有自己家的小朋友和進度。
          <br />
          請點 LINE 或訊息裡收到的那條連結；之前點過的話，可能是瀏覽器的資料被清掉了，再點一次就好，進度都還在。
        </p>
        <p className="hint">從主畫面的圖示打開的話，點連結會跑到 Safari：請把連結複製起來，貼在這裡。</p>
        <div className="admin-new">
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setBad(false);
            }}
            onKeyDown={(e) => e.key === 'Enter' && join()}
            placeholder="貼上邀請連結"
            aria-label="邀請連結"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="backup-btn primary" onClick={join} disabled={!text.trim()}>
            進入
          </button>
        </div>
        {bad && <p className="hint warn">這不像邀請連結，請整條複製再貼一次。</p>}
      </div>
    </div>
  );
}

/** 家長設定裡：這一家的連結，換裝置或給另一位家長用 */
export function FamilySection() {
  const id = familyId();
  const [name, setName] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (id) void familyName().then(setName);
  }, [id]);
  if (!id || !name) return null;
  const url = familyLink(id);
  return (
    <section>
      <h3>我家的連結（{name}）</h3>
      <p className="hint">
        換一台平板或手機玩，或給另一位家長用：在那台裝置打開這條連結就好，大家看到的是同一份進度。
        這條連結就是你家的鑰匙，只傳給自己家人。
      </p>
      <div className="backup-row">
        <button className="backup-btn primary" onClick={() => void shareLink(name, url).then(setMsg)}>
          分享連結
        </button>
        <button className="backup-btn" onClick={() => void copyText(url).then((ok) => setMsg(ok ? '已複製連結' : ''))}>
          複製連結
        </button>
      </div>
      {msg && (
        <p className="hint ok" role="status">
          {msg}
        </p>
      )}
    </section>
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

  const call = async (method: string, body?: object): Promise<Response | null> => {
    try {
      const res = await fetch('./__admin/families', {
        method,
        cache: 'no-store',
        headers: { 'X-Admin': token ?? '', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.status === 403) setError('管理頁的鑰匙不對。請用完整的管理連結（#admin=…）重新打開。');
      else if (!res.ok) setError(`伺服器回應 ${res.status}`);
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
      {!token && <p className="hint warn">這台裝置沒有管理頁的鑰匙。請用完整的管理連結（#admin=…）打開。</p>}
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
          <p className="hint">
            要回到遊戲：<a href="./">回首頁</a>
          </p>
        </>
      )}
    </div>
  );
}
