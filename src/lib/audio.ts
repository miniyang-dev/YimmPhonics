// 音訊：優先播 public/audio 底下的檔案；檔案不存在時退回瀏覽器語音合成。
// 注意：語音合成念不準單獨的子音（會念成字母名稱），正式內容一定要有音檔。

export type Clip = { file?: string; text: string; lang: 'en-US' | 'zh-TW'; rate?: number };

const base = import.meta.env.BASE_URL + 'audio/';
const missing = new Set<string>();
let token = 0;
let cancelCurrent: (() => void) | null = null;

function playFile(file: string): Promise<boolean> {
  if (missing.has(file)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const a = new Audio(base + file);
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    a.onended = () => finish(true);
    a.onerror = () => {
      missing.add(file);
      console.warn('[audio] 找不到音檔，改用語音合成：', file);
      finish(false);
    };
    cancelCurrent = () => {
      a.pause();
      finish(true);
    };
    a.play().catch(() => {
      // 檔案問題由 onerror 處理；自動播放被擋就當作播完
      setTimeout(() => finish(!missing.has(file)), 50);
    });
  });
}

function speak(text: string, lang: string, rate = 0.9): Promise<void> {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = rate;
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
    const ok = c.file ? await playFile(c.file) : false;
    if (token !== my) return false;
    if (!ok) await speak(c.text, c.lang, c.rate);
    if (token !== my) return false;
    await new Promise((r) => setTimeout(r, gapMs));
  }
  return token === my;
}

let ctx: AudioContext | null = null;
/** 答對時的叮咚聲（用 WebAudio 合成，不需要音檔） */
export function chime() {
  try {
    ctx ??= new AudioContext();
    const ac = ctx;
    const t0 = ac.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = t0 + i * 0.09;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + 0.4);
    });
  } catch {
    // 沒有音效不影響遊戲
  }
}
