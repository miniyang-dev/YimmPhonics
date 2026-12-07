import { useEffect, useState } from 'react';
import Emoji from '../Emoji';
import Character from '../Character';
import Zhuyin from '../Zhuyin';
import { chime } from '../lib/audio';
import { SHOP, SLOTS, type ShopItem } from '../lib/shop';
import { buyItem, getProfile, wearItem, type Slot } from '../lib/storage';

/** 商店：用練習賺的金幣買裝飾。買過的點一下穿上，再點一下脫掉。 */
export default function Shop({ avatar, onBack }: { avatar: string; onBack: () => void }) {
  const [slot, setSlot] = useState<Slot>('hat');
  const [, setTick] = useState(0);
  const [shaking, setShaking] = useState<string | null>(null);
  const profile = getProfile(avatar);
  const coins = profile.coins ?? 0;
  const owned = profile.owned ?? [];
  const wearing = profile.wearing ?? {};
  const refresh = () => setTick((t) => t + 1);
  // 晃半秒就停；換點別的東西就從頭晃，離開畫面時清掉計時器
  useEffect(() => {
    if (!shaking) return;
    const t = window.setTimeout(() => setShaking(null), 500);
    return () => window.clearTimeout(t);
  }, [shaking]);

  const tap = (item: ShopItem) => {
    if (owned.includes(item.id)) {
      wearItem(avatar, item.slot, wearing[item.slot] === item.id ? undefined : item.id);
    } else if (buyItem(avatar, item.id, item.price)) {
      wearItem(avatar, item.slot, item.id);
      chime();
    } else {
      // 金幣不夠：晃一下
      setShaking(item.id);
    }
    refresh();
  };

  return (
    <div className="screen menu shop">
      <header className="topbar">
        <button className="round" onClick={onBack} aria-label="回首頁">
          <Emoji e="🏠" />
        </button>
        <div className="page-title">
          <span className="emoji"><Emoji e="🛍️" /></span>
          <Zhuyin text="商店" zhuyin="ㄕㄤ ㄉㄧㄢˋ" />
        </div>
      </header>

      <div className="shop-body">
        <aside className="shop-me">
          <Character avatar={avatar} size="var(--shop-char)" />
          <div className="coins" aria-label={`金幣 ${coins}`}>
            <Emoji e="🪙" /> {coins}
          </div>
        </aside>

        <div className="shop-main">
          <div className="shop-tabs" role="tablist">
            {SLOTS.map((s) => (
              <button
                key={s.slot}
                role="tab"
                aria-selected={slot === s.slot}
                className={'shop-tab' + (slot === s.slot ? ' on' : '')}
                onClick={() => setSlot(s.slot)}
              >
                <span className="emoji"><Emoji e={s.icon} /></span>
                <Zhuyin text={s.zh} zhuyin={s.zhuyin} />
              </button>
            ))}
          </div>

          <div className="shop-grid">
            {SHOP.filter((i) => i.slot === slot).map((item) => {
              const has = owned.includes(item.id);
              const on = wearing[item.slot] === item.id;
              return (
                <button
                  key={item.id}
                  className={'shop-item' + (on ? ' on' : '') + (shaking === item.id ? ' shake' : '')}
                  onClick={() => tap(item)}
                  aria-label={`${item.emoji} ${has ? (on ? '穿著，點一下脫掉' : '已經有了，點一下穿上') : `${item.price} 金幣`}`}
                >
                  <span className={'shop-emoji' + (item.slot === 'bg' ? ' char ' + item.id : '')}>
                    <Emoji e={item.emoji} />
                  </span>
                  <span className={'shop-price' + (!has && coins < item.price ? ' poor' : '')}>
                    {has ? (
                      on ? (
                        '✓'
                      ) : (
                        <Emoji e="👕" />
                      )
                    ) : (
                      <>
                        <Emoji e="🪙" /> {item.price}
                      </>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
