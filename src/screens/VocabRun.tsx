import { useEffect, useMemo, useRef, useState } from 'react';
import Emoji from '../Emoji';
import { praiseClip } from '../data';
import Zhuyin from '../Zhuyin';
import { chime, playSeq, type Clip } from '../lib/audio';
import type { VocabMode } from '../lib/storage';
import { photoOf } from '../lib/photos';
import { optionsFor, shuffle, similarOptions, spellOf, type VocabWord } from '../lib/vocab';

const KIND_ICON: Record<VocabMode, string> = { listen: '👂', cards: '📖', spell: '🔡' };

const say = (w: VocabWord): Clip => ({ text: w.word, lang: 'en-US', rate: 0.8 });

/** 一題：考哪個字、用哪種題型、其他選項從哪些字裡挑 */
export type VocabItem = { target: VocabWord; mode: VocabMode; pool: VocabWord[] };

type Props = {
  /** 先看的學習卡（沒有就直接開始做題） */
  learn?: VocabWord[];
  items: VocabItem[];
  onExit: () => void;
  onWrong: (item: VocabItem) => void;
  /** learned：第一次就答對，而且這一輪沒錯過這個字（可以從錯字本拿掉） */
  onRight: (item: VocabItem, learned: boolean) => void;
  onFinish: (firstTry: number, total: number) => void;
};

/**
 * 一輪單字練習。
 * listen 題（聽音選字）：念一個英文字，從三個英文字裡選。
 * cards 題（單字）：看英文選中文。前面可以先一張張看學習卡（英文、音標、發音、中文注音）。
 * spell 題（補字母）：看中文和圖、聽發音，選出挖掉的那個母音（c_t → a）。
 * 錯字本的複習也用這個元件：每一題照它當初錯的題型出。
 */
export default function VocabRun({ learn, items, onExit, onWrong, onRight, onFinish }: Props) {
  const [learning, setLearning] = useState(!!learn?.length);
  const [card, setCard] = useState(0);
  const [questions] = useState(() => shuffle(items));
  const [index, setIndex] = useState(0);
  const firstTries = useRef(0);
  // 這一輪答錯過的字：同一輪換個題型答對，不算「學會了」，不從錯字本拿掉
  const missed = useRef(new Set<string>());

  // 沒有題目（主題包的字都找不到）：直接回去，不要白畫面
  const empty = questions.length === 0;
  useEffect(() => {
    if (empty) onExit();
  }, [empty, onExit]);
  if (empty) return null;

  const wrong = () => {
    missed.current.add(questions[index].target.word);
    onWrong(questions[index]);
  };
  const done = (firstTry: boolean) => {
    onRight(questions[index], firstTry && !missed.current.has(questions[index].target.word));
    if (firstTry) firstTries.current++;
    if (index + 1 < questions.length) setIndex(index + 1);
    else onFinish(firstTries.current, questions.length);
  };

  const count = learning && learn ? learn.length : questions.length;
  const at = learning ? card : index;
  // 這一題是哪種練習（看單字卡的時候用第一題的）
  const kind = (learning ? questions[0] : questions[index])?.mode ?? 'cards';
  return (
    <div className={'screen play k-' + kind}>
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="離開">
          <Emoji e="🏠" />
        </button>
        <div className="dots">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={'dot' + (i < at ? ' done' : i === at ? ' now' : '') + (learning ? ' learn' : '')} />
          ))}
        </div>
        <span className="play-kind emoji" aria-hidden="true">
          <Emoji e={KIND_ICON[kind]} />
        </span>
      </header>
      {learning && learn ? (
        <LearnCard
          key={'c' + card}
          word={learn[card]}
          first={card === 0}
          onPrev={() => setCard(card - 1)}
          onNext={() => (card + 1 < learn.length ? setCard(card + 1) : setLearning(false))}
        />
      ) : (
        <Question key={'q' + index} item={questions[index]} onWrong={wrong} onDone={done} />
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
    <div className="game learn">
      <button className="vocab-card" onClick={() => void playSeq([say(word)])} aria-label={`${word.word}，再聽一次`}>
        {word.plain ? null : photoOf(word.word) ? (
          <img className="vocab-photo" src={photoOf(word.word)} alt="" draggable={false} />
        ) : (
          word.emoji && <span className="vocab-emoji emoji"><Emoji e={word.emoji} /></span>
        )}
        <span className="vocab-word letter">{word.word}</span>
        {word.ipa && <span className="vocab-ipa">/{word.ipa}/</span>}
        <Zhuyin text={word.zh} zhuyin={word.zhuyin} />
        <span className="picture-speaker"><Emoji e="🔊" /></span>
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
  item,
  onWrong,
  onDone,
}: {
  item: VocabItem;
  onWrong: () => void;
  onDone: (firstTry: boolean) => void;
}) {
  const { target, pool } = item;
  // 補字母：這個字沒有母音可以挖（my、fly）就改出看字選中文
  const spell = useMemo(() => (item.mode === 'spell' ? spellOf(target.word) : null), [item.mode, target]);
  const mode = item.mode === 'spell' ? 'cards' : item.mode;
  const options = useMemo(
    () => (mode === 'listen' ? similarOptions(target, pool) : optionsFor(target, pool)),
    [mode, target, pool],
  );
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

  const pick = (right: boolean, i: number) => {
    if (solved) return;
    if (!right) {
      if (firstTry.current) onWrong();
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

  if (spell) {
    const photo = target.plain ? undefined : photoOf(target.word);
    return (
      <div className="game spell">
        <button className="vocab-card small spell-card" onClick={replay} aria-label="再聽一次">
          {photo ? (
            <img className="vocab-photo" src={photo} alt="" draggable={false} />
          ) : (
            !target.plain && target.emoji && <span className="vocab-emoji emoji"><Emoji e={target.emoji} /></span>
          )}
          <Zhuyin text={target.zh} zhuyin={target.zhuyin} />
          <span className="vocab-word letter spell-word">
            {spell.before}
            <span className={'spell-gap' + (solved ? ' filled' : '')}>{solved ? spell.answer : ' '}</span>
            {spell.after}
          </span>
          <span className="picture-speaker"><Emoji e="🔊" /></span>
        </button>
        <div className="choices row">
          {spell.options.map((o, i) => (
            <button
              key={o}
              className={'choice' + (shaking === i ? ' shake' : '') + (solved ? (o === spell.answer ? ' right' : ' fade') : '')}
              onClick={() => pick(o === spell.answer, i)}
              aria-label={`字母 ${o}`}
            >
              <span className="letter">{o}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="game">
      {mode === 'listen' ? (
        <button className="speaker" onClick={replay} aria-label="再聽一次">
          <Emoji e="🔊" />
        </button>
      ) : (
        <button className="vocab-card small" onClick={replay} aria-label={`${target.word}，再聽一次`}>
          <span className="vocab-word letter">{target.word}</span>
          <span className="picture-speaker"><Emoji e="🔊" /></span>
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
            onClick={() => pick(w.word === target.word, i)}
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
