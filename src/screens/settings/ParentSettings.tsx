import { useState } from 'react';
import Emoji from '../../Emoji';
import { promptClip } from '../../data';
import { playSeq, setVolume } from '../../lib/audio';
import { AdminEntry, FamilySection } from '../Family';
import {
  AVATARS,
  addProfile,
  getRestAfter,
  getVolume,
  removeProfile,
  saveRestAfter,
  saveVolume,
  totalStars,
} from '../../lib/storage';
import KidCard from './KidCard';
import Credits from './Credits';
import Backup from './Backup';
import SpecialWords from './SpecialWords';

export default function ParentSettings({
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
      <div className="sheet settings" role="dialog" aria-label="家長設定">
        <h2>家長設定</h2>
        <div className="settings-cols">
          <section className="settings-col">
            <h3 className="set-head">小朋友</h3>
            <div className="kid-list">
              {kids.map((a) => (
                <KidCard key={a} avatar={a} onRemove={() => remove(a)} />
              ))}
              {kids.length === 0 && <p className="hint">還沒有小朋友，從下面挑一個頭像。</p>}
            </div>
            {unused.length > 0 && (
              <details className="fold add-kid" open={kids.length === 0}>
                <summary>
                  <span className="fold-name">新增小朋友</span>
                </summary>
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
              </details>
            )}
          </section>

          <section className="settings-col">
            <h3 className="set-head">設定</h3>
            <div className="set-row stack">
              <div className="set-line">
                <span className="set-name">休息提醒</span>
                <span className="set-note">一輪約 3–5 分鐘</span>
              </div>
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
            </div>
            <div className="set-row">
              <span className="set-name">音量</span>
              <div className="volume-row">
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
                <span className="volume-value">{Math.round(volume * 100)}</span>
              </div>
            </div>
            <SpecialWords />

            <h3 className="set-head">其他</h3>
            <FamilySection />
            <Backup onRestored={onChange} />
            <AdminEntry />
            <Credits />
          </section>
        </div>

        <button className="sheet-done" onClick={onClose}>
          完成
        </button>
      </div>
    </div>
  );
}
