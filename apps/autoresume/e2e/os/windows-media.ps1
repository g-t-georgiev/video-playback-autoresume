<#
  Real OS media controls on Windows, for the OS e2e tests (Windows PowerShell 5.1:
  PowerShell 7 can't load WinRT types).

  -Action sessions   JSON list of the media sessions the OS knows: app, title, status.
  -Action current    JSON of the session the OS sends media keys to (or null).
  -Action pause      Pauses the session titled -Title, like the media flyout's button
                     (and like a headset button, which Windows routes the same way).
  -Action play       Plays it.
  -Action key        Presses the keyboard Play/Pause media key (VK_MEDIA_PLAY_PAUSE).
#>
param(
  [ValidateSet("sessions", "current", "pause", "play", "key")]
  [string]$Action = "sessions",
  [string]$Title = ""
)
$ErrorActionPreference = "Stop"

if ($Action -eq "key") {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class VpaMediaKey {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  const byte VK_MEDIA_PLAY_PAUSE = 0xB3;
  const uint KEYEVENTF_EXTENDEDKEY = 0x1, KEYEVENTF_KEYUP = 0x2;
  public static void PlayPause() {
    keybd_event(VK_MEDIA_PLAY_PAUSE, 0, KEYEVENTF_EXTENDEDKEY, UIntPtr.Zero);
    keybd_event(VK_MEDIA_PLAY_PAUSE, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, UIntPtr.Zero);
  }
}
"@
  [VpaMediaKey]::PlayPause()
  return
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and
  $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-Operation($operation, [Type]$type) {
  $task = $asTask.MakeGenericMethod($type).Invoke($null, @($operation))
  if (-not $task.Wait(5000)) { throw "Timed out waiting for the OS media API." }
  $task.Result
}

[void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
$propertiesType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
$manager = Wait-Operation ($managerType::RequestAsync()) $managerType

function Describe-Session($session) {
  if (-not $session) { return $null }
  $properties = Wait-Operation ($session.TryGetMediaPropertiesAsync()) $propertiesType
  [pscustomobject]@{
    app    = $session.SourceAppUserModelId
    title  = $properties.Title
    status = [string]$session.GetPlaybackInfo().PlaybackStatus
  }
}

switch ($Action) {
  "sessions" { ConvertTo-Json -Compress @($manager.GetSessions() | ForEach-Object { Describe-Session $_ }) }
  "current" { ConvertTo-Json -Compress (Describe-Session $manager.GetCurrentSession()) }
  default {
    $session = $manager.GetSessions() | Where-Object { (Describe-Session $_).title -eq $Title } | Select-Object -First 1
    if (-not $session) { throw "No media session titled '$Title'." }
    $operation = if ($Action -eq "pause") { $session.TryPauseAsync() } else { $session.TryPlayAsync() }
    if (-not (Wait-Operation $operation ([bool]))) { throw "The session refused to $Action." }
  }
}
