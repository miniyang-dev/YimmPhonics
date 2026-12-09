import { useEffect, useRef, useState } from 'react';
import { setVolume } from '../../lib/audio';
import { fileSaveStatus } from '../../lib/sync';
import { familyId } from '../../lib/family';
import {
  getBackupAt,
  getVolume,
  keepStorage,
  listProfiles,
  makeBackup,
  readBackup,
  restoreBackup,
  today,
  totalStars,
} from '../../lib/storage';

/**
 * 備份與還原：進度只存在這台裝置的瀏覽器裡，清除瀏覽資料或換裝置就沒了，
 * 所以讓家長把全部進度存成一個檔案，需要時再放回來。
 */
export default function Backup({ onRestored }: { onRestored: () => void }) {
  const [at, setAt] = useState(getBackupAt);
  const [kept, setKept] = useState<boolean | null>(null);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void keepStorage().then(setKept);
  }, []);

  const download = () => {
    const url = URL.createObjectURL(new Blob([makeBackup()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `yimm-phonics-備份-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAt(getBackupAt());
    setMsg('已下載，記得收到雲端硬碟。');
  };
  const restore = async (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f) return;
    const backup = readBackup(await f.text());
    if (!backup) {
      setMsg('這不是這個遊戲的備份檔。');
      return;
    }
    const who = backup.kids.map((k) => `${k.avatar} ${k.stars} 顆星`).join('、') || '沒有小朋友';
    const now = listProfiles().map((a) => `${a} ${totalStars(a)} 顆星`).join('、') || '沒有小朋友';
    if (
      !window.confirm(
        `要還原 ${backup.savedAt.slice(0, 10)} 的備份嗎？

備份裡：${who}
現在這台：${now}

現在這台的進度會整個被備份蓋掉，無法復原。`,
      )
    )
      return;
    restoreBackup(backup.data);
    setVolume(getVolume());
    setAt(getBackupAt());
    setMsg(`已經還原：${who}。`);
    onRestored();
  };

  return (
    <details className="fold">
      <summary>
        <span className="fold-name">備份</span>
        <span className="fold-note">{fileSaveStatus().on ? '自動存檔中' : at ? `上次 ${at}` : '還沒備份'}</span>
      </summary>
      {fileSaveStatus().on && familyId() ? (
        <p className="hint ok" role="status">✓ 進度自動存在網站上。想自己多留一份再下載。</p>
      ) : fileSaveStatus().on ? (
        <p className="hint ok" role="status">✓ 進度自動存在 saves/progress.json。換電腦時用備份檔帶過去。</p>
      ) : (
        <p className="hint">
          進度只存在這個瀏覽器，清掉資料或換裝置就沒了。iPhone／iPad 請把網頁加到主畫面再開，並偶爾下載一份備份。
        </p>
      )}
      <div className="backup-row">
        <button className="backup-btn primary" onClick={download}>
          下載備份檔
        </button>
        <button className="backup-btn" onClick={() => file.current?.click()}>
          從備份檔還原
        </button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
      </div>
      <p className="hint">
        上次備份：{at ?? '還沒有'}
        {!fileSaveStatus().on && kept === false && '　（這個瀏覽器可能會自動清資料）'}
      </p>
      {msg && (
        <p className="hint warn" role="status">
          {msg}
        </p>
      )}
    </details>
  );
}
