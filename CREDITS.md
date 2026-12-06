# 素材來源與授權

## 字母音（短母音 a、i）

`public/audio/letters/a.wav`、`public/audio/letters/i.wav`

- 來源：The Ohio State University, Intercultural English Language Programs — Interactive IPA Charts（English）
  <https://ielp.ehe.osu.edu/sep/resources/interactive-ipa-charts/>
- 作者：Audio and graphics created by Philip Neal Whitman for the Intercultural English Language
  Programs' Spoken English Program at The Ohio State University, 2023.
- 授權：Creative Commons Attribution-NonCommercial（**不可商用**；必須標示作者）
- 修改：從 PDF 內嵌音訊取出、裁掉前後靜音、調整音量（`scripts/extract-osu-letters.py`）

## 字母音（子音 s、t、p、n、m、d）

`public/audio/letters/` 底下的 s、t、p、n、m、d，原始試聽檔在 `raw-audio/freesound/`

- 來源：Freesound「English Phonemes」by margo_heston
  <https://freesound.org/people/margo_heston/packs/12249/>
  （Ss.wav 193272、Tt.wav 193273、Pp.wav 193284、Nn.wav 193280、Mm.wav 193281、D.wav 193268）
- 授權：Creative Commons Attribution-NonCommercial 4.0（**不可商用**；必須標示作者）
  <https://creativecommons.org/licenses/by-nc/4.0/>
- 修改：用試聽版 MP3 解碼、混成單聲道、只留有聲音的區段、淡入淡出、調整音量
  （`scripts/import-freesound.mjs`）

如果這個遊戲之後要收費或放廣告，這些檔案必須換掉。

## 其他音檔

單字和中文語音都是用 Windows 內建語音合成的暫用檔（`scripts/gen-audio.ps1`），
正式版要換成真人錄音或逐一聽過確認。

## 圖片

目前用系統 emoji 當單字圖片與頭像，沒有另外的圖檔。
