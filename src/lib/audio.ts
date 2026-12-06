// 音訊：優先播 public/audio 底下的檔案；檔案不存在時退回瀏覽器語音合成。
// 注意：語音合成念不準單獨的子音（會念成字母名稱），正式內容一定要有音檔。
// 檔案走 WebAudio + GainNode 播放：iOS 會忽略 <audio>.volume，只有這樣音量設定才有效。

export type Clip = { file?: string; text: string; lang: 'en-US' | 'zh-TW'; rate?: number };

const base = import.meta.env.BASE_URL + 'audio/';
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let token = 0;
let cancelCurrent: (() => void) | null = null;
let volume = 1;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio(): { ctx: AudioContext; master: GainNode } {
  if (!ctx || !master) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    applyVolume();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, master };
}
function applyVolume() {
  // 平方曲線：滑桿中間聽起來才像「一半大聲」
  if (master) master.gain.value = volume * volume;
}

/** 0～1 */
export function setVolume(v: number) {
  volume = Math.min(1, Math.max(0, v));
  applyVolume();
}

// 瀏覽器要在使用者手勢裡才肯出聲：第一次觸碰時把 AudioContext 叫醒
let speechUnlocked = false;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    () => {
      void audio();
      // iPad／iPhone：語音合成也要在手勢裡先講過一次（空的也算），之後自動念題目才會出聲
      if (!speechUnlocked && 'speechSynthesis' in window) {
        speechUnlocked = true;
        try {
          const u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          speechSynthesis.speak(u);
        } catch {
          // 不支援就算了
        }
      }
    },
    { passive: true },
  );
}

function loadBuffer(file: string): Promise<AudioBuffer | null> {
  let p = buffers.get(file);
  if (!p) {
    p = fetch(base + file)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.arrayBuffer();
      })
      .then((data) => audio().ctx.decodeAudioData(data))
      .catch(() => {
        console.warn('[audio] 找不到或無法解碼音檔，改用語音合成：', file);
        return null;
      });
    buffers.set(file, p);
  }
  return p;
}

async function playFile(file: string, my: number): Promise<boolean> {
  const buf = await loadBuffer(file);
  if (!buf) return false;
  if (token !== my) return true;
  return new Promise((resolve) => {
    const a = audio();
    const src = a.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(a.master);
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(true);
    };
    src.onended = finish;
    cancelCurrent = () => {
      try {
        src.stop();
      } catch {
        // 還沒開始播就被取消
      }
      finish();
    };
    src.start();
  });
}

function speak(text: string, lang: string, rate = 0.9): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate;
    u.volume = volume;
    const voice = speechSynthesis.getVoices().find((v) => v.lang.replace('_', '-').startsWith(lang));
    if (voice) u.voice = voice;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(done, 5000);
    u.onend = done;
    u.onerror = done;
    cancelCurrent = () => {
      speechSynthesis.cancel();
      done();
    };
    speechSynthesis.speak(u);
  });
}

export function stopAudio() {
  token++;
  cancelCurrent?.();
  cancelCurrent = null;
}

/** 依序播放；被新的播放打斷時回傳 false */
export async function playSeq(clips: Clip[], gapMs = 120): Promise<boolean> {
  stopAudio();
  const my = token;
  for (const c of clips) {
    if (token !== my) return false;
    const ok = c.file ? await playFile(c.file, my) : false;
    if (token !== my) return false;
    if (!ok) await speak(c.text, c.lang, c.rate);
    if (token !== my) return false;
    await new Promise((r) => setTimeout(r, gapMs));
  }
  return token === my;
}

/** 答對時的叮咚聲（用 WebAudio 合成，不需要音檔） */
export function chime() {
  try {
    const a = audio();
    const t0 = a.ctx.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const o = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(a.master);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {
    // 沒有音效不影響遊戲
  }
}
