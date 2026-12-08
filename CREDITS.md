# 素材來源與授權

## 字母音（發音模式的 39 個錄音）

`public/audio/letters/` 底下除了 `b.wav`、`or.wav`、`air.wav`、`ear.wav` 以外的所有檔案，原始試聽檔在 `raw-audio/freesound/`

- 來源：Freesound「English Phonemes」by margo_heston
  <https://freesound.org/people/margo_heston/packs/12249/>
- 授權：Creative Commons Attribution-NonCommercial 4.0（**不可商用**；必須標示作者）
  <https://creativecommons.org/licenses/by-nc/4.0/>
- 修改：用試聽版 MP3 解碼、混成單聲道、只留有聲音的區段、淡入淡出、調整音量
  （`scripts/import-freesound.mjs`）
- 對照（我們的檔名 ← 原始檔名 與 Freesound 編號）：
  s Ss 193272、a Aah 193265、t Tt 193273、p Pp 193284、i Ih 193277、n Nn 193280、
  m Mm 193281、d D 193268、g G 193279、o Ahh 193264、k K 193283、e Eh 193266、
  u Uh 193318、r Rr 193275、h Hh 193278、f Ff 193270、l Ll 193282、j Jj 193276、
  v Vvv 193322、w Wuh 193326、x kss 193323、y Yyuh 193324、z Zzz 193321、qu Qu 193274、
  sh Shh 193312、ch Ch 193305、th Th 193320、ng Nng 193310、ai Ay 193262、ee Ee 193267、
  igh Aye 193269、oa Ohh 193285、oo Ooo 193309、oo2 oo 193319、ar Arr 193307、
  ur Err 193304、ow Oww 193308、oi Oy 193313、ue Ewe 193271
- 這個音檔包沒有 b、or、air、ear，這四個另外處理（見下面）。
- 原始檔名對應哪個音是照檔名判斷的，沒有逐一聽過確認。

如果這個遊戲之後要收費或放廣告，這些檔案必須換掉。

## b 的音（`public/audio/letters/b.wav`）

- 來源：Freesound「[b] - Voiced bilabial plosive.wav」by ipapronunciations，CC0（公眾領域）
  <https://freesound.org/people/ipapronunciations/sounds/640377/>
  原始試聽檔在 `raw-audio/freesound-ipa/b.mp3`
- 原始錄音念的是 [ba aba]；`scripts/import-onset.mjs` 只留第一個音節開頭約 0.13 秒並淡出，
  當作單獨的 b。和其他字母音不是同一位錄音者，切出來的效果沒有聽過確認。

## or、air、ear（`public/audio/letters/or.wav` 等）

找不到單獨的真人錄音。這三個音本身就是英文字，所以用 Windows 語音合成直接念
「or」「air」「ear」當暫用檔（`scripts/gen-audio.ps1`）。

## 其他音檔

單字和中文語音都是用 Windows 內建語音合成的暫用檔（`scripts/gen-audio.ps1`），
正式版要換成真人錄音或逐一聽過確認。

## 句子錄音（`public/audio/sentences/`）

用開源語音模型 Kokoro-82M 產生（[hexgrad/Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)，
模型與聲音檔 **Apache 2.0**，可商用），透過 kokoro-onnx 在本機跑，聲音「af_heart」（美式女聲）、速度 0.9。
產生方式：`scripts/gen-sentence-audio.py`（在 WSL 的 ~/tts/venv 執行）。句子本身是人工撰寫的（`scripts/sentences.txt`）。

## 5000 個基礎單字（`src/data/vocab.json`）

- 來源：ECDICT（skywind3000），MIT 授權 <https://github.com/skywind3000/ECDICT>
  取詞頻最前面的字，音標與中文解釋來自該字典（音標是字典的國際音標，不是 KK）。
- 最前面約 340 個字是 `scripts/vocab-kids.txt` 手寫的兒童常用字與中文。
- 處理：`scripts/build-vocab.mjs`（opencc-js 簡轉繁、pinyin-pro 轉注音，都只在產生資料時使用）。
- 5000 個字的中文都逐字校對過（`scripts/vocab-fixes.txt`，約 1800 筆修正；人名、縮寫等另外列在 `scripts/vocab-block.txt` 排除）。多義字只留一個小朋友最常遇到的意思。
- 單字卡上的圖：有照片的字（639 個）用照片，其餘用系統 emoji（`scripts/vocab-emoji.txt`），都沒有的就只有文字。
- 單字發音目前用裝置內建的語音合成。
- 學校基本字（`scripts/vocab-school.txt`）：教育部十二年國教英語文領綱附錄的參考字彙表裡，國中小基本 1200 字。
  第一級、第二級的分法對照屏東縣東隆國小公布的「英語單字表」第一級、第二級（各 600 字）；
  第二級表上有印英文，第一級只印中文，英文是依字母順序對回來的。詞庫沒有的 53 個字（含片語）加在 `scripts/vocab-extra.txt`。

## 圖片

單字照片共 639 張（`public/images/words/`），都是可自由使用授權的照片（公眾領域、CC0、CC BY、CC BY-SA；只有 GFDL 授權的沒有收），來源有四個：

- 英文維基百科對應條目的主圖（圖檔在 Wikimedia Commons，縮成寬 480px）。
- 中文維基百科：用單字的中文意思查條目主圖，補上英文一字多義查不到的字（一樣是 Wikimedia Commons 的圖）。
- 直接搜尋 Wikimedia Commons（優先取社群評為「優質圖片」的）：先列出還沒照片的具體名詞，每個字抓 5 張候選人工挑一張。
- Openverse（<https://openverse.org>，創用 CC 圖庫搜尋，來源多半是 Flickr）：前兩個來源沒有合適照片的具體名詞，每個字抓 5 張候選人工挑一張。

每張的作者、授權與來源頁列在 `src/data/photo-credits.json`，遊戲裡在「家長設定 → 照片來源」可以看到。挑選流程：`scripts/fetch-photos.mjs` 查詢後逐筆篩選（只留具體、看得到、適合小朋友的東西），下載後再人工逐張看過。沒有從 Google 圖片等一般搜尋結果取圖，因為那些多半有著作權。

其餘圖片與頭像用系統 emoji。

## 表情符號圖

畫面上的動物、裝飾和圖示使用 [Fluent Emoji](https://github.com/microsoft/fluentui-emoji)（Microsoft Corporation，MIT License），
由 `scripts/build-emoji.mjs` 從 `@iconify-json/fluent-emoji` 取出用到的圖，放在 `public/emoji/`。
