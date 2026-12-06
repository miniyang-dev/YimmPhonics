import { useEffect, useMemo, useRef, useState } from 'react';
import { praiseClip } from '../data';
import Zhuyin from '../Zhuyin';
import { chime, playSeq, type Clip } from '../lib/audio';
import type { VocabMode } from '../lib/storage';
import { optionsFor, shuffle, type VocabWord } from '../lib/vocab';

const say = (w: VocabWord): Clip => ({ text: w.word, lang: 'en-US', rate: 0.8 });

type Props = {
  mode: VocabMode;
  words: VocabWord[];
  onExit: () => void;
  onFinish: (firstTry: number, total: number) => void;
};

/**
 * 一組單字的練習。
 * listen（聽音選字）：念一個英文字，從三個英文字裡選。
 * cards（單字）：先一張張看學習卡（英文、發音、中文注音），再做選擇題（看英文選中文）。
 */
export default function VocabRun({ mode, words, onExit, onFinish }: Props) {
  const [learning, setLearning] = useState(mode === 'cards');
  const [card, setCard] = useState(0);
  const questions = useMemo(() => shuffle(words), [words]);
  const [index, setIndex] = useState(0);
  const firstTries = useRef(0);

  const done = (firstTry: boolean) => {
    if (firstTry) firstTries.current++;
    if (index + 1 < questions.length) setIndex(index + 1);
    else onFinish(firstTries.current, questions.length);
  };

  return (
    <div className="screen">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="回首頁">
          🏠
        </button>
        <div className="dots">
          {words.map((_, i) => {
            const at = learning ? card : index;
            return <span key={i} className={'dot' + (i < at ? ' done' : i === at ? ' now' : '') + (learning ? ' learn' : '')} />;
          })}
        </div>
      </header>
      {learning ? (
        <LearnCard
          key={'c' + card}
          word={words[card]}
          first={card === 0}
          onPrev={() => setCard(card - 1)}
          onNext={() => (card + 1 < words.length ? setCard(card + 1) : setLearning(false))}
        />
      ) : (
        <Question key={'q' + index} mode={mode} target={questions[index]} set={words} onDone={done} />
      )}
    </div>
  );
}

function LearnCard({
  word,
  first,
  onPrev,
  onNext,
}: {
  word: VocabWord;
  first: boolean;
  onPrev: () => void;
  onNext: () => void;
}) {
  useEffect(() => {
    void playSeq([say(word)]);
  }, [word]);
  return (
    <div className="game">
      <button className="vocab-card" onClick={() => void playSeq([say(word)])} aria-label={`${word.word}，再聽一次`}>
        <span className="vocab-word letter">{word.word}</span>
        {word.ipa && <span className="vocab-ipa">/{word.ipa}/</span>}
        <Zhuyin text={word.zh} zhuyin={word.zhuyin} />
        <span className="picture-speaker">🔊</span>
      </button>
      <div className="result-actions">
        <button className="round large" onClick={onPrev} disabled={first} aria-label="上一個">
          ◀
        </button>
        <button className="round large primary" onClick={onNext} aria-label="下一個">
          ▶
        </button>
      </div>
    </div>
  );
}

function Question({
  mode,
  target,
  set,
  onDone,
}: {
  mode: VocabMode;
  target: VocabWord;
  set: VocabWord[];
  onDone: (firstTry: boolean) => void;
}) {
  const options = useMemo(() => optionsFor(target, set), [target, set]);
  const [shaking, setShaking] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const firstTry = useRef(true);
  const alive = useRef(true);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    alive.current = true;
    void playSeq([say(target)]);
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
    };
  }, [target]);

  const replay = () => void playSeq([say(target)]);

  const pick = (w: VocabWord, i: number) => {
    if (solved) return;
    if (w.word !== target.word) {
      firstTry.current = false;
      setShaking(i);
      timers.current.push(window.setTimeout(() => setShaking(null), 500));
      replay();
      return;
    }
    setSolved(true);
    chime();
    void (async () => {
      await new Promise((r) => setTimeout(r, 350));
      if (!alive.current) return;
      await playSeq([praiseClip()]);
      if (!alive.current) return;
      timers.current.push(window.setTimeout(() => onDone(firstTry.current), 250));
    })();
  };

  return (
    <div className="game">
      {mode === 'listen' ? (
        <button className="speaker" onClick={replay} aria-label="再聽一次">
          🔊
        </button>
      ) : (
        <button className="vocab-card small" onClick={replay} aria-label={`${target.word}，再聽一次`}>
          <span className="vocab-word letter">{target.word}</span>
          <span className="picture-speaker">🔊</span>
        </button>
      )}
      <div className="choices">
        {options.map((w, i) => (
          <button
            key={w.word}
            className={
              'choice' +
              (shaking === i ? ' shake' : '') +
              (solved ? (w.word === target.word ? ' right' : ' fade') : '')
            }
            onClick={() => pick(w, i)}
          >
            {mode === 'listen' ? (
              <span className="letter">{w.word}</span>
            ) : (
              <Zhuyin text={w.zh} zhuyin={w.zhuyin} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
