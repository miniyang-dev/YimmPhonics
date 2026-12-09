import { useEffect } from 'react';
import Emoji from '../Emoji';
import Character from '../Character';
import { promptClip } from '../data';
import { playSeq } from '../lib/audio';
import { Stars } from '../components/ui';

/** 一輪結束：星星、金幣，下一步（回選單、再玩一次、下一關）；玩夠輪數就請他休息 */
export default function Result({
  avatar,
  stars,
  coins,
  rest,
  onHome,
  onBack,
  onReplay,
  onNext,
}: {
  avatar: string;
  stars: number;
  coins: number;
  rest: boolean;
  onHome: () => void;
  onBack: () => void;
  onReplay?: () => void;
  onNext?: () => void;
}) {
  useEffect(() => {
    void playSeq(rest ? [promptClip('done'), promptClip('rest')] : [promptClip('great'), promptClip('done')]);
  }, [rest]);

  return (
    <div className="screen center">
      <div className="result-card">
        <div className="result-me">
          <Character avatar={avatar} size="var(--result-char)" />
        </div>
        <div className="result-main">
          <Stars stars={stars} big />
          <div className="result-coins" aria-label={`得到 ${coins} 個金幣`}>
            +{coins} <Emoji e="🪙" />
          </div>
          {rest && <div className="rest"><Emoji e="🌙" /></div>}
          <div className="result-actions">
            <button className="round large" onClick={rest ? onHome : onBack} aria-label={rest ? '回首頁' : '回選單'}>
              <Emoji e="🏠" />
            </button>
            {!rest && onReplay && (
              <button className="round large" onClick={onReplay} aria-label="再玩一次">
                <Emoji e="🔁" />
              </button>
            )}
            {!rest && onNext && (
              <button className="round large primary" onClick={onNext} aria-label="下一關">
                ▶
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
