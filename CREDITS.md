# 素材來源與授權

## 字母音（s、a、t、p、i、n、m、d）

`public/audio/letters/` 底下的所有檔案，原始試聽檔在 `raw-audio/freesound/`

- 來源：Freesound「English Phonemes」by margo_heston
  <https://freesound.org/people/margo_heston/packs/12249/>
  （Ss.wav 193272、Aah.wav 193265、Tt.wav 193273、Pp.wav 193284、Ih.wav 193277、
  Nn.wav 193280、Mm.wav 193281、D.wav 193268）
- 授權：Creative Commons Attribution-NonCommercial 4.0（**不可商用**；必須標示作者）
  <https://creativecommons.org/licenses/by-nc/4.0/>
- 修改：用試聽版 MP3 解碼、混成單聲道、只留有聲音的區段、淡入淡出、調整音量
  （`scripts/import-freesound.mjs`）

如果這個遊戲之後要收費或放廣告，這些檔案必須換掉。

## 其他音檔

單字和中文語音都是用 Windows 內建語音合成的暫用檔（`scripts/gen-audio.ps1`），
正式版要換成真人錄音或逐一聽過確認。

## 5000 個基礎單字（`src/data/vocab.json`）

- 來源：ECDICT（skywind3000），MIT 授權 <https://github.com/skywind3000/ECDICT>
  取詞頻最前面的字，音標與中文解釋來自該字典（音標是字典的國際音標，不是 KK）。
- 最前面約 340 個字是 `scripts/vocab-kids.txt` 手寫的兒童常用字與中文。
- 處理：`scripts/build-vocab.mjs`（opencc-js 簡轉繁、pinyin-pro 轉注音，都只在產生資料時使用）。
- 字典解釋取第一個意思，沒有逐字校對；單字發音目前用裝置內建的語音合成。

## 圖片

目前用系統 emoji 當單字圖片與頭像，沒有另外的圖檔。
