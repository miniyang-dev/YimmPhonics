import { shopItem } from './lib/shop';
import { getProfile } from './lib/storage';

/** 小朋友的角色：動物頭像＋商店買的帽子、手上拿的東西、旁邊的夥伴、背景 */
export default function Character({ avatar, size }: { avatar: string; size: number | string }) {
  const wearing = getProfile(avatar).wearing ?? {};
  const hat = shopItem(wearing.hat);
  const item = shopItem(wearing.item);
  const pal = shopItem(wearing.pal);
  return (
    <span className={'char' + (wearing.bg ? ' ' + wearing.bg : '')} style={{ fontSize: size }}>
      <span className="char-body">{avatar}</span>
      {hat && <span className="char-hat">{hat.emoji}</span>}
      {item && <span className="char-item">{item.emoji}</span>}
      {pal && <span className="char-pal">{pal.emoji}</span>}
    </span>
  );
}
