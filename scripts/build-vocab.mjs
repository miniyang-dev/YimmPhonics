// 從 ECDICT（https://github.com/skywind3000/ECDICT ，MIT 授權）挑出最常用的 5000 個英文單字，
// 產生 src/data/vocab.json：[英文, 音標, 中文（台灣繁體）, 注音]，依常用度由高到低排序。
//
// 用法：node scripts/build-vocab.mjs <ecdict.csv 的路徑> [--report]
//
// 做了什麼：
//   1. 只留純字母的單字，依 BNC 與當代語料庫的詞頻排名排序；國中、高中字彙優先。
//   2. 從字典的中文解釋裡取第一個簡短的意思（字典式翻譯，不是為小朋友寫的，可用 OVERRIDES 修正）。
//   3. 簡體轉台灣繁體（OpenCC）。
//   4. 用 pinyin-pro 取讀音再轉成注音；大陸與台灣讀音不同的常見字用 TW_READING 修正。
//   5. 濾掉不適合小朋友的字（BLOCK）。
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { pinyin } from 'pinyin-pro';

const TARGET = 5000;
const src = process.argv[2];
const report = process.argv.includes('--report');
if (!src) {
  console.error('用法：node scripts/build-vocab.mjs <ecdict.csv> [--report]');
  process.exit(1);
}
const here = fileURLToPath(new URL('.', import.meta.url));
const outFile = join(here, '..', 'src', 'data', 'vocab.json');

// 小朋友最先學的基礎字（人工寫的中文），排在最前面
const KIDS = readFileSync(join(here, 'vocab-kids.txt'), 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('#'))
  .join(' ')
  .split(/\s+/)
  .filter(Boolean)
  .map((pair) => pair.split('='));
// 詞頻排不進 5000、但學校會教的字（人工寫的中文）：接在 5000 字的最後面，前面的組別才不會移位
const EXTRA = readFileSync(join(here, 'vocab-extra.txt'), 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('#'))
  .join(' ')
  .split(/\s+/)
  .filter(Boolean)
  .map((pair) => pair.split('='));
const kidWords = new Set([...KIDS, ...EXTRA].map(([w]) => w));

/** 讀「英文=內容」格式的清單（vocab-fixes.txt、vocab-emoji.txt） */
function readPairs(name) {
  return Object.fromEntries(
    readFileSync(join(here, name), 'utf8')
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join(' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((pair) => pair.split('=')),
  );
}
// 人工校對過的中文（蓋掉下面的 OVERRIDES 與字典解釋）
const FIXES = readPairs('vocab-fixes.txt');
// 單字卡上的圖
const EMOJI = readPairs('vocab-emoji.txt');
const withEmoji = (row) => (EMOJI[row[0]] ? [...row, EMOJI[row[0]]] : row);

// 不適合國小學童的字（性、暴力、毒品、粗話、菸酒賭等）
const BLOCK = new Set(
  `sex sexual sexually sexy sexuality rape rapist porn pornography nude naked erotic prostitute prostitution
  whore slut bitch bastard damn fuck fucking shit ass asshole crap piss dick cock pussy penis vagina breast
  boob orgasm masturbate masturbation condom abortion lesbian gay homosexual heterosexual bisexual
  transgender intercourse genital genitals semen sperm virgin virginity lust incest molest harassment
  murder murderer kill killer killing slaughter massacre genocide suicide suicidal homicide assassin
  assassination assassinate execute execution torture strangle stab corpse terrorist terrorism bomb bomber
  bombing hostage kidnap kidnapping abuse abusive assault rifle pistol gun gunman shotgun firearm
  ammunition bullet weapon grenade missile nuclear cocaine heroin marijuana cannabis opium narcotic
  addict addiction overdose drug drunk alcohol alcoholic beer wine whiskey vodka liquor cigarette cigar
  tobacco smoking nicotine gamble gambling casino nazi holocaust slave slavery racist racism hell devil
  satan demon damned bloody hooker pimp brothel strip stripper bra panties underwear lingerie pregnant
  pregnancy womb fetus contraception divorce adultery affair mistress hang hanging lynch behead
  cancer tumor aids hiv syphilis`.split(/\s+/),
);
// 校對時另外挑出來的（人名、縮寫、地名殘片等），放在 vocab-block.txt
for (const w of readFileSync(join(here, 'vocab-block.txt'), 'utf8')
  .split('\n')
  .filter((l) => !l.trim().startsWith('#'))
  .join(' ')
  .split(/\s+/)
  .filter(Boolean))
  BLOCK.add(w);

// 字典第一個意思不適合時的人工修正（英文 → 中文，寫台灣用語）
const OVERRIDES = {
  the: '這個', be: '是', of: '的', and: '和', a: '一個', an: '一個', to: '到', in: '在裡面', it: '它',
  that: '那個', this: '這個', for: '為了', on: '在上面', with: '和', as: '像', at: '在', by: '被',
  from: '從', or: '或', but: '但是', not: '不', what: '什麼', all: '全部', if: '如果', so: '所以',
  up: '向上', out: '外面', about: '關於', who: '誰', which: '哪一個', when: '什麼時候', can: '能夠',
  will: '將會', would: '會', there: '那裡', their: '他們的', one: '一', have: '有', has: '有', had: '有',
  do: '做', does: '做', did: '做', is: '是', are: '是', was: '是', were: '是', been: '是', am: '是',
  I: '我', you: '你', he: '他', she: '她', we: '我們', they: '他們', me: '我', him: '他', her: '她的',
  us: '我們', them: '他們', my: '我的', your: '你的', his: '他的', our: '我們的', its: '它的',
  no: '不', yes: '是的', more: '更多', some: '一些', then: '然後', than: '比', into: '進入',
  could: '能夠', should: '應該', may: '可以', might: '可能', must: '必須', shall: '將要',
  these: '這些', those: '那些', such: '這樣的', only: '只有', other: '其他的', any: '任何',
  how: '怎麼', why: '為什麼', where: '哪裡', here: '這裡', now: '現在', just: '只是', also: '也',
  very: '非常', well: '很好', even: '甚至', back: '後面', still: '仍然', too: '也', over: '在上方',
  like: '喜歡', time: '時間', get: '得到', make: '做', go: '去', know: '知道', take: '拿',
  see: '看見', come: '來', think: '想', look: '看', want: '想要', give: '給', use: '使用',
  find: '找到', tell: '告訴', ask: '問', work: '工作', seem: '好像', feel: '感覺', try: '嘗試',
  leave: '離開', call: '打電話', good: '好的', new: '新的', first: '第一', last: '最後',
  long: '長的', great: '很棒的', little: '小的', own: '自己的', old: '老的', right: '對的',
  big: '大的', high: '高的', different: '不同的', small: '小的', large: '大的', next: '下一個',
  early: '早的', young: '年輕的', important: '重要的', few: '很少', bad: '壞的', same: '一樣的',
  able: '能夠', say: '說', way: '方法', day: '白天', man: '男人', thing: '東西', woman: '女人',
  life: '生活', child: '小孩', world: '世界', school: '學校', state: '狀態', family: '家庭',
  student: '學生', group: '團體', country: '國家', problem: '問題', hand: '手', part: '部分',
  place: '地方', case: '盒子', week: '星期', company: '公司', system: '系統', program: '節目',
  question: '問題', number: '數字', night: '晚上', point: '點', home: '家', water: '水',
  room: '房間', mother: '媽媽', area: '地區', money: '錢', story: '故事', fact: '事實',
  month: '月', lot: '很多', study: '學習', book: '書', eye: '眼睛', job: '工作', word: '單字',
  business: '生意', issue: '問題', side: '旁邊', kind: '種類', head: '頭', house: '房子',
  service: '服務', friend: '朋友', father: '爸爸', power: '力量', hour: '小時', game: '遊戲',
  line: '線', end: '結束', member: '成員', law: '法律', car: '汽車', city: '城市', name: '名字',
  team: '隊伍', minute: '分鐘', idea: '主意', kid: '小孩', body: '身體', back_: '', parent: '父母',
  face: '臉', others: '其他人', level: '等級', office: '辦公室', door: '門', health: '健康',
  person: '人', art: '藝術', war: '戰爭', history: '歷史', party: '派對', result: '結果',
  change: '改變', morning: '早上', reason: '原因', research: '研究', girl: '女孩', guy: '傢伙',
  moment: '片刻', air: '空氣', teacher: '老師', force: '力量', education: '教育', boy: '男孩',
  play: '玩', run: '跑', move: '移動', live: '住', believe: '相信', hold: '握住', bring: '帶來',
  happen: '發生', write: '寫', sit: '坐', stand: '站', lose: '失去', pay: '付錢', meet: '見面',
  set: '放', learn: '學習', lead: '帶領', watch: '手錶', follow: '跟隨', stop: '停止',
  speak: '說話', read: '讀', spend: '花費', grow: '長大', open: '打開', walk: '走路', win: '贏',
  teach: '教', offer: '提供', remember: '記得', love: '愛', wait: '等待', serve: '服務',
  die: '死', send: '寄', build: '建造', stay: '停留', fall: '掉下', cut: '切', reach: '到達',
  remain: '留下', turn: '轉', start: '開始', show: '表演', hear: '聽見', let: '讓', help: '幫忙',
  talk: '談話', put: '放', mean: '意思', keep: '保持', begin: '開始', need: '需要', become: '變成',
  between: '在中間', during: '在期間', among: '在之中', amongst: '在之中', onto: '到上面',
  beneath: '在下面', versus: '對抗', despite: '儘管',
  cat: '貓', dog: '狗', fish: '魚', bird: '鳥', apple: '蘋果', red: '紅色', blue: '藍色',
  green: '綠色', yellow: '黃色', black: '黑色', white: '白色', sun: '太陽', moon: '月亮',
  mom: '媽媽', dad: '爸爸', ok: '好', okay: '好', mr: '先生', mrs: '太太', ms: '女士',
};

// 大陸讀音與台灣（教育部國語辭典）讀音不同的常見字：一律用台灣讀音
const TW_READING = {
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

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out;
}

const HAN = /\p{Script=Han}/u;
/** 從字典的中文解釋取一個簡短的意思（簡體） */
function pickGloss(translation) {
  const lines = translation.split('\\n').map((l) => l.trim());
  const usable = lines.filter((l) => l && !l.startsWith('['));
  for (const line of usable.length ? usable : lines) {
    const body = line.replace(/^([a-z]+\.\s*)+/i, '').replace(/^\[[^\]]*\]\s*/, '');
    const senses = body
      .split(/[,;，；、]/)
      .filter((s) => !/\.\.|…/.test(s)) // 「在...的時候」這種句型拿掉點點會變成怪句子，整個不要
      .map((s) => s.replace(/[（(\[【<〈][^）)\]】>〉]*[）)\]】>〉]/g, '').replace(/[·\s]/g, ''))
      .filter((s) => s && [...s].every((ch) => HAN.test(ch)));
    const short = senses.find((s) => s.length <= 4) ?? senses.find((s) => s.length <= 7);
    if (short) return short;
  }
  return null;
}

const ZI_FULL = new Set(
  '電子 原子 分子 粒子 因子 男子 女子 王子 弟子 種子 棋子 親子 質子 中子 離子 才子 君子 孔子 太子 公子 天子 父子 母子 妻子 瓜子 松子 核子 光子 量子 赤子 遊子 魚子 孢子 精子 卵子 長子 次子 獨子 養子 浪子 莊子 老子 孟子'.split(' '),
);
const toTw = OpenCC.Converter({ from: 'cn', to: 'twp' });
const toCn = OpenCC.Converter({ from: 'tw', to: 'cn' });
function zhuyinOf(text) {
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

const candidates = [];
const phoneticOf = new Map();
const rl = createInterface({ input: createReadStream(src, 'utf8'), crlfDelay: Infinity });
let header = true;
for await (const line of rl) {
  if (header) {
    header = false;
    continue;
  }
  const first = line.slice(0, line.indexOf(','));
  if (!/^[A-Za-z]+$/.test(first)) continue; // 先用第一欄快速過濾，省掉大部分解析
  const [word, phonetic, , translation, , , , tag, bncS, frqS] = parseCsvLine(line);
  if (kidWords.has(word)) phoneticOf.set(word, phonetic);
  const bnc = Number(bncS) || 0;
  const frq = Number(frqS) || 0;
  if (!bnc && !frq) continue;
  if (!translation) continue;
  const school = /\bzk\b/.test(tag) ? 0.5 : /\bgk\b/.test(tag) ? 0.75 : 1;
  if (/[A-Z]/.test(word) && word !== 'I' && school === 1) continue; // 專有名詞只收學校字彙裡有的
  if (word.length < 2 && word !== 'a' && word !== 'I') continue;
  if (BLOCK.has(word.toLowerCase())) continue;
  // 人名、地名（字典裡常是小寫的 paul、steve）：學校字彙以外的都不收
  if (school === 1 && /人名|男子名|女子名|姓氏|教名|昵称|地名|城市名/.test(translation)) continue;
  const rank = bnc && frq ? (bnc + frq) / 2 : (bnc || frq) * 1.6;
  candidates.push({ word, phonetic, translation, score: rank * school });
}
candidates.sort((a, b) => a.score - b.score);

const words = [];
const seen = new Set();
const skipped = [];
for (const [word, zh] of KIDS) {
  const key = word.toLowerCase();
  const zy = zhuyinOf(zh);
  if (seen.has(key) || !zy) {
    if (!zy) skipped.push(word);
    continue;
  }
  seen.add(key);
  words.push(withEmoji([word, phoneticOf.get(word) ?? '', zh, zy]));
}
const kidCount = words.length;
for (const c of candidates) {
  if (words.length >= TARGET) break;
  const key = c.word.toLowerCase();
  if (seen.has(key)) continue;
  const zh = FIXES[c.word] ?? OVERRIDES[c.word] ?? (pickGloss(c.translation) ? toTw(pickGloss(c.translation)) : null);
  const zy = zh ? zhuyinOf(zh) : null;
  if (!zh || !zy) {
    skipped.push(c.word);
    continue;
  }
  seen.add(key);
  words.push(withEmoji([c.word, c.phonetic, zh, zy]));
}

let extraCount = 0;
for (const [word, zh] of EXTRA) {
  const key = word.toLowerCase();
  const zy = zhuyinOf(zh);
  if (seen.has(key) || !zy) {
    console.log(seen.has(key) ? `（補充字 ${word} 詞庫已經有了，可以從 vocab-extra.txt 拿掉）` : `補充字 ${word} 取不到注音`);
    continue;
  }
  seen.add(key);
  words.push(withEmoji([word, phoneticOf.get(word) ?? '', zh, zy]));
  extraCount++;
}

// ---------- 主題包 ----------
// vocab-themes.txt：「@ 代號 | 圖 | 名稱」開一包，下面列字。字要在詞庫裡；
// 寫「March=三月」表示這一包裡用這個中文（詞庫的意思在這個主題不合適時用）。
const themes = [];
const themeProblems = [];
{
  const have = new Map(words.map((w) => [w[0].toLowerCase(), w]));
  const used = new Map();
  let cur = null;
  for (const raw of readFileSync(join(here, 'vocab-themes.txt'), 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      const [id, emoji, zh] = line.slice(1).split('|').map((s) => s.trim());
      const zy = zhuyinOf(zh.replace(/[^\p{Script=Han}]/gu, ''));
      if (!zy) themeProblems.push(`主題 ${id} 的名稱取不到注音`);
      cur = { id, emoji, zh, zhuyin: zy ?? '', words: [] };
      themes.push(cur);
      continue;
    }
    for (const pair of line.split(/\s+/)) {
      const [word, zh] = pair.split('=');
      const key = word.toLowerCase();
      if (!have.has(key)) {
        themeProblems.push(`${cur.id}: ${word} 不在詞庫裡`);
        continue;
      }
      if (used.has(key)) themeProblems.push(`${word} 重複出現在 ${used.get(key)} 和 ${cur.id}`);
      used.set(key, cur.id);
      if (zh) {
        const zy = zhuyinOf(zh);
        if (!zy) themeProblems.push(`${cur.id}: ${word}=${zh} 取不到注音`);
        cur.words.push([word, zh, zy ?? '']);
      } else cur.words.push(have.get(key)[0]);
    }
  }
  for (const t of themes) {
    if (t.words.length < 6 || t.words.length > 10) themeProblems.push(`主題 ${t.id} 有 ${t.words.length} 個字（要 6～10 個）`);
    const zhs = t.words.map((w) => (Array.isArray(w) ? w[1] : have.get(w.toLowerCase())[2]));
    if (new Set(zhs).size < Math.min(3, zhs.length)) themeProblems.push(`主題 ${t.id} 的中文意思太少種，出不了三個選項`);
  }
  // 學校基本字有沒有都排進主題包
  const school = readFileSync(join(here, 'vocab-school.txt'), 'utf8')
    .split('\n')
    .filter((l) => !l.trim().startsWith('#'))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean);
  const notInVocab = school.filter((w) => !have.has(w.toLowerCase()));
  const notInTheme = school.filter((w) => have.has(w.toLowerCase()) && !used.has(w.toLowerCase()));
  console.log(`主題包 ${themes.length} 包、共 ${used.size} 個字；學校基本字 ${school.length} 個`);
  if (notInVocab.length) console.log(`  學校基本字不在詞庫（${notInVocab.length}）：`, notInVocab.join(' '));
  if (notInTheme.length) console.log(`  學校基本字還沒排進主題包（${notInTheme.length}）：`, notInTheme.join(' '));
  for (const p of themeProblems) console.log('  ⚠ ' + p);
}

console.log(`基礎字 ${kidCount} 個 + 詞頻候選 ${candidates.length} 字 + 補充 ${extraCount} 字 → 收錄 ${words.length} 字，略過 ${skipped.length} 字（取不到中文或注音）`);
console.log('略過的前 40 個：', skipped.slice(0, 40).join(' '));
if (report) {
  // 每 83 個抽一個，共約 60 個，方便人工抽查
  for (let i = 7; i < words.length; i += 83) console.log(i + 1, words[i].join(' | '));
} else {
  const json =
    '{\n"source": "ECDICT (https://github.com/skywind3000/ECDICT), MIT License",\n"kidCount": ' +
    kidCount +
    ',\n"words": [\n' +
    words.map((w) => JSON.stringify(w)).join(',\n') +
    '\n],\n"themes": [\n' +
    themes.map((t) => JSON.stringify(t)).join(',\n') +
    '\n]\n}\n';
  writeFileSync(outFile, json);
  console.log('已寫入', outFile, (json.length / 1024).toFixed(0) + ' KB');
}
