import type { Slot } from './storage';

/** 商店的東西。emoji：帽子與手上拿的；bg：背景用的 CSS class（定義在 styles.css 的 .char.bg-xxx） */
export type ShopItem = { id: string; slot: Slot; emoji: string; price: number };

export const SLOTS: { slot: Slot; icon: string; zh: string; zhuyin: string }[] = [
  { slot: 'hat', icon: '🎩', zh: '帽子', zhuyin: 'ㄇㄠˋ ˙ㄗ' },
  { slot: 'item', icon: '🎈', zh: '玩具', zhuyin: 'ㄨㄢˊ ㄐㄩˋ' },
  { slot: 'bg', icon: '🌈', zh: '背景', zhuyin: 'ㄅㄟˋ ㄐㄧㄥˇ' },
];

export const SHOP: ShopItem[] = [
  { id: 'hat-cap', slot: 'hat', emoji: '🧢', price: 20 },
  { id: 'hat-bow', slot: 'hat', emoji: '🎀', price: 20 },
  { id: 'hat-sun', slot: 'hat', emoji: '👒', price: 30 },
  { id: 'hat-top', slot: 'hat', emoji: '🎩', price: 40 },
  { id: 'hat-grad', slot: 'hat', emoji: '🎓', price: 50 },
  { id: 'hat-helmet', slot: 'hat', emoji: '⛑️', price: 50 },
  { id: 'hat-crown', slot: 'hat', emoji: '👑', price: 100 },

  { id: 'item-balloon', slot: 'item', emoji: '🎈', price: 15 },
  { id: 'item-lolly', slot: 'item', emoji: '🍭', price: 15 },
  { id: 'item-flower', slot: 'item', emoji: '🌸', price: 20 },
  { id: 'item-ball', slot: 'item', emoji: '⚽', price: 25 },
  { id: 'item-icecream', slot: 'item', emoji: '🍦', price: 25 },
  { id: 'item-gift', slot: 'item', emoji: '🎁', price: 30 },
  { id: 'item-guitar', slot: 'item', emoji: '🎸', price: 40 },
  { id: 'item-wand', slot: 'item', emoji: '🪄', price: 60 },
  { id: 'item-trophy', slot: 'item', emoji: '🏆', price: 120 },

  { id: 'bg-sun', slot: 'bg', emoji: '🌞', price: 30 },
  { id: 'bg-grass', slot: 'bg', emoji: '🌿', price: 30 },
  { id: 'bg-pink', slot: 'bg', emoji: '🌷', price: 30 },
  { id: 'bg-sea', slot: 'bg', emoji: '🌊', price: 40 },
  { id: 'bg-night', slot: 'bg', emoji: '🌙', price: 50 },
  { id: 'bg-rainbow', slot: 'bg', emoji: '🌈', price: 100 },
];

const byId = new Map(SHOP.map((i) => [i.id, i]));
export function shopItem(id: string | undefined): ShopItem | undefined {
  return id ? byId.get(id) : undefined;
}

/** 一輪練習賺多少金幣：第一次就答對 2 枚，試了幾次才對 1 枚 */
export function coinsFor(firstTry: number, total: number): number {
  return firstTry * 2 + (total - firstTry);
}
