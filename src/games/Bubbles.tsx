import { useAnswerFeedback } from '../hooks/useAnswerFeedback';
import Emoji from '../Emoji';
import { letterClip, promptClip, showOf } from '../data';
import { playSeq } from '../lib/audio';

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
  const { shaking, solved: popped, firstTry, miss, win } = useAnswerFeedback(
    intro ? [promptClip('bubbles'), letterClip(target)] : [letterClip(target)],
    onDone,
    () => onAttempt(target, false),
  );

  const replay = () => void playSeq([letterClip(target)]);

  const poke = (letter: string, index: number) => {
    if (popped) return;
    if (letter === target) {
      if (firstTry()) onAttempt(target, true);
      win();
    } else {
      miss(index, [letterClip(target)]);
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
