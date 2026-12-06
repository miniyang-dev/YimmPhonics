import { useRef, useState } from 'react';
import { levels, promptClip } from '../data';
import { playSeq, setVolume } from '../lib/audio';
import {
  AVATARS,
  QUEST_ROUNDS,
  addProfile,
  getProfile,
  getVolume,
  listProfiles,
  removeProfile,
  saveVolume,
  today,
  totalStars,
} from '../lib/storage';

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
              <span className="emoji">{a}</span>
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
      </header>
      <div className="avatars grow">
        {kids.map((a) => (
          <button key={a} className="avatar" onClick={() => onPick(a)} aria-label={`頭像 ${a}`}>
            <span className="emoji">{a}</span>
            <span className="avatar-stars">⭐ {totalStars(a)}</span>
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

function HoldButton({ onHold }: { onHold: () => void }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const start = () => {
    setHolding(true);
    timer.current = window.setTimeout(() => {
      setHolding(false);
      onHold();
    }, HOLD_MS);
  };
  const cancel = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  return (
    <button
      className={'round hold' + (holding ? ' holding' : '')}
      style={{ marginLeft: 'auto' }}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="家長設定（長按）"
    >
      ⚙️
    </button>
  );
}

function ParentSettings({
  kids,
  onChange,
  onClose,
}: {
  kids: string[];
  onChange: () => void;
  onClose: () => void;
}) {
  const [volume, setVol] = useState(getVolume);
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
            <span>🔈</span>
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
            <span>🔊</span>
            <span className="volume-value">{Math.round(volume * 100)}</span>
          </div>
          <p className="hint">放開滑桿會試播一次。這是遊戲內的音量，裝置本身的音量另外調。</p>
        </section>

        <section>
          <h3>小朋友（{kids.length} 位）</h3>
          <div className="kid-list">
            {kids.map((a) => (
              <KidCard key={a} avatar={a} onRemove={() => remove(a)} />
            ))}
            {kids.length === 0 && <p className="hint">還沒有小朋友，從下面選一個頭像加入。</p>}
          </div>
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
                    {a}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>

        <p className="hint">
          字母音錄音：margo_heston「English Phonemes」(Freesound)，CC BY-NC 4.0，經裁剪。
        </p>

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
  const done = (r: Record<string, number> | undefined) => Object.values(r ?? {}).filter((n) => n > 0).length;
  const phonics = levels.filter((l) => p.stars[l.id] > 0).length;
  const d = p.daily;
  const lastDay = !d ? '還沒練習過' : d.date === today() ? `今天 ${d.rounds} 輪` : `上次是 ${d.date}`;
  const quest = d && d.date === today() && d.rounds >= QUEST_ROUNDS ? '（今日任務完成）' : '';
  const missed = Object.entries(p.misses ?? {})
    .sort((x, y) => y[1] - x[1])
    .slice(0, 8);
  // 至少聽過 4 次、答對率不到七成的音
  const weak = Object.entries(p.sounds)
    .filter(([, st]) => st.seen >= 4 && st.correct / st.seen < 0.7)
    .sort((x, y) => x[1].correct / x[1].seen - y[1].correct / y[1].seen)
    .slice(0, 5);
  return (
    <div className="kid-card">
      <div className="kid-head">
        <span className="emoji">{avatar}</span>
        <span className="kid-stars">
          ⭐ {totalStars(avatar)}　🪙 {p.coins ?? 0}
        </span>
        <button className="kid-remove" onClick={onRemove} aria-label={`刪除 ${avatar}`}>
          ✕
        </button>
      </div>
      <dl className="kid-stats">
        <dt>練習</dt>
        <dd>
          {lastDay}
          {quest}
        </dd>
        <dt>發音</dt>
        <dd>
          過了 {phonics} / {levels.length} 關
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
    </div>
  );
}
