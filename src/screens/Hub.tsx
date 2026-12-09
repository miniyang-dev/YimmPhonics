import { useEffect, useState } from 'react';
import { useStoreVersion } from '../hooks/useStoreVersion';
import Emoji from '../Emoji';
import FullscreenButton from '../Fullscreen';
import Character from '../Character';
import Zhuyin from '../Zhuyin';
import { chime } from '../lib/audio';
import { SHOP, shopItem } from '../lib/shop';
import { VOCAB_MODES } from '../lib/modes';
import {
  AVATARS,
  questDone as isQuestDone,
  claimChest,
  getDaily,
  getProfile,
  getSpecialText,
  listProfiles,
  pruneVocabWrong,
  totalStars,
  type ChestReward,
  type QuestKind,
} from '../lib/storage';
import { loadVocab } from '../lib/vocab';
import { parseSpecial } from '../lib/special';
import HoldButton from '../components/HoldButton';
import ParentSettings from './settings/ParentSettings';
import type { Screen } from './types';

/** 寶箱可能送的裝飾：便宜的那些 */
const CHEST_GIFTS = SHOP.filter((i) => i.price <= 75).map((i) => i.id);

/** 三種練習：首頁的三張大卡，也是今日任務的三關（各過一關才能開寶箱） */
const PLAYS: { kind: QuestKind; icon: string; zh: string; zhuyin: string; screen: Screen }[] = [
  { kind: 'phonics', icon: '🔤', zh: '發音', zhuyin: 'ㄈㄚ ㄧㄣ', screen: { name: 'phonics' } },
  { kind: 'listen', ...VOCAB_MODES.listen, screen: { name: 'vocabSets', mode: 'listen' } },
  { kind: 'cards', ...VOCAB_MODES.cards, screen: { name: 'vocabSets', mode: 'cards' } },
];

/** 首頁：一邊是「我」（角色、金幣、星星、商店），一邊是「今天要做的事」（三種練習與加強練習） */
export default function Hub({
  avatar,
  onSwitch,
  onChangeAvatar,
  onOpen,
  onReview,
  onSpecial,
}: {
  avatar: string;
  onSwitch: () => void;
  onChangeAvatar: (to: string) => void;
  onOpen: (s: Screen) => void;
  onReview: () => void;
  onSpecial: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [settings, setSettings] = useState(false);
  useStoreVersion();
  const [reward, setReward] = useState<ChestReward | null>(null);
  // 先在背景載入詞庫：點錯字本、考前練習時馬上就能開始。
  // 順便把詞庫裡已經沒有的字從錯字本拿掉，免得按鈕顯示有字、點了卻沒反應
  useEffect(() => {
    let alive = true;
    void loadVocab().then((all) => {
      const known = new Set(all.map((w) => w.word));
      if (alive) pruneVocabWrong(avatar, (w) => known.has(w));
    });
    return () => {
      alive = false;
    };
  }, [avatar]);
  const profile = getProfile(avatar);
  const coins = profile.coins ?? 0;
  const wrongCount = Object.keys(profile.wrong ?? {}).length;
  // 家長有設定考前練習的字才顯示入口
  const specialCount = parseSpecial(getSpecialText()).length;
  const daily = getDaily(avatar);
  // 今日任務：發音、聽音選字、單字各過一關
  const questDone = isQuestDone(daily.done);
  const left = PLAYS.filter((p) => !daily.done.includes(p.kind));
  // 還沒過的第一關：卡片上會有提示，小朋友不用想先玩哪個
  const next = left[0]?.kind;
  const chestReady = questDone && !daily.claimed;
  const openChest = () => {
    const r = claimChest(avatar, CHEST_GIFTS);
    if (r) {
      chime();
      setReward(r);
    }
  };
  return (
    <div className="screen home">
      <aside className="home-me">
        <button className="round home-back" onClick={onSwitch} aria-label="回上一頁：選小朋友">
          <span className="back-arrow" aria-hidden="true" />
        </button>
        <button className="home-char" onClick={() => setPicking(true)} aria-label="換動物或換人">
          <Character avatar={avatar} size="var(--home-char)" />
        </button>
        <div className="home-wallet">
          <div className="coins" aria-label={`金幣 ${coins}`}>
            <Emoji e="🪙" /> {coins}
          </div>
          <div className="total-stars" aria-label={`星星 ${totalStars(avatar)}`}>
            <Emoji e="⭐" /> {totalStars(avatar)}
          </div>
        </div>
        <button className="home-shop" onClick={() => onOpen({ name: 'shop' })}>
          <span className="emoji"><Emoji e="🛍️" /></span>
          <Zhuyin text="商店" zhuyin="ㄕㄤ ㄉㄧㄢˋ" />
        </button>
      </aside>
      <main className="home-today">
        <header className="home-head">
          <Zhuyin text="今日任務" zhuyin="ㄐㄧㄣ ㄖˋ ㄖㄣˋ ㄨˋ" />
          <button
            className={'chest-track' + (chestReady ? ' ready' : '') + (daily.claimed ? ' claimed' : '')}
            disabled={!chestReady}
            onClick={openChest}
            aria-label={
              daily.claimed
                ? '今天的寶箱已經開過了'
                : questDone
                  ? '打開今天的寶箱'
                  : `今天的任務：發音、聽音選字、單字各過一關，還差 ${left.map((p) => p.zh).join('、')}`
            }
          >
            {PLAYS.map((p) => (
              <span key={p.kind} className={'chest-seg' + (daily.done.includes(p.kind) ? ' on' : '')} />
            ))}
            <span className="chest-box emoji"><Emoji e={daily.claimed ? '✅' : '🎁'} /></span>
          </button>
          <HoldButton inline onHold={() => setSettings(true)} />
          <FullscreenButton />
        </header>
        <div className="home-plays">
          {PLAYS.map((p) => {
            const done = daily.done.includes(p.kind);
            const state = done ? ' done' : p.kind === next ? ' next' : '';
            return (
              <button
                key={p.kind}
                className={`play-card k-${p.kind}${state}`}
                onClick={() => onOpen(p.screen)}
                aria-label={p.zh + (done ? '（今天過關了）' : p.kind === next ? '（下一關）' : '')}
              >
                <span className="emoji"><Emoji e={p.icon} /></span>
                <Zhuyin text={p.zh} zhuyin={p.zhuyin} />
                {state && <span className="play-mark" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className={'home-extra ' + (specialCount > 0 ? 'n4' : 'n3')}>
          <button className="extra-card sentence" onClick={() => onOpen({ name: 'sentenceSets' })} aria-label="句子">
            <span className="emoji"><Emoji e="💬" /></span>
            <Zhuyin text="句子" zhuyin="ㄐㄩˋ ˙ㄗ" />
          </button>
          <button className="extra-card spell" onClick={() => onOpen({ name: 'vocabSets', mode: 'spell' })} aria-label="補字母">
            <span className="emoji"><Emoji e={VOCAB_MODES.spell.icon} /></span>
            <Zhuyin text={VOCAB_MODES.spell.zh} zhuyin={VOCAB_MODES.spell.zhuyin} />
          </button>
          {specialCount > 0 && (
            <button className="extra-card special" onClick={onSpecial} aria-label={`考前練習：練習指定的 ${specialCount} 個字`}>
              <span className="emoji"><Emoji e="🌟" /></span>
              <Zhuyin text="考前練習" zhuyin="ㄎㄠˇ ㄑㄧㄢˊ ㄌㄧㄢˋ ㄒㄧˊ" />
              <span className="review-count">{specialCount}</span>
            </button>
          )}
          <button
            className={'extra-card' + (wrongCount === 0 ? ' empty' : '')}
            disabled={wrongCount === 0}
            onClick={onReview}
            aria-label={wrongCount > 0 ? `錯字本：複習錯過的字，還有 ${wrongCount} 個` : '錯字本：現在沒有錯過的字'}
          >
            <span className="emoji"><Emoji e="📕" /></span>
            <Zhuyin text="錯字本" zhuyin="ㄘㄨㄛˋ ㄗˋ ㄅㄣˇ" />
            <span className="review-count">{wrongCount > 0 ? wrongCount : '✓'}</span>
          </button>
        </div>
      </main>
      {reward && (
        <div className="sheet-backdrop" onClick={() => setReward(null)}>
          <button className="chest-reward" aria-label="收下">
            <span className="chest-open"><Emoji e="🎁" /></span>
            <span className="chest-prize">
              {'coins' in reward ? (
                <>
                  +{reward.coins} <Emoji e="🪙" />
                </>
              ) : (
                <Emoji e={shopItem(reward.item)?.emoji ?? '🎀'} />
              )}
            </span>
          </button>
        </div>
      )}
      {settings && (
        <ParentSettings
          kids={listProfiles()}
          onChange={() => {
            // 在設定裡把自己刪掉了：回選人頁
            if (!listProfiles().includes(avatar)) onSwitch();
          }}
          onClose={() => setSettings(false)}
        />
      )}
      {picking && (
        <AnimalPicker
          avatar={avatar}
          onPick={(to) => {
            if (to !== avatar) onChangeAvatar(to);
            setPicking(false);
          }}
          onSwitch={onSwitch}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/** 小朋友自己選想當哪隻動物；別人用掉的不能選。左下角可以換人。 */
function AnimalPicker({
  avatar,
  onPick,
  onSwitch,
  onClose,
}: {
  avatar: string;
  onPick: (to: string) => void;
  onSwitch: () => void;
  onClose: () => void;
}) {
  const taken = listProfiles().filter((a) => a !== avatar);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet animal-sheet" role="dialog" aria-label="選動物" onClick={(e) => e.stopPropagation()}>
        <div className="animal-grid">
          {AVATARS.filter((a) => !taken.includes(a)).map((a) => (
            <button
              key={a}
              className={'animal' + (a === avatar ? ' current' : '')}
              onClick={() => onPick(a)}
              aria-label={a === avatar ? `${a}（現在的）` : `換成 ${a}`}
            >
              {a}
            </button>
          ))}
        </div>
        <div className="animal-actions">
          <button className="round" onClick={onSwitch} aria-label="換人">
            <Emoji e="👥" />
          </button>
          <button className="round primary" onClick={onClose} aria-label="關閉">
            ✓
          </button>
        </div>
      </div>
    </div>
  );
}
