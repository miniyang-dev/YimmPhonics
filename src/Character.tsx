import type { CSSProperties } from 'react';
import Emoji from './Emoji';
import { shopItem } from './lib/shop';
import { getProfile } from './lib/storage';

/**
 * 每種動物「頭頂」在哪裡：帽子的底要貼在這個點上。
 * x、y 是在身體那一格裡的比例（左上角 0,0、右下角 1,1），w 是頭有多寬（1 = 跟一般的臉一樣寬）。
 * 沒列的就是一般正面的臉。
 */
const HEAD: Record<string, { x: number; y: number; w: number }> = {
  '🐰': { x: 0.61, y: 0.34, w: 0.6 }, // 耳朵很長：帽子小一點掛在一邊耳朵上，另一隻耳朵露出來
  '🐱': { x: 0.5, y: 0.25, w: 1 },
  '🦊': { x: 0.5, y: 0.27, w: 1 },
  '🐶': { x: 0.5, y: 0.17, w: 0.9 },
  '🐸': { x: 0.5, y: 0.23, w: 1 },
  '🐵': { x: 0.5, y: 0.15, w: 0.85 },
  '🐧': { x: 0.5, y: 0.16, w: 0.62 },
  '🦁': { x: 0.5, y: 0.13, w: 1 },
  '🐨': { x: 0.5, y: 0.2, w: 0.9 },
  '🐷': { x: 0.5, y: 0.2, w: 1 },
  '🐮': { x: 0.5, y: 0.2, w: 0.8 },
  '🐹': { x: 0.5, y: 0.22, w: 0.9 },
  '🦄': { x: 0.4, y: 0.2, w: 0.62 },
  '🐙': { x: 0.5, y: 0.15, w: 0.8 },
  '🐢': { x: 0.84, y: 0.46, w: 0.5 },
  '🦖': { x: 0.3, y: 0.17, w: 0.5 },
  '🐳': { x: 0.36, y: 0.33, w: 0.8 },
};
const FACE = { x: 0.5, y: 0.17, w: 1 };

/**
 * 每樣頭飾怎麼戴：
 * size 多大（跟頭一樣寬 = 1）、sink 往頭裡壓多深、dx 往旁邊偏多少（都以頭寬為單位）、rot 歪幾度。
 * 帽子壓在頭頂正中；髮飾小小一個別在右上；耳機整個罩住頭。
 */
const FIT: Record<string, { size: number; sink: number; dx?: number; rot?: number }> = {
  'hat-cap': { size: 0.68, sink: 0.2, dx: 0.04, rot: -8 },
  'hat-sun': { size: 0.76, sink: 0.24, rot: -4 },
  'hat-top': { size: 0.64, sink: 0.17, rot: -7 },
  'hat-grad': { size: 0.74, sink: 0.24, rot: -4 },
  'hat-helmet': { size: 0.74, sink: 0.33 },
  'hat-pumpkin': { size: 0.56, sink: 0.14, rot: -6 },
  'hat-crown': { size: 0.56, sink: 0.14, rot: -5 },
  'hat-phones': { size: 0.92, sink: 0.27 },
  'hat-bow': { size: 0.46, sink: 0.2, dx: 0.24, rot: 14 },
  'hat-daisy': { size: 0.38, sink: 0.2, dx: 0.28, rot: 10 },
  'hat-cherry': { size: 0.4, sink: 0.18, dx: 0.27, rot: 12 },
  'hat-butterfly': { size: 0.42, sink: 0.18, dx: 0.27, rot: 14 },
  'hat-feather': { size: 0.5, sink: 0.14, dx: 0.22, rot: 24 },
  'hat-star': { size: 0.4, sink: 0.16, dx: 0.27, rot: 10 },
  'hat-gem': { size: 0.36, sink: 0.2, rot: 0 },
};
const PLAIN = { size: 0.62, sink: 0.18, dx: 0, rot: -6 };

/** 小朋友的角色：動物＋商店買的頭飾、手上拿的東西、旁邊的夥伴、背景 */
export default function Character({ avatar, size }: { avatar: string; size: number | string }) {
  const wearing = getProfile(avatar).wearing ?? {};
  const hat = shopItem(wearing.hat);
  const item = shopItem(wearing.item);
  const pal = shopItem(wearing.pal);
  const head = HEAD[avatar] ?? FACE;
  const fit = (hat && FIT[hat.id]) || PLAIN;
  // 身體那一格是 1.2em 見方；頭飾的大小和位置都跟著這隻動物的頭走
  const hatStyle = hat
    ? ({
        '--hat-size': `${(fit.size * head.w).toFixed(3)}em`,
        '--hat-x': `${((head.x + (fit.dx ?? 0) * head.w * 0.8) * 100).toFixed(1)}%`,
        '--hat-y': `${(head.y * 100).toFixed(1)}%`,
        '--hat-sink': `${(fit.sink * 100).toFixed(0)}%`,
        '--hat-rot': `${fit.rot ?? 0}deg`,
      } as CSSProperties)
    : undefined;
  return (
    <span className={'char' + (wearing.bg ? ' ' + wearing.bg : '')} style={{ fontSize: size }}>
      <span className="char-ground" />
      {pal && <Emoji className="char-pal" e={pal.emoji} />}
      <span className="char-figure">
        <Emoji className="char-body" e={avatar} />
        {hat && (
          <span className="char-hat" style={hatStyle}>
            <Emoji e={hat.emoji} />
          </span>
        )}
      </span>
      {item && <Emoji className="char-item" e={item.emoji} />}
    </span>
  );
}
