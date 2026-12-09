import { useEffect, useRef, useState } from 'react';
import Emoji from '../Emoji';

/** 家長設定要長按這麼久才會打開，避免小朋友誤觸 */
const HOLD_MS = 1200;

export default function HoldButton({ onHold, inline }: { onHold: () => void; inline?: boolean }) {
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
