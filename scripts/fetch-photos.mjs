// 幫單字找真實照片：用英文維基百科條目的主圖（只取自由授權的），圖檔在 Wikimedia Commons。
//
// 分兩步，中間要人工看過清單：
//   1. node scripts/fetch-photos.mjs meta <輸出.json>
//        查 vocab.json 每個字的條目：標題、簡短說明、主圖檔名與縮圖網址（不下載圖）。
//   2. node scripts/fetch-photos.mjs download <核可清單.txt>
//        核可清單一行一個「英文<TAB>Commons 檔名」。下載縮圖到 public/images/words/<英文>.jpg，
//        並把作者與授權寫進 src/data/photo-credits.json。已經有的檔案不會重抓。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const UA = 'kids-phonics-game/0.1 (educational; static site build script)';
const WIDTH = 480;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(host, params) {
  const url = `https://${host}/w/api.php?` + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  for (let attempt = 0; attempt < 7; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return res.json();
    await sleep(6000 * (attempt + 1));
  }
  throw new Error('API 一直失敗：' + url);
}

const [mode, arg] = process.argv.slice(2);

if (mode === 'meta') {
  const vocab = JSON.parse(readFileSync(join(root, 'src', 'data', 'vocab.json'), 'utf8')).words;
  const out = [];
  for (let i = 0; i < vocab.length; i += 50) {
    const batch = vocab.slice(i, i + 50);
    const data = await api('en.wikipedia.org', {
      action: 'query',
      redirects: '1',
      prop: 'pageimages|pageprops|description',
      piprop: 'thumbnail|name',
      pithumbsize: String(WIDTH),
      pilicense: 'free',
      pilimit: '50',
      ppprop: 'disambiguation',
      titles: batch.map((w) => w[0]).join('|'),
    });
    const q = data.query ?? {};
    const hop = new Map();
    for (const n of q.normalized ?? []) hop.set(n.from, n.to);
    for (const r of q.redirects ?? []) hop.set(r.from, r.to);
    const pages = new Map((q.pages ?? []).map((p) => [p.title, p]));
    for (const [word, , zh] of batch) {
      let title = word;
      for (let k = 0; k < 4 && hop.has(title); k++) title = hop.get(title);
      const p = pages.get(title);
      out.push({
        word,
        zh,
        title,
        missing: !p || !!p.missing,
        disambiguation: !!p?.pageprops && 'disambiguation' in p.pageprops,
        description: p?.description ?? '',
        file: p?.pageimage ?? '',
        thumb: p?.thumbnail?.source ?? '',
      });
    }
    process.stdout.write(`\r${Math.min(i + 50, vocab.length)} / ${vocab.length}`);
    await sleep(1500);
  }
  writeFileSync(arg, JSON.stringify(out));
  const usable = out.filter((o) => o.file && !o.disambiguation);
  console.log(`\n有條目主圖的：${usable.length} 個字（消歧義頁 ${out.filter((o) => o.disambiguation).length}，沒有條目 ${out.filter((o) => o.missing).length}）`);
} else if (mode === 'download') {
  const dir = join(root, 'public', 'images', 'words');
  mkdirSync(dir, { recursive: true });
  const creditsFile = join(root, 'src', 'data', 'photo-credits.json');
  const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, 'utf8')) : {};
  const rows = readFileSync(arg, 'utf8')
    .split('\n')
    .map((l) => l.replace(/\r$/, '').split('\t'))
    .filter((r) => r.length >= 2 && r[0] && r[1]);
  const strip = (html) => (html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  let done = 0;
  let failed = 0;
  for (let i = 0; i < rows.length; i += 40) {
    const batch = rows.slice(i, i + 40).filter(([word]) => !(credits[word] && existsSync(join(dir, `${word}.jpg`))));
    if (!batch.length) continue;
    const data = await api('commons.wikimedia.org', {
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|mime',
      iiurlwidth: String(WIDTH),
      iiextmetadatafilter: 'LicenseShortName|Artist|LicenseUrl',
      titles: batch.map(([, file]) => 'File:' + file).join('|'),
    });
    const norm = new Map((data.query?.normalized ?? []).map((n) => [n.from, n.to]));
    const pages = new Map((data.query?.pages ?? []).map((p) => [p.title, p]));
    for (const [word, file] of batch) {
      const title = norm.get('File:' + file) ?? 'File:' + file;
      const info = pages.get(title)?.imageinfo?.[0];
      // 只收照片類的點陣圖；svg、gif 多半是圖表或動畫
      if (!info?.thumburl || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? '')) {
        failed++;
        continue;
      }
      try {
        const res = await fetch(info.thumburl, { headers: { 'User-Agent': UA } });
        if (!res.ok) throw new Error(String(res.status));
        writeFileSync(join(dir, `${word}.jpg`), Buffer.from(await res.arrayBuffer()));
        credits[word] = {
          file,
          author: strip(info.extmetadata?.Artist?.value) || '不詳',
          license: strip(info.extmetadata?.LicenseShortName?.value) || '見來源頁',
          page: info.descriptionurl,
        };
        done++;
      } catch {
        failed++;
      }
      await sleep(120);
    }
    writeFileSync(creditsFile, JSON.stringify(credits, null, 0).replace(/},"/g, '},\n"'));
    // 遊戲只需要知道哪些字有照片；作者與授權的完整清單另外放，家長頁要看時才載入
    writeFileSync(join(root, 'src', 'data', 'photo-list.json'), JSON.stringify(Object.keys(credits).sort()));
    process.stdout.write(`\r已下載 ${done}，失敗 ${failed}`);
  }
  console.log(`\n完成：新下載 ${done} 張，失敗或略過 ${failed} 張，目前共有 ${Object.keys(credits).length} 張`);
} else {
  console.log('用法：node scripts/fetch-photos.mjs meta <輸出.json> | download <核可清單.txt>');
}
