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
} else if (mode === 'meta-zh') {
  // 還沒有照片的字，改用「中文意思」去查中文維基百科的條目主圖。
  // 英文查不到的常是一字多義（bat、straw），用中文意思查就不會歧義。
  const vocab = JSON.parse(readFileSync(join(root, 'src', 'data', 'vocab.json'), 'utf8')).words;
  const have = new Set(JSON.parse(readFileSync(join(root, 'src', 'data', 'photo-list.json'), 'utf8')));
  const todo = vocab.filter((w) => !have.has(w[0]));
  const out = [];
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const data = await api('zh.wikipedia.org', {
      action: 'query',
      redirects: '1',
      converttitles: '1',
      prop: 'pageimages|pageprops|description',
      piprop: 'thumbnail|name',
      pithumbsize: String(WIDTH),
      pilicense: 'free',
      pilimit: '50',
      ppprop: 'disambiguation',
      titles: [...new Set(batch.map((w) => w[2]))].join('|'),
    });
    const q = data.query ?? {};
    const hop = new Map();
    for (const n of [...(q.normalized ?? []), ...(q.converted ?? []), ...(q.redirects ?? [])]) hop.set(n.from, n.to);
    const pages = new Map((q.pages ?? []).map((p) => [p.title, p]));
    for (const [word, , zh] of batch) {
      let title = zh;
      for (let k = 0; k < 5 && hop.has(title); k++) title = hop.get(title);
      const p = pages.get(title);
      if (!p || p.missing || !p.pageimage || (p.pageprops && 'disambiguation' in p.pageprops)) continue;
      out.push({ word, zh, title, description: p.description ?? '', file: p.pageimage });
    }
    process.stdout.write(`\r${Math.min(i + 50, todo.length)} / ${todo.length}`);
    await sleep(1500);
  }
  writeFileSync(arg, JSON.stringify(out));
  console.log(`\n中文條目有主圖的：${out.length} 個字`);
} else if (mode === 'ov-search') {
  // Openverse（創用 CC 圖庫搜尋，來源多半是 Flickr）：每個字抓前幾張候選縮圖給人挑。
  //   node scripts/fetch-photos.mjs ov-search <清單.txt：英文<TAB>搜尋詞> <候選資料夾>
  // 候選資料夾裡會有 <英文>_<n>.jpg 和 candidates.json。匿名額度一天 1000 次查詢。
  const PER = 5;
  const dir = process.argv[4];
  mkdirSync(dir, { recursive: true });
  const metaFile = join(dir, 'candidates.json');
  const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
  const rows = readFileSync(arg, 'utf8')
    .split('\n')
    .map((l) => l.replace(/\r$/, '').split('\t'))
    .filter((r) => r.length >= 2 && r[0] && r[1] && !meta[r[0]]);
  let n = 0;
  for (const [word, phrase] of rows) {
    const url =
      'https://api.openverse.org/v1/images/?' +
      new URLSearchParams({ q: phrase, license: 'cc0,pdm,by,by-sa', category: 'photograph', mature: 'false', page_size: String(PER) });
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429) {
      console.log('\n額度用完了，先停在這裡（已查的有存檔，明天可以接著跑）');
      break;
    }
    if (!res.ok) continue;
    const list = [];
    for (const r of (await res.json()).results ?? []) {
      try {
        const img = await fetch(r.thumbnail, { headers: { 'User-Agent': UA } });
        if (!img.ok) continue;
        writeFileSync(join(dir, `${word}_${list.length}.jpg`), Buffer.from(await img.arrayBuffer()));
        list.push({
          author: (r.creator || '不詳').slice(0, 80),
          license: `CC ${r.license.toUpperCase()} ${r.license_version ?? ''}`.trim().replace(/^CC (CC0|PDM)/, '$1'),
          page: r.foreign_landing_url,
          title: r.title,
        });
      } catch {
        // 這張抓不到就跳過
      }
    }
    meta[word] = list;
    writeFileSync(metaFile, JSON.stringify(meta));
    process.stdout.write(`\r${++n} / ${rows.length}`);
    await sleep(1200);
  }
  console.log(`\n共 ${Object.keys(meta).length} 個字有候選資料`);
} else if (mode === 'cm-search') {
  // 直接搜尋 Wikimedia Commons，優先找社群評為「優質圖片」的（構圖清楚、解析度夠）。
  //   node scripts/fetch-photos.mjs cm-search <清單.txt：英文<TAB>搜尋詞> <候選資料夾>
  // 輸出和 ov-search 同格式，一樣用 ov-pick 收進遊戲。
  const PER = 5;
  const dir = process.argv[4];
  mkdirSync(dir, { recursive: true });
  const metaFile = join(dir, 'candidates.json');
  const meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, 'utf8')) : {};
  const rows = readFileSync(arg, 'utf8')
    .split('\n')
    .map((l) => l.replace(/\r$/, '').split('\t'))
    .filter((r) => r.length >= 2 && r[0] && r[1] && !meta[r[0]]);
  const strip = (html) => (html ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const search = async (q) => {
    const data = await api('commons.wikimedia.org', {
      action: 'query',
      generator: 'search',
      gsrnamespace: '6',
      gsrlimit: String(PER),
      gsrsearch: q,
      prop: 'imageinfo',
      iiprop: 'url|extmetadata|mime',
      iiurlwidth: String(WIDTH),
      iiextmetadatafilter: 'LicenseShortName|Artist',
    });
    return (data.query?.pages ?? []).sort((a, b) => a.index - b.index);
  };
  let n = 0;
  for (const [word, phrase] of rows) {
    // P6731=Q63348069：Commons 的「優質圖片」標記
    // 優質圖片取前 3 張，再用一般搜尋補到 5 張（優質圖片常是風景建築，一般搜尋比較貼題）
    let pages = (await search(`${phrase} filetype:bitmap haswbstatement:P6731=Q63348069`)).slice(0, 3);
    await sleep(600);
    const more = await search(`${phrase} filetype:bitmap`);
    pages = [...pages, ...more.filter((m) => !pages.some((p) => p.title === m.title))].slice(0, PER);
    const list = [];
    for (const p of pages) {
      const info = p.imageinfo?.[0];
      const license = strip(info?.extmetadata?.LicenseShortName?.value);
      if (!info?.thumburl || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? '') || !license || /^GFDL/.test(license)) continue;
      try {
        const img = await fetch(info.thumburl, { headers: { 'User-Agent': UA } });
        if (!img.ok) continue;
        writeFileSync(join(dir, `${word}_${list.length}.jpg`), Buffer.from(await img.arrayBuffer()));
        list.push({
          author: strip(info.extmetadata?.Artist?.value) || '不詳',
          license,
          page: info.descriptionurl,
          title: p.title.replace(/^File:/, ''),
        });
      } catch {
        // 這張抓不到就跳過
      }
      await sleep(150);
    }
    meta[word] = list;
    writeFileSync(metaFile, JSON.stringify(meta));
    process.stdout.write(`\r${++n} / ${rows.length}`);
    await sleep(1000);
  }
  console.log(`\n共 ${Object.keys(meta).length} 個字有候選資料`);
} else if (mode === 'ov-pick') {
  // 把挑好的候選收進遊戲：node scripts/fetch-photos.mjs ov-pick <挑選.txt：英文<TAB>第幾張(0 起算)> <候選資料夾>
  const dir = process.argv[4];
  const meta = JSON.parse(readFileSync(join(dir, 'candidates.json'), 'utf8'));
  const outDir = join(root, 'public', 'images', 'words');
  const creditsFile = join(root, 'src', 'data', 'photo-credits.json');
  const credits = JSON.parse(readFileSync(creditsFile, 'utf8'));
  let n = 0;
  for (const line of readFileSync(arg, 'utf8').split('\n')) {
    const [word, idx] = line.replace(/\r$/, '').split('\t');
    const c = meta[word]?.[Number(idx)];
    if (!c || credits[word]) continue;
    writeFileSync(join(outDir, `${word}.jpg`), readFileSync(join(dir, `${word}_${idx}.jpg`)));
    credits[word] = { file: c.title, author: c.author, license: c.license, page: c.page };
    n++;
  }
  writeFileSync(creditsFile, JSON.stringify(credits, null, 0).replace(/},"/g, '},\n"'));
  writeFileSync(join(root, 'src', 'data', 'photo-list.json'), JSON.stringify(Object.keys(credits).sort()));
  console.log(`收進 ${n} 張，目前共有 ${Object.keys(credits).length} 張`);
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
