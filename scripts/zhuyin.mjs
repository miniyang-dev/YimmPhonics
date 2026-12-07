// 中文 → 注音（build-vocab 與 build-sentences 共用）。
// 用 pinyin-pro 取讀音再轉成注音；大陸與台灣讀音不同的常見字用 TW_READING 修正。
import * as OpenCC from 'opencc-js';
import { pinyin } from 'pinyin-pro';

// 大陸讀音與台灣（教育部國語辭典）讀音不同的常見字：一律用台灣讀音
export const TW_READING = {
  麼: '˙ㄇㄜ', 姊: 'ㄐㄧㄝˇ', 嗨: 'ㄏㄞ', 期: 'ㄑㄧˊ', 企: 'ㄑㄧˋ', 微: 'ㄨㄟˊ', 危: 'ㄨㄟˊ', 究: 'ㄐㄧㄡˋ', 攜: 'ㄒㄧ', 突: 'ㄊㄨˊ',
  夕: 'ㄒㄧˋ', 惜: 'ㄒㄧˊ', 擁: 'ㄩㄥˇ', 蝸: 'ㄍㄨㄚ', 液: 'ㄧˋ', 俄: 'ㄜˋ', 髮: 'ㄈㄚˇ',
  質: 'ㄓˊ', 寂: 'ㄐㄧˊ', 淑: 'ㄕㄨˊ', 叔: 'ㄕㄨˊ', 菌: 'ㄐㄩㄣˋ', 績: 'ㄐㄧ', 跡: 'ㄐㄧ',
  蹟: 'ㄐㄧ', 帆: 'ㄈㄢˊ', 暫: 'ㄓㄢˋ', 偽: 'ㄨㄟˋ', 諷: 'ㄈㄥˋ', 綜: 'ㄗㄥˋ', 酵: 'ㄒㄧㄠˋ',
  堤: 'ㄊㄧˊ', 擊: 'ㄐㄧˊ', 潛: 'ㄑㄧㄢˊ', 亞: 'ㄧㄚˋ', 崖: 'ㄧㄞˊ', 癌: 'ㄞˊ', 識: 'ㄕˋ',
  息: 'ㄒㄧˊ', 垃: 'ㄌㄜˋ', 圾: 'ㄙㄜˋ', 熟: 'ㄕㄡˊ', 誰: 'ㄕㄟˊ', 血: 'ㄒㄧㄝˇ', 播: 'ㄅㄛˋ',
  蹈: 'ㄉㄠˋ', 穴: 'ㄒㄩㄝˋ', 昔: 'ㄒㄧˊ', 錫: 'ㄒㄧˊ', 儲: 'ㄔㄨˊ', 剖: 'ㄆㄡˇ', 檔: 'ㄉㄤˇ',
  築: 'ㄓㄨˊ', 涯: 'ㄧㄚˊ', 屑: 'ㄒㄧㄝˋ', 壁: 'ㄅㄧˋ', 傍: 'ㄅㄤˋ', 椰: 'ㄧㄝˊ', 頸: 'ㄐㄧㄥˇ',
  鮮: 'ㄒㄧㄢ', 閩: 'ㄇㄧㄣˇ', 繽: 'ㄅㄧㄣ', 嘲: 'ㄔㄠˊ', 懲: 'ㄔㄥˊ', 謂: 'ㄨㄟˋ', 逕: 'ㄐㄧㄥˋ',
};

const INITIALS = {
  zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ',
  l: 'ㄌ', g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
};
const FINALS = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ê: 'ㄝ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ', an: 'ㄢ', en: 'ㄣ',
  ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ', ong: 'ㄨㄥ', i: 'ㄧ', ia: 'ㄧㄚ', ie: 'ㄧㄝ', iao: 'ㄧㄠ',
  iu: 'ㄧㄡ', ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ', iong: 'ㄩㄥ', u: 'ㄨ', ua: 'ㄨㄚ',
  uo: 'ㄨㄛ', uai: 'ㄨㄞ', ui: 'ㄨㄟ', uan: 'ㄨㄢ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ueng: 'ㄨㄥ',
  ü: 'ㄩ', üe: 'ㄩㄝ', üan: 'ㄩㄢ', ün: 'ㄩㄣ', io: 'ㄧㄛ',
};
const WHOLE = {
  zhi: 'ㄓ', chi: 'ㄔ', shi: 'ㄕ', ri: 'ㄖ', zi: 'ㄗ', ci: 'ㄘ', si: 'ㄙ',
  yi: 'ㄧ', ya: 'ㄧㄚ', ye: 'ㄧㄝ', yao: 'ㄧㄠ', you: 'ㄧㄡ', yan: 'ㄧㄢ', yin: 'ㄧㄣ', yang: 'ㄧㄤ',
  ying: 'ㄧㄥ', yong: 'ㄩㄥ', yo: 'ㄧㄛ', yu: 'ㄩ', yue: 'ㄩㄝ', yuan: 'ㄩㄢ', yun: 'ㄩㄣ',
  wu: 'ㄨ', wa: 'ㄨㄚ', wo: 'ㄨㄛ', wai: 'ㄨㄞ', wei: 'ㄨㄟ', wan: 'ㄨㄢ', wen: 'ㄨㄣ', wang: 'ㄨㄤ',
  weng: 'ㄨㄥ', er: 'ㄦ', a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', m: 'ㄇ', n: 'ㄋ', ng: 'ㄫ',
};
const TONE = { 1: '', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' };

/** "mao1" → "ㄇㄠ"；轉不出來回傳 null */
function toZhuyin(py) {
  const m = /^([a-zêüv]+)([0-5])?$/.exec(py.toLowerCase());
  if (!m) return null;
  let syl = m[1].replace(/v/g, 'ü');
  const tone = m[2] ?? '0';
  let body = WHOLE[syl];
  if (!body) {
    const ini = ['zh', 'ch', 'sh'].find((i) => syl.startsWith(i)) ?? syl[0];
    let fin = syl.slice(ini.length);
    if ('jqx'.includes(ini) && fin.startsWith('u')) fin = 'ü' + fin.slice(1); // ju = ㄐㄩ
    if (!INITIALS[ini] || !FINALS[fin]) return null;
    body = INITIALS[ini] + FINALS[fin];
  }
  return tone === '0' || tone === '5' ? '˙' + body : body + TONE[tone];
}
const ZI_FULL = new Set(
  '電子 原子 分子 粒子 因子 男子 女子 王子 弟子 種子 棋子 親子 質子 中子 離子 才子 君子 孔子 太子 公子 天子 父子 母子 妻子 瓜子 松子 核子 光子 量子 赤子 遊子 魚子 孢子 精子 卵子 長子 次子 獨子 養子 浪子 莊子 老子 孟子'.split(' '),
);
export const toTw = OpenCC.Converter({ from: 'cn', to: 'twp' });
const toCn = OpenCC.Converter({ from: 'tw', to: 'cn' });
export function zhuyinOf(text) {
  const chars = [...text];
  // pinyin-pro 對簡體的多音字判斷比較準（繁體的「汽車」會被念成ㄐㄩ），所以先轉回簡體取讀音
  const simp = toCn(text);
  const basis = [...simp].length === chars.length ? simp : text;
  const py = pinyin(basis, { type: 'array', toneType: 'num', toneSandhi: false, v: true });
  if (py.length !== chars.length) return null;
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    // 副詞詞尾的「地」念輕聲ㄉㄜ（例如「慢慢地」）
    const last = i === chars.length - 1;
    const adverb = chars[i] === '地' && last && chars.length >= 3;
    // 名詞詞尾的「子」念輕聲（桌子、鞋子）；「電子、王子」這類例外維持三聲
    const suffixZi = chars[i] === '子' && last && chars.length >= 2 && chars.length <= 3 && !ZI_FULL.has(text);
    // 疊字稱謂的第二個字念輕聲（叔叔）
    const repeat = i > 0 && chars[i] === chars[i - 1] && TW_READING[chars[i]];
    let z = adverb ? '˙ㄉㄜ' : suffixZi ? '˙ㄗ' : (TW_READING[chars[i]] ?? toZhuyin(py[i]));
    if (repeat && z) z = '˙' + z.replace(/[ˊˇˋ˙]/g, '');
    if (!z) return null;
    out.push(z);
  }
  return out.join(' ');
}
