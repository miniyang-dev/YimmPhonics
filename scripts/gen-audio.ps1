# 用 Windows 內建語音（SAPI）依 src/data/phonics.json 產生「暫用」音檔到 public/audio。
# 這只是讓雛形有聲音可測；字母音一定要逐個聽過，不準的換成真人錄音（同檔名覆蓋即可）。
# 用法：powershell -ExecutionPolicy Bypass -File scripts/gen-audio.ps1 [-Force]
param([switch]$Force)

Add-Type -AssemblyName System.Speech
$root = Split-Path $PSScriptRoot -Parent
$data = Get-Content (Join-Path $root 'src/data/phonics.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$out = Join-Path $root 'public/audio'
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)

function Save-Speech([string]$path, [string]$ssml) {
  if ((Test-Path $path) -and -not $Force) { Write-Host "skip  $path"; return }
  $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
  try {
    $s.SetOutputToWaveFile($path, $fmt)
    $s.SpeakSsml($ssml)
    Write-Host "wrote $path"
  } finally { $s.Dispose() }
}
function Ssml([string]$lang, [string]$body) {
  "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$lang'>$body</speak>"
}

foreach ($l in $data.letters) {
  # 有 say 的音（or、air、ear）本身就是一個字，直接念那個字比用音標合成可靠
  if ($l.say) { $body = "<prosody rate='-20%'>$($l.say)</prosody>" }
  else { $body = "<prosody rate='-20%'><phoneme alphabet='ipa' ph='$($l.ipa)'>$($l.letter)</phoneme></prosody>" }
  Save-Speech (Join-Path $out "letters/$($l.audio)") (Ssml 'en-US' $body)
}
foreach ($w in $data.words) {
  Save-Speech (Join-Path $out "words/$($w.word).wav") (Ssml 'en-US' "<prosody rate='-20%'>$($w.word)</prosody>")
}
foreach ($p in $data.prompts.PSObject.Properties) {
  Save-Speech (Join-Path $out "zh/$($p.Value.audio)") (Ssml 'zh-TW' $p.Value.text)
}
