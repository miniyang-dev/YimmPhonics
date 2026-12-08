import { useEffect, useRef, useState } from 'react';
import Emoji from '../Emoji';
import FullscreenButton from '../Fullscreen';
import Character from '../Character';
import { letters, levels, promptClip, showOf } from '../data';
import { playSeq, setVolume } from '../lib/audio';
import { loadPhotoCredits, photoCount, type PhotoCredit } from '../lib/photos';
import { SPECIAL_MAX, SPECIAL_ROUND, parseSpecial, resolveSpecial, type SpecialWord } from '../lib/special';
import { loadVocab } from '../lib/vocab';
import { fileSaveStatus } from '../lib/sync';
import { familyId } from '../lib/family';
import { AdminEntry, FamilySection } from './Family';
import { GRADES, unitGrade, type Grade } from '../lib/grades';
import {
  AVATARS,
  questDone,
  addProfile,
  getBackupAt,
  getGrade,
  getProfile,
  getRestAfter,
  getSpecialText,
  getVolume,
  keepStorage,
  listProfiles,
  makeBackup,
  readBackup,
  removeProfile,
  restoreBackup,
  saveGrade,
  saveRestAfter,
  saveSpecialText,
  saveVolume,
  today,
  totalStars,
} from '../lib/storage';

/** 遊戲的字標（public/logo.svg，scripts/build-logo.mjs 產生） */
const Logo = () => <img className="logo" src="./logo.svg" alt="Yimm Phonics" draggable={false} />;

/** 家長設定要長按這麼久才會打開，避免小朋友誤觸 */
const HOLD_MS = 1200;

export default function Profiles({ onPick }: { onPick: (avatar: string) => void }) {
  const [kids, setKids] = useState(listProfiles);
  const [settings, setSettings] = useState(false);
  const refresh = () => setKids(listProfiles());

  // 還沒有任何小朋友：直接挑一個頭像就建立並開始
  if (kids.length === 0 && !settings) {
    return (
      <div className="screen center">
        <Logo />
        <div className="avatars">
          {AVATARS.map((a) => (
            <button
              key={a}
              className="avatar small"
              onClick={() => {
                addProfile(a);
                onPick(a);
              }}
              aria-label={`選 ${a}`}
            >
              <span className="emoji"><Emoji e={a} /></span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="topbar">
        <HoldButton onHold={() => setSettings(true)} />
        <FullscreenButton />
      </header>
      <Logo />
      <div className="avatars grow">
        {kids.map((a) => (
          <button key={a} className="avatar kid" onClick={() => onPick(a)} aria-label={`頭像 ${a}`}>
            <Character avatar={a} size="var(--kid-char)" />
            <span className="avatar-stars"><Emoji e="⭐" /> {totalStars(a)}</span>
          </button>
        ))}
      </div>
      {settings && (
        <ParentSettings
          kids={kids}
          onChange={refresh}
          onClose={() => {
            refresh();
            setSettings(false);
          }}
        />
      )}
    </div>
  );
}

export function HoldButton({ onHold, inline }: { onHold: () => void; inline?: boolean }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const from = useRef<{ x: number; y: number; t: number } | null>(null);
  const fire = () => {
    clearTimeout(timer.current);
    from.current = null;
    setHolding(false);
    onHold();
  };
  const start = (e: React.PointerEvent<HTMLButtonElement>) => {
    // 手指按住時會有一點點滑動：把這根手指綁在按鈕上，滑出按鈕邊緣也不算放開（平板上很容易發生）
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 舊瀏覽器不支援就照一般方式
    }
    from.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    setHolding(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(fire, HOLD_MS);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    from.current = null;
    setHolding(false);
  };
  const move = (e: React.PointerEvent) => {
    const f = from.current;
    // 真的滑走了（超過 40px）才取消
    if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 40) cancel();
  };
  const end = () => {
    // 計時器在背景被瀏覽器拖慢時，放開那一刻按得夠久也算
    if (from.current && Date.now() - from.current.t >= HOLD_MS) fire();
    else cancel();
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      className={'round hold' + (holding ? ' holding' : '')}
      style={inline ? undefined : { marginLeft: 'auto' }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="家長設定（長按）"
    >
      <Emoji e="⚙️" />
    </button>
  );
}

export function ParentSettings({
  kids,
  onChange,
  onClose,
}: {
  kids: string[];
  onChange: () => void;
  onClose: () => void;
}) {
  const [volume, setVol] = useState(getVolume);
  const [restAfter, setRest] = useState(getRestAfter);
  const unused = AVATARS.filter((a) => !kids.includes(a));

  const changeVolume = (v: number) => {
    setVol(v);
    setVolume(v);
    saveVolume(v);
  };
  const remove = (a: string) => {
    const stars = totalStars(a);
    if (window.confirm(`要刪除 ${a} 嗎？他的 ${stars} 顆星星和學習紀錄會一起刪掉，無法復原。`)) {
      removeProfile(a);
      onChange();
    }
  };

  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-label="家長設定">
        <h2>家長設定</h2>

        <section>
          <h3>音量</h3>
          <div className="volume-row">
            <span><Emoji e="🔈" /></span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              onChange={(e) => changeVolume(Number(e.target.value) / 100)}
              onPointerUp={() => void playSeq([promptClip('great')])}
              onKeyUp={() => void playSeq([promptClip('great')])}
              aria-label="音量"
            />
            <span><Emoji e="🔊" /></span>
            <span className="volume-value">{Math.round(volume * 100)}</span>
          </div>
          <p className="hint">放開滑桿會試播一次。這是遊戲內的音量，裝置本身的音量另外調。</p>
        </section>

        <section>
          <h3>一次玩幾輪就休息</h3>
          <div className="rest-row" role="radiogroup" aria-label="一次玩幾輪就休息">
            {[3, 5, 8, 10, 15, 0].map((n) => (
              <button
                key={n}
                role="radio"
                aria-checked={restAfter === n}
                className={'rest-opt' + (restAfter === n ? ' on' : '')}
                onClick={() => {
                  setRest(n);
                  saveRestAfter(n);
                }}
              >
                {n === 0 ? '不提醒' : `${n} 輪`}
              </button>
            ))}
          </div>
          <p className="hint">
            一輪是一關發音或一組單字（大約 3–5 分鐘）。玩到這個次數會出現休息畫面，回到選人畫面重新選一次就能再玩。
          </p>
        </section>

        <SpecialWords />

        <section>
          <h3>小朋友（{kids.length} 位）</h3>
          <div className="kid-list">
            {kids.map((a) => (
              <KidCard key={a} avatar={a} onRemove={() => remove(a)} />
            ))}
            {kids.length === 0 && <p className="hint">還沒有小朋友，從下面選一個頭像加入。</p>}
          </div>
          {kids.length > 0 && (
            <p className="hint">
              年級決定出題範圍：發音單元和單字主題只出這個年級和更低年級的內容。換年級不會影響星星、金幣和錯字本。
            </p>
          )}
          {unused.length > 0 && (
            <>
              <h3>加一位：選他的頭像</h3>
              <div className="kid-add">
                {unused.map((a) => (
                  <button
                    key={a}
                    onClick={() => {
                      addProfile(a);
                      onChange();
                    }}
                    aria-label={`新增 ${a}`}
                  >
                    <Emoji e={a} />
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <FamilySection />
        <Backup onRestored={onChange} />
        <AdminEntry />

        <p className="hint">
          字母音錄音：margo_heston「English Phonemes」(Freesound)，CC BY-NC 4.0，經裁剪。
        </p>

        {photoCount > 0 && <PhotoCredits />}

        <button className="sheet-done" onClick={onClose}>
          完成
        </button>
      </div>
    </div>
  );
}

/** 家長看的進度：練了多少、今天練了沒、哪些字和音最常錯 */
function KidCard({ avatar, onRemove }: { avatar: string; onRemove: () => void }) {
  const p = getProfile(avatar);
  const [grade, setGrade] = useState<Grade>(() => getGrade(avatar));
  const done = (r: Record<string, number> | undefined) => Object.values(r ?? {}).filter((n) => n > 0).length;
  // 發音只算這個年級（含更低年級）範圍內的關卡
  const inGrade = levels.filter((l) => unitGrade(l.unit) <= grade);
  const phonics = inGrade.filter((l) => p.stars[l.id] > 0).length;
  const d = p.daily;
  const lastDay = !d ? '還沒練習過' : d.date === today() ? `今天 ${d.rounds} 輪` : `上次是 ${d.date}`;
  const quest = d && d.date === today() && questDone(d.done ?? []) ? '（今日任務完成）' : '';
  const missed = Object.entries(p.misses ?? {})
    .sort((x, y) => y[1] - x[1])
    .slice(0, 8);
  // 至少聽過 4 次、答對率不到七成的音
  const weak = Object.entries(p.sounds)
    .filter(([, st]) => st.seen >= 4 && st.correct / st.seen < 0.7)
    .sort((x, y) => x[1].correct / x[1].seen - y[1].correct / y[1].seen)
    .slice(0, 5);
  const [open, setOpen] = useState(false);
  // 最近 7 天每天練了幾輪（最右邊是今天）
  const week = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (6 - i));
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    return { key, label: '日一二三四五六'[dt.getDay()], rounds: p.days?.[key] ?? 0 };
  });
  const weekMax = Math.max(1, ...week.map((d) => d.rounds));
  const activeDays = week.filter((d) => d.rounds > 0).length;
  // 每個練過的音的答對率，照教的順序排
  const practiced = letters.filter((l) => (p.sounds[l.letter]?.seen ?? 0) > 0);
  return (
    <div className="kid-card">
      <div className="kid-head">
        <span className="emoji"><Emoji e={avatar} /></span>
        <span className="kid-stars">
          <Emoji e="⭐" /> {totalStars(avatar)}　<Emoji e="🪙" /> {p.coins ?? 0}
        </span>
        <button className="kid-remove" onClick={onRemove} aria-label={`刪除 ${avatar}`}>
          <Emoji e="✕" />
        </button>
      </div>
      <div className="grade-row" role="radiogroup" aria-label={`${avatar} 的年級`}>
        <span className="grade-label">年級</span>
        {GRADES.map((g) => (
          <button
            key={g.grade}
            role="radio"
            aria-checked={grade === g.grade}
            className={'rest-opt' + (grade === g.grade ? ' on' : '')}
            onClick={() => {
              setGrade(g.grade);
              saveGrade(avatar, g.grade);
            }}
          >
            {g.label}
          </button>
        ))}
      </div>
      <dl className="kid-stats">
        <dt>練習</dt>
        <dd>
          {lastDay}
          {quest}
        </dd>
        <dt>發音</dt>
        <dd>
          過了 {phonics} / {inGrade.length} 關
        </dd>
        <dt>聽音選字</dt>
        <dd>練過 {done(p.vocab?.listen)} 組</dd>
        <dt>單字</dt>
        <dd>練過 {done(p.vocab?.cards)} 組</dd>
        <dt>錯字本</dt>
        <dd>還有 {Object.keys(p.wrong ?? {}).length} 個字沒複習好</dd>
        <dt>最常錯的字</dt>
        <dd className="en">{missed.length ? missed.map(([w, n]) => `${w} ×${n}`).join('、') : '—'}</dd>
        <dt>比較弱的音</dt>
        <dd className="en">
          {weak.length
            ? weak.map(([snd, st]) => `${snd}（${st.correct}/${st.seen}）`).join('、')
            : '—'}
        </dd>
      </dl>
      <div className="week" aria-label={`最近 7 天有 ${activeDays} 天練習`}>
        {week.map((d) => (
          <div key={d.key} className="week-day">
            <span className="week-num">{d.rounds || ''}</span>
            <span className="week-bar" style={{ height: `${(d.rounds / weekMax) * 36 + (d.rounds ? 4 : 2)}px` }} data-on={d.rounds > 0} />
            <span className="week-label">{d.label}</span>
          </div>
        ))}
        <span className="week-sum">最近 7 天練了 {activeDays} 天</span>
      </div>
      {practiced.length > 0 && (
        <>
          <button className="kid-more" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? '收起' : `每個音的答對率（${practiced.length} 個）`}
          </button>
          {open && (
            <div className="sound-grid">
              {practiced.map((l) => {
                const st = p.sounds[l.letter];
                const pct = Math.round((st.correct / st.seen) * 100);
                return (
                  <div key={l.letter} className={'sound-cell' + (pct < 70 ? ' low' : pct >= 90 ? ' high' : '')}>
                    <span className="en">{showOf(l.letter)}</span>
                    <span>{pct}%</span>
                    <small>{st.seen} 次</small>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** 照片的作者與授權（CC 授權要求標示）。點開才載入清單。 */
function PhotoCredits() {
  const [credits, setCredits] = useState<Record<string, PhotoCredit> | null>(null);
  return (
    <section>
      <h3>照片來源（{photoCount} 張）</h3>
      <p className="hint">單字照片來自 Wikimedia Commons 與 Openverse 收錄的 Flickr 等圖庫，各依原作者的授權使用（公眾領域或創用 CC），經縮小。</p>
      {credits ? (
        <ul className="credit-list">
          {Object.entries(credits).map(([word, c]) => (
            <li key={word}>
              <a href={c.page} target="_blank" rel="noreferrer">
                {word}
              </a>
              ：{c.author}（{c.license}）
            </li>
          ))}
        </ul>
      ) : (
        <button className="kid-more" onClick={() => void loadPhotoCredits().then(setCredits)}>
          顯示每張照片的作者與授權
        </button>
      )}
    </section>
  );
}

/** 考前練習：家長指定幾個字，首頁會多一個入口只考這幾個字 */
/**
 * 備份與還原：進度只存在這台裝置的瀏覽器裡，清除瀏覽資料或換裝置就沒了，
 * 所以讓家長把全部進度存成一個檔案，需要時再放回來。
 */
function Backup({ onRestored }: { onRestored: () => void }) {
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
    setMsg('備份檔已經下載，請收在雲端硬碟或傳給自己。');
  };
  const restore = async (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f) return;
    const backup = readBackup(await f.text());
    if (!backup) {
      setMsg('這不是這個遊戲的備份檔，沒有還原。');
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
    <section>
      <h3>備份進度</h3>
      {fileSaveStatus().on && familyId() && (
        <p className="hint ok" role="status">
          ✓ 進度會自動存到網站上（每天另外留一份當天的舊檔）。瀏覽器的資料被清掉時，再點一次我家的連結就會讀回來。
        </p>
      )}
      {fileSaveStatus().on && !familyId() && (
        <p className="hint ok" role="status">
          ✓ 進度會自動存到這台電腦的檔案：專案資料夾裡的 saves/progress.json（每天另外留一份當天的舊檔）。
          瀏覽器的資料被清掉時，下次開啟會自動從這個檔案讀回來。
        </p>
      )}
      {fileSaveStatus().on && familyId() ? (
        <p className="hint">換到另一台裝置玩，用上面「我家的連結」就好。備份檔是給想自己多留一份的家長用的。</p>
      ) : fileSaveStatus().on ? (
        <p className="hint">要換到另一台裝置玩，先在這裡下載備份檔，到那一台再用「從備份檔還原」把進度帶過去。</p>
      ) : (
        <p className="hint">
          星星、金幣、買過的裝飾都只存在這台裝置的這個瀏覽器裡。清除瀏覽資料、用無痕視窗、換一台裝置，進度就不在了；iPad／iPhone
          的 Safari 超過一週沒打開也可能自動清掉（把網頁「加入主畫面」再從主畫面開就不會）。建議每隔一陣子下載一份備份檔。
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
        上次備份：{at ?? '還沒備份過'}
        {kept !== null && (kept ? '　瀏覽器已答應不會自動清掉這裡的資料。' : '　這個瀏覽器沒有保證會一直留著資料，備份更重要。')}
      </p>
      {msg && (
        <p className="hint warn" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}

function SpecialWords() {
  const [text, setText] = useState(getSpecialText);
  const [words, setWords] = useState<SpecialWord[]>([]);
  useEffect(() => {
    let alive = true;
    void loadVocab().then((all) => alive && setWords(resolveSpecial(parseSpecial(text), all)));
    return () => {
      alive = false;
    };
  }, [text]);
  const noZh = words.filter((w) => !w.zh);
  return (
    <section>
      <h3>考前練習的單字{words.length > 0 ? `（${words.length} 個）` : ''}</h3>
      <textarea
        className="special-input"
        rows={5}
        value={text}
        placeholder={'一行一個英文字，例如：\napple\nschool\nkoala=無尾熊'}
        onChange={(e) => {
          setText(e.target.value);
          saveSpecialText(e.target.value);
        }}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="考前練習的單字"
      />
      {words.length > 0 && (
        <ul className="special-list">
          {words.map((w) => (
            <li key={w.word} className={w.zh ? '' : 'warn'}>
              <b className="en">{w.word}</b>
              <span>{w.zh || '沒有中文'}</span>
              {!w.known && w.zh && <small>自訂</small>}
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        有字的時候，首頁會出現「<Emoji e="🌟" /> 考前練習」，只用這幾個字出題：先看單字卡，再做聽音選字和看字選中文。一輪最多考{' '}
        {SPECIAL_ROUND} 個字（超過就每次隨機挑），清單最多 {SPECIAL_MAX} 個字。清空就會收起入口。
      </p>
      {noZh.length > 0 && (
        <p className="hint warn">
          {noZh.map((w) => w.word).join('、')} 不在 5000 字詞庫裡，只會出聽音題。要考中文意思請寫成「{noZh[0].word}=中文」。
        </p>
      )}
    </section>
  );
}
