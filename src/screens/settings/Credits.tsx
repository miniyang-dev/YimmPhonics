import { useState } from 'react';
import { loadPhotoCredits, photoCount, type PhotoCredit } from '../../lib/photos';

/** 錄音和照片的授權標示（CC 授權要求標出來）。照片清單點開才載入。 */
export default function Credits() {
  const [credits, setCredits] = useState<Record<string, PhotoCredit> | null>(null);
  return (
    <details className="fold">
      <summary>
        <span className="fold-name">素材來源</span>
      </summary>
      <p className="hint">
        字母音：margo_heston「English Phonemes」（Freesound，CC BY-NC 4.0，經裁剪）。
        {photoCount > 0 && `單字照片 ${photoCount} 張，來自 Wikimedia Commons 和 Openverse，依各作者授權使用。`}
      </p>
      {photoCount === 0 ? null : credits ? (
        <ul className="credit-list">
          {Object.entries(credits).map(([word, c]) => (
            <li key={word}>
              <a href={c.page} target="_blank" rel="noreferrer">
                {word}
              </a>
              ：{c.author}（{c.license}）
            </li>
          ))}
        </ul>
      ) : (
        <button className="kid-more" onClick={() => void loadPhotoCredits().then(setCredits)}>
          看每張照片的作者
        </button>
      )}
    </details>
  );
}
