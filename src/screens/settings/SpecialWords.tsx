import { useEffect, useState } from 'react';
import Emoji from '../../Emoji';
import { SPECIAL_MAX, SPECIAL_ROUND, parseSpecial, resolveSpecial, type SpecialWord } from '../../lib/special';
import { loadVocab } from '../../lib/vocab';
import { getSpecialText, saveSpecialText } from '../../lib/storage';

/** 考前練習：家長指定幾個字，首頁會多一個入口只考這幾個字 */
export default function SpecialWords() {
  const [text, setText] = useState(getSpecialText);
  const [words, setWords] = useState<SpecialWord[]>([]);
  useEffect(() => {
    let alive = true;
    void loadVocab().then((all) => alive && setWords(resolveSpecial(parseSpecial(text), all)));
    return () => {
      alive = false;
    };
  }, [text]);
  const noZh = words.filter((w) => !w.zh);
  return (
    <details className="fold set-fold">
      <summary>
        <span className="fold-name">考前練習</span>
        <span className="fold-note">{words.length ? `${words.length} 個字` : '沒有指定'}</span>
      </summary>
      <textarea
        className="special-input"
        rows={5}
        value={text}
        placeholder={'一行一個英文字，例如：\napple\nschool\nkoala=無尾熊'}
        onChange={(e) => {
          setText(e.target.value);
          saveSpecialText(e.target.value);
        }}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="考前練習的單字"
      />
      {words.length > 0 && (
        <ul className="special-list">
          {words.map((w) => (
            <li key={w.word} className={w.zh ? '' : 'warn'}>
              <b className="en">{w.word}</b>
              <span>{w.zh || '沒有中文'}</span>
              {!w.known && w.zh && <small>自訂</small>}
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        填了字，首頁會多一個「<Emoji e="🌟" /> 考前練習」，只考這些字，一輪最多 {SPECIAL_ROUND} 個（最多可填 {SPECIAL_MAX} 個）。清空就收起來。
      </p>
      {noZh.length > 0 && (
        <p className="hint warn">
          {noZh.map((w) => w.word).join('、')} 查不到中文，只會考聽音。要加中文就寫「{noZh[0].word}=中文」。
        </p>
      )}
    </details>
  );
}
