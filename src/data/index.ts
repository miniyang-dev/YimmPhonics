import phonics from './phonics.json';
import type { Clip } from '../lib/audio';

/**
 * 一個「音」：letter 是它的代號（也是存進度用的 key），通常就是畫面上顯示的字母組合。
 * 同樣寫法但不同音的（長的 oo 和短的 oo）代號不同，用 show 指定畫面上顯示什麼。
 * 不同寫法但同一個音的（c、k、ck）共用同一個音檔。
 */
export type Letter = {
  letter: string;
  show?: string;
  ipa: string;
  audio: string;
  tts: string;
  /** 這個音本身就是一個英文字（or、air、ear）：產生暫用音檔時直接念這個字 */
  say?: string;
  unit: number;
};
export type Word = {
  word: string;
  /** 這個字有哪些音（音的代號）。通常一個音就是一塊積木。 */
  sounds: string[];
  /**
   * 積木和音對不上的字（cake 這種字尾有不發音的 e）才需要：
   * spell 是一塊一塊的積木，says 是每一塊放進去時念的音（空字串＝不出聲）。
   */
  spell?: string[];
  says?: string[];
  zh: string;
  /** 中文的注音，一個字一組、用空白隔開（聲調放最後，輕聲的 ˙ 放最前） */
  zhuyin: string;
  /** 雛形階段先放 emoji；之後換成圖檔檔名（xxx.png）即可 */
  image: string;
  unit: number;
};
export type Level = {
  id: string;
  unit: number;
  hero: string;
  /** 到這一關為止教過的音 */
  known: string[];
  bubbles: number;
  /** 積木格子要不要全部顯示提示字母 */
  hint: boolean;
};
type Prompt = { audio: string; text: string };
export type PromptKey = keyof typeof phonics.prompts;

export const letters: Letter[] = phonics.letters;
export const words: Word[] = phonics.words;
const prompts: Record<string, Prompt> = phonics.prompts;

/** 有哪些單元（1、2、3…） */
export const units: number[] = [...new Set(letters.map((l) => l.unit))].sort((a, b) => a - b);

/**
 * 關卡由音的清單產生：每個音一關，照單元與順序排。
 * 最前面兩關（s、a）泡泡少一個而且積木全部有提示，之後都是 4 個泡泡、只提示還沒教的音。
 */
export const levels: Level[] = letters.map((l, i) => {
  const n = letters.slice(0, i).filter((x) => x.unit === l.unit).length;
  const easy = i < 2;
  return {
    id: `${l.unit}-${n + 1}`,
    unit: l.unit,
    hero: l.letter,
    known: letters.slice(0, i + 1).map((x) => x.letter),
    bubbles: easy ? 3 : 4,
    hint: easy,
  };
});

const letterMap = new Map(letters.map((l) => [l.letter, l]));

/** 畫面上顯示的字母 */
export function showOf(letter: string): string {
  return letterMap.get(letter)?.show ?? letter;
}
/** 兩個代號是不是分不出來：念起來同一個音，或寫起來一樣 */
export function sameSound(a: string, b: string): boolean {
  if (a === b) return true;
  const x = letterMap.get(a);
  const y = letterMap.get(b);
  return !!x && !!y && (x.audio === y.audio || showOf(a) === showOf(b));
}

export function letterClip(letter: string): Clip {
  const l = letterMap.get(letter);
  return { file: `letters/${l?.audio ?? letter + '.wav'}`, text: l?.tts ?? letter, lang: 'en-US', rate: 0.8 };
}
export function wordClip(w: Word): Clip {
  return { file: `words/${w.word}.wav`, text: w.word, lang: 'en-US', rate: 0.8 };
}
export function promptClip(key: PromptKey): Clip {
  const p = prompts[key];
  return { file: `zh/${p.audio}`, text: p.text, lang: 'zh-TW', rate: 1 };
}

const PRAISE: PromptKey[] = ['great', 'praise1', 'praise2', 'praise3', 'praise4'];
let lastPraise = -1;
/** 答對時的鼓勵語音：隨機挑一句，不連續重複 */
export function praiseClip(): Clip {
  // 從「上一句以外」的句子裡平均挑一句，不會連續兩次一樣
  const others = PRAISE.length - (lastPraise >= 0 ? 1 : 0);
  let i = Math.floor(Math.random() * others);
  if (lastPraise >= 0 && i >= lastPraise) i++;
  lastPraise = i;
  return promptClip(PRAISE[i]);
}
