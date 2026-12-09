import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import FullscreenButton from '../Fullscreen';
import Character from '../Character';
import { AVATARS, addProfile, listProfiles, subscribeStore, totalStars } from '../lib/storage';
import Logo from '../components/Logo';
import HoldButton from '../components/HoldButton';
import ParentSettings from './settings/ParentSettings';

export default function Profiles({ onPick }: { onPick: (avatar: string) => void }) {
  const [kids, setKids] = useState(listProfiles);
  // 從存檔讀回來（新裝置第一次同步比較慢）時，清單要跟著換
  useEffect(() => subscribeStore(() => setKids(listProfiles())), []);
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
