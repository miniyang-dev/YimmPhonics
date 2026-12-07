import { useEffect, useState } from 'react';

/**
 * 全螢幕切換按鈕。
 * iPad 的 Safari 只有加了 webkit 前綴的版本；iPhone 的 Safari 完全不支援網頁全螢幕，
 * 不支援的瀏覽器直接不顯示按鈕（那邊可以用「加入主畫面」，從主畫面開就沒有網址列）。
 */
type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type FsElement = HTMLElement & { webkitRequestFullscreen?: () => void };

const doc = document as FsDocument;
const supported = Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
const isFull = () => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

function toggle() {
  try {
    if (isFull()) {
      if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {});
      else doc.webkitExitFullscreen?.();
    } else {
      const el = document.documentElement as FsElement;
      if (el.requestFullscreen) void el.requestFullscreen().catch(() => {});
      else el.webkitRequestFullscreen?.();
    }
  } catch {
    // 被瀏覽器拒絕（例如不是使用者點擊觸發）就什麼都不做
  }
}

export default function FullscreenButton() {
  const [full, setFull] = useState(isFull);
  useEffect(() => {
    const sync = () => setFull(isFull());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);
  if (!supported) return null;
  return (
    <button className="round fs" onClick={toggle} aria-label={full ? '離開全螢幕' : '全螢幕'}>
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        {full ? (
          <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        ) : (
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        )}
      </svg>
    </button>
  );
}
