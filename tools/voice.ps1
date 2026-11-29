# Paw Shelf voice helper: Windows text-to-speech (the same voices as Windows Settings > Speech).
# Reads one JSON command per line on stdin, writes one JSON line per answer on stdout.
#   {"cmd":"list"}                                  -> {"voices":[{"name":..,"lang":..}]}
#   {"cmd":"say","text":..,"lang":"tr","out":path,"pitch":"+40%","rate":"+0%"} -> {"ok":true,"voice":..} or {"ok":false}
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$t) {
  $task = $asTask.MakeGenericMethod($t).Invoke($null, @($op))
  $null = $task.Wait(-1)
  $task.Result
}

$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$all = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices

function Esc([string]$s) { [System.Security.SecurityElement]::Escape($s) }

while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  try {
    $c = $line | ConvertFrom-Json
    if ($c.cmd -eq 'list') {
      $v = @($all | ForEach-Object { @{ name = $_.DisplayName; lang = $_.Language } })
      [Console]::Out.WriteLine((@{ voices = $v } | ConvertTo-Json -Compress -Depth 4))
    }
    elseif ($c.cmd -eq 'say') {
      $voice = $all | Where-Object { $_.Language.ToLower().StartsWith($c.lang.ToLower()) } | Select-Object -First 1
      if (-not $voice) { [Console]::Out.WriteLine('{"ok":false}'); continue }
      $synth.Voice = $voice
      $ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='$($voice.Language)'><prosody pitch='$($c.pitch)' rate='$($c.rate)'>$(Esc $c.text)</prosody></speak>"
      $stream = Await ($synth.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
      $size = [uint32]$stream.Size
      $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
      $null = Await ($reader.LoadAsync($size)) ([uint32])
      $bytes = New-Object byte[] $size
      $reader.ReadBytes($bytes)
      [System.IO.File]::WriteAllBytes($c.out, $bytes)
      [Console]::Out.WriteLine((@{ ok = $true; voice = $voice.DisplayName } | ConvertTo-Json -Compress))
    }
  } catch {
    [Console]::Out.WriteLine((@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress))
  }
}
