import { useEffect, useRef, useState } from 'react';
import Emoji from '../Emoji';
import { letterClip, praiseClip, promptClip, showOf, wordClip, type Word } from '../data';
import { chime, playSeq } from '../lib/audio';
import { photoOf } from '../lib/photos';
import { tilesOf } from '../lib/quiz';
import Zhuyin from '../Zhuyin';

type Props = {
  word: Word;
  tray: string[];
  /** 每一格要不要顯示淡淡的提示字母（前幾關、或還沒教到的字母） */
  hint: boolean[];
  intro: boolean;
  onAttempt: (sound: string, correct: boolean) => void;
  onDone: (firstTry: boolean) => void;
};

type Drag = { id: number; pointerId: number; startX: number; startY: number; dx: number; dy: number };

/**
 * 拼字積木：看圖、聽字，把字母拖（或點）進格子。
 * 每放一個念一次那個音，放完整個字連起來念。放錯只晃一下、念出那一格的音。
 */
export default function Blocks({ word, tray, hint, intro, onAttempt, onDone }: Props) {
  // 通常一塊積木就是一個音；cake 這種字積木是 c-a-k-e，每塊念的音另外指定
  const tiles = tilesOf(word);
  const says = word.says ?? word.sounds;
  const [filled, setFilled] = useState<boolean[]>(() => tiles.map(() => false));
  const [used, setUsed] = useState<boolean[]>(() => tray.map(() => false));
  const [drag, setDragState] = useState<Drag | null>(null);
  // 放開時要讀到最新的拖曳狀態（不能靠上一次 render 的閉包），所以另外放一份在 ref
  const dragRef = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => {
    dragRef.current = d;
    setDragState(d);
  };
  const [shaking, setShaking] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const firstTry = useRef(true);
  const missed = useRef(new Set<number>());
  const alive = useRef(true);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    alive.current = true;
    void playSeq(intro ? [promptClip('blocks'), wordClip(word)] : [wordClip(word)]);
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
    };
  }, [intro, word]);

  const tryPlace = (tileId: number, slot: number) => {
    if (solved || filled[slot] || used[tileId]) return;
    const expected = tiles[slot];
    const sound = says[slot];
    if (tray[tileId] !== expected) {
      // 每一格只記第一次的對錯，避免亂試把答對率洗掉
      if (!missed.current.has(slot) && sound) onAttempt(sound, false);
      missed.current.add(slot);
      firstTry.current = false;
      setShaking(tileId);
      timers.current.push(window.setTimeout(() => setShaking(null), 500));
      if (sound) void playSeq([letterClip(sound)]);
      return;
    }
    if (!missed.current.has(slot) && sound) onAttempt(sound, true);
    const nextFilled = filled.map((f, i) => f || i === slot);
    setFilled(nextFilled);
    setUsed(used.map((u, i) => u || i === tileId));
    if (nextFilled.every(Boolean)) {
      setSolved(true);
      void (async () => {
        await playSeq([...word.sounds.map(letterClip), wordClip(word)], 180);
        if (!alive.current) return;
        chime();
        await playSeq([praiseClip()]);
        if (!alive.current) return;
        timers.current.push(window.setTimeout(() => onDone(firstTry.current), 300));
      })();
    } else if (sound) {
      void playSeq([letterClip(sound)]);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, id: number) => {
    // 已經有一隻手指在拖了：第二隻手指不理，免得放下時擺錯積木
    if (solved || used[id] || dragRef.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 抓不到指標也還能用點的
    }
    setDrag({ id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0 });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    setDrag({ ...drag, dx: e.clientX - drag.startX, dy: e.clientY - drag.startY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const moved = Math.hypot(drag.dx, drag.dy);
    setDrag(null);
    if (moved < 12) {
      // 當成「點一下」：放進第一個空格
      const next = filled.findIndex((f) => !f);
      if (next >= 0) tryPlace(drag.id, next);
      return;
    }
    const hit = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((el) => el instanceof HTMLElement && el.dataset.slot !== undefined) as HTMLElement | undefined;
    if (hit) tryPlace(drag.id, Number(hit.dataset.slot));
  };

  return (
    <div className="game blocks">
      <button className="picture" onClick={() => void playSeq([wordClip(word)])} aria-label="再聽一次">
        {photoOf(word.word) ? (
          <img className="picture-photo" src={photoOf(word.word)} alt="" draggable={false} />
        ) : (
          <span className="emoji"><Emoji e={word.image} /></span>
        )}
        <Zhuyin text={word.zh} zhuyin={word.zhuyin} />
        <span className="picture-speaker"><Emoji e="🔊" /></span>
      </button>

      <div className={'slots n' + tiles.length + (solved ? ' solved' : '')}>
        {tiles.map((s, i) => (
          <div key={i} className={'slot' + (filled[i] ? ' filled' : '') + (says[i] === '' ? ' silent' : '')} data-slot={i}>
            <span className={'letter len' + showOf(s).length + (filled[i] ? '' : ' ghost')}>
              {filled[i] || hint[i] ? showOf(s) : ''}
            </span>
          </div>
        ))}
      </div>

      <div className={'tray n' + tray.length}>
        {tray.map((letter, id) => {
          const dragging = drag?.id === id;
          return (
            <button
              key={id}
              className={
                'tile' +
                (used[id] ? ' used' : '') +
                (dragging ? ' dragging' : '') +
                (shaking === id ? ' shake' : '')
              }
              style={dragging ? { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.1)` } : undefined}
              onPointerDown={(e) => onPointerDown(e, id)}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => setDrag(null)}
              aria-label={showOf(letter)}
            >
              <span className={'letter len' + showOf(letter).length}>{showOf(letter)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
