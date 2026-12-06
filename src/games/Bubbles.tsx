import { useEffect, useRef, useState } from 'react';
import Emoji from '../Emoji';
import { letterClip, praiseClip, promptClip, showOf } from '../data';
import { chime, playSeq } from '../lib/audio';

type Props = {
  target: string;
  options: string[];
  /** 這一關第一次出現這個玩法時，先念中文指示 */
  intro: boolean;
  onAttempt: (sound: string, correct: boolean) => void;
  onDone: (firstTry: boolean) => void;
};

/** 聽音戳泡泡：播一個音，戳對的字母泡泡。答錯只晃一下、再念一次。 */
export default function Bubbles({ target, options, intro, onAttempt, onDone }: Props) {
  const [shaking, setShaking] = useState<number | null>(null);
  const [popped, setPopped] = useState(false);
  const firstTry = useRef(true);
  const timers = useRef<number[]>([]);
  const alive = useRef(true);

  useEffect(() => {
    void playSeq(intro ? [promptClip('bubbles'), letterClip(target)] : [letterClip(target)]);
    alive.current = true;
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
    };
  }, [intro, target]);

  const replay = () => void playSeq([letterClip(target)]);

  const poke = (letter: string, index: number) => {
    if (popped) return;
    if (letter === target) {
      setPopped(true);
      if (firstTry.current) onAttempt(target, true);
      chime();
      // 叮咚聲之後念一句鼓勵，念完才換下一題
      void (async () => {
        await new Promise((r) => setTimeout(r, 350));
        if (!alive.current) return;
        await playSeq([praiseClip()]);
        if (!alive.current) return;
        timers.current.push(window.setTimeout(() => onDone(firstTry.current), 250));
      })();
    } else {
      if (firstTry.current) onAttempt(target, false);
      firstTry.current = false;
      setShaking(index);
      timers.current.push(window.setTimeout(() => setShaking(null), 500));
      replay();
    }
  };

  return (
    <div className="game">
      <button className="speaker" onClick={replay} aria-label="再聽一次">
        <Emoji e="🔊" />
      </button>
      <div className="bubbles">
        {options.map((letter, i) => (
          <button
            key={i}
            className={
              'bubble' +
              (shaking === i ? ' shake' : '') +
              (popped ? (letter === target ? ' pop' : ' fade') : '')
            }
            style={{ animationDelay: `${-i * 0.7}s` }}
            onClick={() => poke(letter, i)}
            aria-label={showOf(letter)}
          >
            <span className={'letter len' + showOf(letter).length}>{showOf(letter)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
