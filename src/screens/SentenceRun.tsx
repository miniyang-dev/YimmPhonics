import { useEffect, useMemo, useRef, useState } from 'react';
import Emoji from '../Emoji';
import Pic from '../Pic';
import { ZhuyinText } from '../Zhuyin';
import { praiseClip } from '../data';
import { chime, playSeq, type Clip } from '../lib/audio';
import {
  KIND_ICON,
  answerClip,
  answerOptions,
  distractors,
  fullClip,
  questionClip,
  wordsToBuild,
  type SentenceItem,
  type SentenceQuestion,
} from '../lib/sentences';
import { shuffle } from '../lib/vocab';

type Props = {
  questions: SentenceQuestion[];
  onExit: () => void;
  onFinish: (firstTry: number, total: number) => void;
  /** 這一題第一次答錯（錯句本用） */
  onWrong?: (q: SentenceQuestion) => void;
  /** 這一題答對；firstTry＝一次就對 */
  onRight?: (q: SentenceQuestion, firstTry: boolean) => void;
};
type QProps = { q: SentenceQuestion; onDone: (firstTry: boolean) => void; onMiss: () => void };

/** 一輪句子練習：一包句型、最多 8 題，題型輪流出（見 lib/sentences.ts） */
export default function SentenceRun({ questions, onExit, onFinish, onWrong, onRight }: Props) {
  const [index, setIndex] = useState(0);
  const firstTries = useRef(0);
  const empty = questions.length === 0;
  useEffect(() => {
    if (empty) onExit();
  }, [empty, onExit]);
  if (empty) return null;

  const q = questions[index];
  const done = (firstTry: boolean) => {
    if (firstTry) firstTries.current++;
    onRight?.(q, firstTry);
    if (index + 1 < questions.length) setIndex(index + 1);
    else onFinish(firstTries.current, questions.length);
  };
  return (
    <div className="screen play k-sentence">
      <header className="topbar">
        <button className="round" onClick={onExit} aria-label="離開">
          <Emoji e="🏠" />
        </button>
        <div className="dots">
          {questions.map((_, i) => (
            <span key={i} className={'dot' + (i < index ? ' done' : i === index ? ' now' : '')} />
          ))}
        </div>
        <span className="play-kind emoji" aria-hidden="true">
          <Emoji e={KIND_ICON[q.kind]} />
        </span>
      </header>
      {q.kind === 'listen' && <ListenPick key={index} q={q} onDone={done} onMiss={() => onWrong?.(q)} />}
      {q.kind === 'build' && <Build key={index} q={q} onDone={done} onMiss={() => onWrong?.(q)} />}
      {q.kind === 'blank' && <Blank key={index} q={q} onDone={done} onMiss={() => onWrong?.(q)} />}
      {q.kind === 'qa' && <Answer key={index} q={q} onDone={done} onMiss={() => onWrong?.(q)} />}
    </div>
  );
}

/** 每一題共用的：自動念題目、答錯晃一下、答對念鼓勵再換下一題 */
function useQuestion(intro: Clip[], onDone: (firstTry: boolean) => void, onMiss: () => void) {
  const [shaking, setShaking] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const firstTry = useRef(true);
  const alive = useRef(true);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    alive.current = true;
    void playSeq(intro);
    const pending = timers.current;
    return () => {
      alive.current = false;
      pending.forEach(clearTimeout);
    };
    // 只在題目出現時念一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const miss = (i: number, replay?: Clip[]) => {
    if (firstTry.current) onMiss();
    firstTry.current = false;
    setShaking(i);
    timers.current.push(window.setTimeout(() => setShaking(null), 500));
    if (replay) void playSeq(replay);
  };
  /** 答對：先播 then（例如整句再念一次），再念鼓勵 */
  const win = (then: Clip[] = []) => {
    setSolved(true);
    chime();
    void (async () => {
      await new Promise((r) => setTimeout(r, 300));
      if (!alive.current) return;
      await playSeq([...then, praiseClip()]);
      if (!alive.current) return;
      timers.current.push(window.setTimeout(() => onDone(firstTry.current), 250));
    })();
  };
  return { shaking, solved, miss, win };
}

/** quiet：現在不能聽（聽了就知道答案），不顯示喇叭，點了也沒反應 */
function PictureCard({
  item,
  onClick,
  showZh = true,
  quiet = false,
}: {
  item: SentenceItem;
  onClick: () => void;
  showZh?: boolean;
  quiet?: boolean;
}) {
  return (
    <button
      className={'picture sentence-picture' + (quiet ? ' quiet' : '')}
      onClick={quiet ? undefined : onClick}
      aria-label={quiet ? '題目的圖' : '再聽一次'}
    >
      <Pic pic={item.pic} />
      {showZh && <ZhuyinText text={item.zh} zhuyin={item.zhuyin} />}
      {!quiet && <span className="picture-speaker"><Emoji e="🔊" /></span>}
    </button>
  );
}

/** 聽句選圖 */
function ListenPick({ q, onDone, onMiss }: QProps) {
  const { item, pattern } = q;
  const options = useMemo(
    () => shuffle([item, ...shuffle(distractors(item, pattern)).slice(0, 2)]),
    [item, pattern],
  );
  const { shaking, solved, miss, win } = useQuestion([fullClip(item)], onDone, onMiss);
  const replay = () => void playSeq([fullClip(item)]);
  return (
    <div className="game">
      <button className="speaker" onClick={replay} aria-label="再聽一次">
        <Emoji e="🔊" />
      </button>
      <div className="pic-choices">
        {options.map((o, i) => (
          <button
            key={o.pic}
            className={'pic-choice' + (shaking === i ? ' shake' : '') + (solved ? (o === item ? ' right' : ' fade') : '')}
            onClick={() => (solved ? undefined : o === item ? win() : miss(i, [fullClip(item)]))}
            aria-label={`第 ${i + 1} 張圖`}
          >
            <Pic pic={o.pic} />
          </button>
        ))}
      </div>
    </div>
  );
}

/** 句子積木：照順序點單字（點錯晃一下，不會放進去） */
function Build({ q, onDone, onMiss }: QProps) {
  const { item } = q;
  const words = useMemo(() => wordsToBuild(item), [item]);
  // 打亂；剛好跟原本一樣就再打亂（只有一個字的除外）
  const tray = useMemo(() => {
    let t = shuffle(words.map((w, i) => ({ w, i })));
    for (let n = 0; n < 5 && words.length > 1 && t.every((x, k) => x.w === words[k]); n++) t = shuffle(t);
    return t;
  }, [words]);
  const [placed, setPlaced] = useState<number[]>([]); // tray 的編號，照放進去的順序
  const { shaking, solved, miss, win } = useQuestion([fullClip(item)], onDone, onMiss);
  const replay = () => void playSeq([fullClip(item)]);
  const pick = (k: number) => {
    if (solved || placed.includes(k)) return;
    // 同樣的字（the、the）哪一個都可以
    if (tray[k].w !== words[placed.length]) return miss(k);
    const next = [...placed, k];
    setPlaced(next);
    if (next.length === words.length) win([answerClip(item)]);
  };
  return (
    <div className="game build">
      <PictureCard item={item} onClick={replay} />
      <div className="sentence-side">
      {item.q && <div className="sentence-q letter">{item.q}</div>}
      <div className={'sentence-line' + (solved ? ' solved' : '')}>
        {words.map((w, i) => (
          <span key={i} className={'word-slot' + (i < placed.length ? ' filled' : '')}>
            <span className="letter">{i < placed.length ? w : ' '.repeat(Math.max(2, Math.ceil(w.length * 0.8)))}</span>
          </span>
        ))}
      </div>
      <div className="word-tray">
        {tray.map((t, k) => (
          <button
            key={k}
            className={'word-tile' + (placed.includes(k) ? ' used' : '') + (shaking === k ? ' shake' : '')}
            onClick={() => pick(k)}
            disabled={placed.includes(k)}
          >
            <span className="letter">{t.w}</span>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}

/** 選字填空 */
function Blank({ q, onDone, onMiss }: QProps) {
  const { item, pattern } = q;
  const blank = item.blank!;
  const options = useMemo(() => shuffle(blank.options), [blank]);
  // 空格在回答裡：先念問句；整句都是要填的（I ___ a pencil.）就不念，免得聽到答案
  const intro = item.q ? [questionClip(item)] : [];
  const { shaking, solved, miss, win } = useQuestion(intro, onDone, onMiss);
  const [before, after] = blank.text.split('___');
  // 1-2 年級的小字練習：整句念出來就聽到答案了，所以答對以後才能聽（答對時本來就會念一次）
  const quiet = pattern.grade === 1 && !item.q && !solved;
  return (
    <div className="game">
      <PictureCard item={item} quiet={quiet} onClick={() => void playSeq(intro.length ? intro : [fullClip(item)])} />
      <div className="sentence-side">
      {item.q && <div className="sentence-q letter">{item.q}</div>}
      <div className="sentence-blank letter">
        {before}
        <span className={'blank-box' + (solved ? ' filled' : '')}>{solved ? blank.answer : ' '}</span>
        {after}
      </div>
      <div className="choices row" style={{ ['--len' as string]: Math.max(...blank.options.map((o) => o.length)) }}>
        {options.map((o, i) => (
          <button
            key={o}
            className={'choice' + (shaking === i ? ' shake' : '') + (solved ? (o === blank.answer ? ' right' : ' fade') : '')}
            onClick={() => (solved ? undefined : o === blank.answer ? win([answerClip(item)]) : miss(i))}
          >
            <span className="letter">{o}</span>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}

/** 看圖選回答 */
function Answer({ q, onDone, onMiss }: QProps) {
  const { item, pattern } = q;
  const options = useMemo(() => answerOptions(item, pattern), [item, pattern]);
  const { shaking, solved, miss, win } = useQuestion([questionClip(item)], onDone, onMiss);
  return (
    <div className="game">
      <PictureCard item={item} onClick={() => void playSeq([questionClip(item)])} showZh={false} />
      <div className="sentence-side">
      <div className="sentence-q letter">{item.q}</div>
      <div className="choices">
        {options.map((o, i) => (
          <button
            key={o}
            className={'choice' + (shaking === i ? ' shake' : '') + (solved ? (o === item.a ? ' right' : ' fade') : '')}
            onClick={() => (solved ? undefined : o === item.a ? win([answerClip(item)]) : miss(i, [questionClip(item)]))}
          >
            <span className="letter">{o}</span>
          </button>
        ))}
      </div>
      </div>
    </div>
  );
}
