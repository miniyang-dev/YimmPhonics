import type { Slot } from './storage';

/** 商店的東西。emoji：帽子、手上拿的、旁邊的夥伴；bg：背景用的 CSS class（定義在 styles.css 的 .char.bg-xxx） */
export type ShopItem = { id: string; slot: Slot; emoji: string; price: number };

export const SLOTS: { slot: Slot; icon: string; zh: string; zhuyin: string }[] = [
  { slot: 'hat', icon: '🎩', zh: '帽子', zhuyin: 'ㄇㄠˋ ˙ㄗ' },
  { slot: 'item', icon: '🎈', zh: '玩具', zhuyin: 'ㄨㄢˊ ㄐㄩˋ' },
  { slot: 'pal', icon: '🐥', zh: '夥伴', zhuyin: 'ㄏㄨㄛˇ ㄅㄢˋ' },
  { slot: 'bg', icon: '🌈', zh: '背景', zhuyin: 'ㄅㄟˋ ㄐㄧㄥˇ' },
];

export const SHOP: ShopItem[] = [
  { id: 'hat-cap', slot: 'hat', emoji: '🧢', price: 20 },
  { id: 'hat-bow', slot: 'hat', emoji: '🎀', price: 20 },
  { id: 'hat-sun', slot: 'hat', emoji: '👒', price: 30 },
  { id: 'hat-top', slot: 'hat', emoji: '🎩', price: 40 },
  { id: 'hat-grad', slot: 'hat', emoji: '🎓', price: 50 },
  { id: 'hat-helmet', slot: 'hat', emoji: '⛑️', price: 50 },
  { id: 'hat-feather', slot: 'hat', emoji: '🪶', price: 25 },
  { id: 'hat-daisy', slot: 'hat', emoji: '🌼', price: 30 },
  { id: 'hat-cherry', slot: 'hat', emoji: '🍒', price: 30 },
  { id: 'hat-phones', slot: 'hat', emoji: '🎧', price: 35 },
  { id: 'hat-butterfly', slot: 'hat', emoji: '🦋', price: 35 },
  { id: 'hat-pumpkin', slot: 'hat', emoji: '🎃', price: 60 },
  { id: 'hat-star', slot: 'hat', emoji: '🌟', price: 70 },
  { id: 'hat-crown', slot: 'hat', emoji: '👑', price: 100 },
  { id: 'hat-gem', slot: 'hat', emoji: '💎', price: 150 },

  { id: 'item-balloon', slot: 'item', emoji: '🎈', price: 15 },
  { id: 'item-lolly', slot: 'item', emoji: '🍭', price: 15 },
  { id: 'item-flower', slot: 'item', emoji: '🌸', price: 20 },
  { id: 'item-ball', slot: 'item', emoji: '⚽', price: 25 },
  { id: 'item-icecream', slot: 'item', emoji: '🍦', price: 25 },
  { id: 'item-gift', slot: 'item', emoji: '🎁', price: 30 },
  { id: 'item-guitar', slot: 'item', emoji: '🎸', price: 40 },
  { id: 'item-wand', slot: 'item', emoji: '🪄', price: 60 },
  { id: 'item-donut', slot: 'item', emoji: '🍩', price: 20 },
  { id: 'item-melon', slot: 'item', emoji: '🍉', price: 20 },
  { id: 'item-kite', slot: 'item', emoji: '🪁', price: 20 },
  { id: 'item-cupcake', slot: 'item', emoji: '🧁', price: 25 },
  { id: 'item-basketball', slot: 'item', emoji: '🏀', price: 25 },
  { id: 'item-books', slot: 'item', emoji: '📚', price: 25 },
  { id: 'item-teddy', slot: 'item', emoji: '🧸', price: 30 },
  { id: 'item-umbrella', slot: 'item', emoji: '☂️', price: 30 },
  { id: 'item-paint', slot: 'item', emoji: '🎨', price: 35 },
  { id: 'item-mic', slot: 'item', emoji: '🎤', price: 40 },
  { id: 'item-trumpet', slot: 'item', emoji: '🎺', price: 40 },
  { id: 'item-drum', slot: 'item', emoji: '🥁', price: 45 },
  { id: 'item-skate', slot: 'item', emoji: '🛹', price: 45 },
  { id: 'item-bike', slot: 'item', emoji: '🚲', price: 50 },
  { id: 'item-game', slot: 'item', emoji: '🎮', price: 55 },
  { id: 'item-scope', slot: 'item', emoji: '🔭', price: 60 },
  { id: 'item-rocket', slot: 'item', emoji: '🚀', price: 80 },
  { id: 'item-trophy', slot: 'item', emoji: '🏆', price: 120 },

  { id: 'pal-chick', slot: 'pal', emoji: '🐥', price: 30 },
  { id: 'pal-ladybug', slot: 'pal', emoji: '🐞', price: 30 },
  { id: 'pal-snail', slot: 'pal', emoji: '🐌', price: 30 },
  { id: 'pal-butterfly', slot: 'pal', emoji: '🦋', price: 35 },
  { id: 'pal-turtle', slot: 'pal', emoji: '🐢', price: 40 },
  { id: 'pal-fish', slot: 'pal', emoji: '🐠', price: 40 },
  { id: 'pal-kitten', slot: 'pal', emoji: '🐱', price: 50 },
  { id: 'pal-puppy', slot: 'pal', emoji: '🐶', price: 50 },
  { id: 'pal-penguin', slot: 'pal', emoji: '🐧', price: 60 },
  { id: 'pal-hedgehog', slot: 'pal', emoji: '🦔', price: 60 },
  { id: 'pal-robot', slot: 'pal', emoji: '🤖', price: 80 },
  { id: 'pal-dino', slot: 'pal', emoji: '🦕', price: 100 },
  { id: 'pal-unicorn', slot: 'pal', emoji: '🦄', price: 120 },
  { id: 'pal-dragon', slot: 'pal', emoji: '🐉', price: 150 },

  { id: 'bg-sun', slot: 'bg', emoji: '🌞', price: 30 },
  { id: 'bg-grass', slot: 'bg', emoji: '🌿', price: 30 },
  { id: 'bg-pink', slot: 'bg', emoji: '🌷', price: 30 },
  { id: 'bg-sea', slot: 'bg', emoji: '🌊', price: 40 },
  { id: 'bg-night', slot: 'bg', emoji: '🌙', price: 50 },
  { id: 'bg-forest', slot: 'bg', emoji: '🌲', price: 40 },
  { id: 'bg-snow', slot: 'bg', emoji: '❄️', price: 40 },
  { id: 'bg-desert', slot: 'bg', emoji: '🌵', price: 40 },
  { id: 'bg-sunset', slot: 'bg', emoji: '🌇', price: 50 },
  { id: 'bg-candy', slot: 'bg', emoji: '🍬', price: 60 },
  { id: 'bg-lava', slot: 'bg', emoji: '🌋', price: 60 },
  { id: 'bg-space', slot: 'bg', emoji: '🪐', price: 80 },
  { id: 'bg-rainbow', slot: 'bg', emoji: '🌈', price: 100 },
  { id: 'bg-gold', slot: 'bg', emoji: '✨', price: 150 },
];

const byId = new Map(SHOP.map((i) => [i.id, i]));
export function shopItem(id: string | undefined): ShopItem | undefined {
  return id ? byId.get(id) : undefined;
}

/**
 * 一輪練習賺多少金幣：第一次就答對的題數每 2 題 1 枚（無條件進位），全對再加 1 枚。
 * 8 題全對 5 枚、錯一半 2 枚；最便宜的東西要玩 3 輪，皇冠大約 20 輪。
 */
export function coinsFor(firstTry: number, total: number): number {
  return Math.ceil(firstTry / 2) + (total > 0 && firstTry === total ? 1 : 0);
}
