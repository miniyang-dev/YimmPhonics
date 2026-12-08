// 中文 → 注音（build-vocab 與 build-sentences 共用）。
// 用 pinyin-pro 取讀音再轉成注音；大陸與台灣讀音不同的常見字用 TW_READING 修正。
import * as OpenCC from 'opencc-js';
import { pinyin } from 'pinyin-pro';

// 大陸讀音與台灣（教育部國語辭典）讀音不同的常見字：一律用台灣讀音
export const TW_READING = {
  麼: '˙ㄇㄜ', 姊: 'ㄐㄧㄝˇ', 嗨: 'ㄏㄞ', 期: 'ㄑㄧˊ', 企: 'ㄑㄧˋ', 微: 'ㄨㄟˊ', 危: 'ㄨㄟˊ', 究: 'ㄐㄧㄡˋ', 攜: 'ㄒㄧ', 突: 'ㄊㄨˊ',
  夕: 'ㄒㄧˋ', 惜: 'ㄒㄧˊ', 擁: 'ㄩㄥˇ', 蝸: 'ㄍㄨㄚ', 液: 'ㄧㄝˋ', 俄: 'ㄜˊ', 髮: 'ㄈㄚˇ',
  質: 'ㄓˊ', 寂: 'ㄐㄧˊ', 淑: 'ㄕㄨˊ', 叔: 'ㄕㄨˊ', 菌: 'ㄐㄩㄣˋ', 績: 'ㄐㄧ', 跡: 'ㄐㄧ',
  蹟: 'ㄐㄧ', 帆: 'ㄈㄢˊ', 暫: 'ㄓㄢˋ', 偽: 'ㄨㄟˋ', 諷: 'ㄈㄥˋ', 綜: 'ㄗㄥˋ', 酵: 'ㄒㄧㄠˋ',
  堤: 'ㄊㄧˊ', 擊: 'ㄐㄧˊ', 潛: 'ㄑㄧㄢˊ', 亞: 'ㄧㄚˋ', 崖: 'ㄧㄞˊ', 癌: 'ㄞˊ', 識: 'ㄕˋ',
  息: 'ㄒㄧˊ', 垃: 'ㄌㄜˋ', 圾: 'ㄙㄜˋ', 熟: 'ㄕㄡˊ', 誰: 'ㄕㄟˊ', 血: 'ㄒㄧㄝˇ', 播: 'ㄅㄛˋ',
  蹈: 'ㄉㄠˋ', 穴: 'ㄒㄩㄝˋ', 昔: 'ㄒㄧˊ', 錫: 'ㄒㄧˊ', 儲: 'ㄔㄨˊ', 剖: 'ㄆㄡˇ', 檔: 'ㄉㄤˇ',
  築: 'ㄓㄨˊ', 涯: 'ㄧㄚˊ', 屑: 'ㄒㄧㄝˋ', 壁: 'ㄅㄧˋ', 傍: 'ㄅㄤˋ', 椰: 'ㄧㄝˊ', 頸: 'ㄐㄧㄥˇ',
  鮮: 'ㄒㄧㄢ', 閩: 'ㄇㄧㄣˇ', 繽: 'ㄅㄧㄣ', 嘲: 'ㄔㄠˊ', 懲: 'ㄔㄥˊ', 謂: 'ㄨㄟˋ', 逕: 'ㄐㄧㄥˋ',
};

// 多音字、輕聲：整個詞的讀音以教育部《國語辭典簡編本》為準（簡編本沒收的詞才查《重編國語辭典修訂本》）。
// 2012 年《國語一字多音審訂表》改過的字（場 ㄔㄤˇ、姊 ㄐㄧㄝˇ…）照審訂表，簡編本也是這樣標。
// 詞出現在較長的字串裡也會套用（最長的詞優先）。
export const PHRASE_READING = Object.fromEntries(`
謝謝 ㄒㄧㄝˋ ˙ㄒㄧㄝ|喜歡 ㄒㄧˇ ㄏㄨㄢ|聰明 ㄘㄨㄥ ㄇㄧㄥˊ|種子 ㄓㄨㄥˇ ㄗˇ|丈夫 ㄓㄤˋ ㄈㄨ|風箏 ㄈㄥ ㄓㄥ
寶寶 ㄅㄠˇ ㄅㄠˇ|親戚 ㄑㄧㄣ ㄑㄧ|戒指 ㄐㄧㄝˋ ㄓˇ|骨頭 ㄍㄨˊ ˙ㄊㄡ|行李 ㄒㄧㄥˊ ㄌㄧˇ|含糊 ㄏㄢˊ ㄏㄨˊ|咳嗽 ㄎㄜˊ ㄙㄡˋ
答應 ㄉㄚ ㄧㄥˋ|值得 ㄓˊ ˙ㄉㄜ|一個 ㄧ ˙ㄍㄜ|幾個 ㄐㄧˇ ˙ㄍㄜ|整個 ㄓㄥˇ ˙ㄍㄜ|家裡 ㄐㄧㄚ ˙ㄌㄧ|看見 ㄎㄢˋ ˙ㄐㄧㄢ
麻煩 ㄇㄚˊ ˙ㄈㄢ|試試看 ㄕˋ ˙ㄕ ㄎㄢˋ|留下 ㄌㄧㄡˊ ˙ㄒㄧㄚ|有時候 ㄧㄡˇ ㄕˊ ˙ㄏㄡ|碼頭 ㄇㄚˇ ˙ㄊㄡ|額頭 ㄜˊ ˙ㄊㄡ
東西 ㄉㄨㄥ ˙ㄒㄧ|東西南北 ㄉㄨㄥ ㄒㄧ ㄋㄢˊ ㄅㄟˇ|便宜 ㄆㄧㄢˊ ㄧˊ|哈囉 ㄏㄚ ㄌㄨㄛˊ|傍晚 ㄅㄤ ㄨㄢˇ|一會兒 ㄧ ㄏㄨㄟˇ ㄦ|一會 ㄧ ㄏㄨㄟˇ
假日 ㄐㄧㄚˋ ㄖˋ|夾克 ㄐㄧㄚˊ ㄎㄜˋ|皮夾 ㄆㄧˊ ㄐㄧㄚˊ|相片 ㄒㄧㄤˋ ㄆㄧㄢˋ|相簿 ㄒㄧㄤˋ ㄅㄨˋ|相似 ㄒㄧㄤ ㄙˋ|油炸 ㄧㄡˊ ㄓㄚˊ
隊伍 ㄉㄨㄟˋ ㄨˇ|任務 ㄖㄣˋ ㄨˋ|部分 ㄅㄨˋ ㄈㄣˋ|一模一樣 ㄧ ㄇㄛˊ ㄧ ㄧㄤˋ|了不起 ㄌㄧㄠˇ ㄅㄨˋ ㄑㄧˇ|削弱 ㄒㄩㄝˋ ㄖㄨㄛˋ
剝皮 ㄅㄛ ㄆㄧˊ|剝奪 ㄅㄛ ㄉㄨㄛˊ|寧可 ㄋㄧㄥˊ ㄎㄜˇ|工作坊 ㄍㄨㄥ ㄗㄨㄛˋ ㄈㄤ|磨坊 ㄇㄛˋ ㄈㄤ|強制 ㄑㄧㄤˇ ㄓˋ|強加 ㄑㄧㄤˇ ㄐㄧㄚ
忠告 ㄓㄨㄥ ㄍㄠˋ|投擲 ㄊㄡˊ ㄓˊ|暴露 ㄆㄨˋ ㄌㄨˋ|露出 ㄌㄡˋ ㄔㄨ|說服 ㄕㄨㄟˋ ㄈㄨˊ|逮捕 ㄉㄞˇ ㄅㄨˇ|框架 ㄎㄨㄤ ㄐㄧㄚˋ
棲息地 ㄑㄧ ㄒㄧˊ ㄉㄧˋ|殖民地 ㄓˊ ㄇㄧㄣˊ ㄉㄧˋ|目的地 ㄇㄨˋ ㄉㄧˋ ㄉㄧˋ|當地 ㄉㄤ ㄉㄧˋ|勝地 ㄕㄥˋ ㄉㄧˋ|液體 ㄧㄝˋ ㄊㄧˇ
滴答 ㄉㄧ ㄉㄚ|潮汐 ㄔㄠˊ ㄒㄧˋ|帆布 ㄈㄢˊ ㄅㄨˋ|知識分子 ㄓ ㄕˋ ㄈㄣˋ ㄗˇ|明瞭 ㄇㄧㄥˊ ㄌㄧㄠˇ|肋骨 ㄌㄜˋ ㄍㄨˇ|肝臟 ㄍㄢ ㄗㄤˋ
船長 ㄔㄨㄢˊ ㄓㄤˇ|警長 ㄐㄧㄥˇ ㄓㄤˇ|薄片 ㄅㄛˊ ㄆㄧㄢˋ|褪色 ㄊㄨㄣˋ ㄙㄜˋ|笨拙 ㄅㄣˋ ㄓㄨㄛˊ|銀行家 ㄧㄣˊ ㄏㄤˊ ㄐㄧㄚ|攝取量 ㄕㄜˋ ㄑㄩˇ ㄌㄧㄤˋ
姊姊 ㄐㄧㄝˇ ˙ㄐㄧㄝ|兒子 ㄦˊ ˙ㄗ|名字 ㄇㄧㄥˊ ˙ㄗ|成熟 ㄔㄥˊ ㄕㄡˊ|熟悉 ㄕㄡˊ ㄒㄧ|熟練 ㄕㄡˊ ㄌㄧㄢˋ|牛仔褲 ㄋㄧㄡˊ ㄗㄞˇ ㄎㄨˋ
嘴巴 ㄗㄨㄟˇ ㄅㄚ|傢伙 ㄐㄧㄚ ㄏㄨㄛˇ|喇叭 ㄌㄚˇ ㄅㄚ|罐頭 ㄍㄨㄢˋ ˙ㄊㄡ|蘿蔔 ㄌㄨㄛˊ ㄅㄛˊ|紅蘿蔔 ㄏㄨㄥˊ ㄌㄨㄛˊ ㄅㄛˊ|豆腐 ㄉㄡˋ ㄈㄨˇ|胳臂 ㄍㄜ ㄅㄧˋ|狐狸 ㄏㄨˊ ㄌㄧˊ|鈴鐺 ㄌㄧㄥˊ ㄉㄤ|衣服 ㄧ ㄈㄨˊ|漂亮 ㄆㄧㄠˋ ㄌㄧㄤˋ|耳朵 ㄦˇ ㄉㄨㄛˇ|尾巴 ㄨㄟˇ ㄅㄚ|胡蘿蔔 ㄏㄨˊ ㄌㄨㄛˊ ㄅㄛˊ|星星 ㄒㄧㄥ ˙ㄒㄧㄥ|鞠躬 ㄐㄩˊ ㄍㄨㄥ|適當 ㄕˋ ㄉㄤˋ|悄悄 ㄑㄧㄠˇ ㄑㄧㄠˇ|曳引機 ㄧˋ ㄧㄣˇ ㄐㄧ
`.trim().split(/[|\n]/).map((e) => { const [w, ...z] = e.trim().split(' '); return [w, z.join(' ')]; }));
// 整個字串就是這個字時才用（單獨出現的動詞讀音；放在詞裡不一定這樣念）
export const WHOLE_READING = { 切: 'ㄑㄧㄝ', 教: 'ㄐㄧㄠ', 數: 'ㄕㄨˇ', 倒: 'ㄉㄠˋ', 喔: 'ㄛ', 啊: 'ㄚ', 噸: 'ㄉㄨㄣˋ', 框: 'ㄎㄨㄤ', 剝: 'ㄅㄛ' };
// 「X地」是名詞（土地、草地），不是副詞的「地」
const NOUN_DI = new Set('民地 息地 的地 勝地 當地 基地 產地 本地 外地 土地 草地 工地 營地 墓地 場地 質地 陸地 天地 田地 空地 盆地 高地 低地 內地 各地 聖地 腹地 境地 園地 林地 濕地 荒地 山地 平地 耕地 領地 屬地 原地 實地 掃地 落地 遍地 就地 在地 餘地'.split(' '));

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
  if (WHOLE_READING[text]) return WHOLE_READING[text];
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
    const adverb = chars[i] === '地' && last && chars.length >= 3 && !NOUN_DI.has(chars[i - 1] + '地');
    // 詞尾的「的」念輕聲（醒目的）；「目的」本身是名詞
    const de = chars[i] === '的' && last && chars.length >= 2 && text !== '目的';
    // 名詞詞尾的「子」念輕聲（桌子、鞋子）；「電子、王子」這類例外維持三聲
    const suffixZi = chars[i] === '子' && last && chars.length >= 2 && chars.length <= 3 && !ZI_FULL.has(text);
    // 疊字稱謂的第二個字念輕聲（叔叔）
    const repeat = i > 0 && chars[i] === chars[i - 1] && TW_READING[chars[i]];
    let z = adverb || de ? '˙ㄉㄜ' : suffixZi ? '˙ㄗ' : (TW_READING[chars[i]] ?? toZhuyin(py[i]));
    if (repeat && z) z = '˙' + z.replace(/[ˊˇˋ˙]/g, '');
    if (!z) return null;
    out.push(z);
  }
  // 詞讀音表：從每個位置找最長的詞覆蓋上去
  for (let i = 0; i < chars.length; ) {
    let len = Math.min(6, chars.length - i);
    for (; len > 1; len--) if (PHRASE_READING[chars.slice(i, i + len).join('')]) break;
    if (len > 1) {
      PHRASE_READING[chars.slice(i, i + len).join('')].split(' ').forEach((z, k) => (out[i + k] = z));
      i += len;
    } else i++;
  }
  return out.join(' ');
}
