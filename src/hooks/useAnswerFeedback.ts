// 每一題共用的作答回饋：題目出現時念一次、答錯晃一下（可以再念一次）、答對叮一聲念鼓勵，再換下一題。
// 發音、單字、句子的每一種題目都用這個，節奏才會一致。
import { useEffect, useRef, useState } from 'react';
import { praiseClip } from '../data';
import { chime, playSeq, type Clip } from '../lib/audio';

/** 答錯時晃多久 */
const SHAKE_MS = 500;
/** 叮一聲之後隔多久念鼓勵 */
const PRAISE_DELAY_MS = 300;
/** 念完鼓勵隔多久換下一題 */
const NEXT_DELAY_MS = 250;

/**
 * intro：題目出現時念的（只念一次；題目元件每題都有自己的 key，換題就會重來）。
 * onMiss：這一題第一次答錯時呼叫（記錯字本、答對率）。
 */
export function useAnswerFeedback(intro: Clip[], onDone: (firstTry: boolean) => void, onMiss?: () => void) {
  const [shaking, setShaking] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const first = useRef(true);
  const alive = useRef(true);
  const timers = useRef<number[]>([]);
  const introClips = useRef(intro);

  useEffect(() => {
    alive.current = true;
    void playSeq(introClips.current);
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
    };
  }, []);

  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  /** 答錯：第 i 個選項晃一下，有 replay 就再念一次 */
  const miss = (i: number, replay?: Clip[]) => {
    if (first.current) onMiss?.();
    first.current = false;
    setShaking(i);
    later(() => setShaking(null), SHAKE_MS);
    if (replay) void playSeq(replay);
  };

  /**
   * 答對：叮一聲、念 then（例如整句再念一次）和鼓勵，再換下一題。
   * spelled：先把答案一個音一個音念出來再叮（拼字積木用）。
   */
  const win = (then: Clip[] = [], spelled?: { clips: Clip[]; gap: number }) => {
    setSolved(true);
    void (async () => {
      if (spelled) {
        await playSeq(spelled.clips, spelled.gap);
        if (!alive.current) return;
        chime();
      } else {
        chime();
        await new Promise((r) => setTimeout(r, PRAISE_DELAY_MS));
        if (!alive.current) return;
      }
      await playSeq([...then, praiseClip()]);
      if (!alive.current) return;
      later(() => onDone(first.current), NEXT_DELAY_MS);
    })();
  };

  return { shaking, solved, firstTry: () => first.current, miss, win };
}
