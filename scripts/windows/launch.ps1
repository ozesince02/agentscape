# Starts Agentscape if it isn't running yet, then opens it in a new browser window.
# Used by the desktop shortcut (through launch.vbs, so no console window flashes).

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$port = if ($env:PORT) { $env:PORT } else { 47821 }
$url = "http://127.0.0.1:$port/"

function Show-Error([string]$message) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($message, 'Agentscape') | Out-Null
}

function Test-Running {
  try {
    $state = Invoke-RestMethod -Uri ($url + 'api/state') -TimeoutSec 1
    return $state.app -eq 'agentscape'
  } catch {
    return $false
  }
}

function Get-Browser {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe")
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe", "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe")
  $brave = @("$env:ProgramFiles\BraveSoftware\Brave-Browser\Application\brave.exe", "$env:LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe")
  $firefox = @("$env:ProgramFiles\Mozilla Firefox\firefox.exe", "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe")

  # Prefer the default browser.
  $progId = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice' -ErrorAction SilentlyContinue).ProgId
  $preferred = @()
  if ($progId -like 'ChromeHTML*') { $preferred = $chrome }
  elseif ($progId -like 'MSEdgeHTM*') { $preferred = $edge }
  elseif ($progId -like 'BraveHTML*') { $preferred = $brave }
  elseif ($progId -like 'Firefox*') { $preferred = $firefox }

  foreach ($path in ($preferred + $edge + $chrome)) {
    if ($path -and (Test-Path $path)) { return $path }
  }
  return $null
}

if (-not (Test-Running)) {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if (-not $node) {
    Show-Error "Node.js wasn't found. Install it from https://nodejs.org and try again."
    exit 1
  }
  if (-not (Test-Path (Join-Path $root 'node_modules\three'))) {
    Show-Error "Agentscape's files aren't installed yet. Open a terminal in`n$root`nand run: npm install"
    exit 1
  }
  # Runs in a minimized window on the taskbar. Closing that window stops Agentscape.
  Start-Process -FilePath $node.Source -ArgumentList 'bin\start.js' -WorkingDirectory $root -WindowStyle Minimized
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-Running) { $ready = $true; break }
  }
  if (-not $ready) {
    Show-Error "Agentscape didn't start. Open a terminal in`n$root`nand run: npm start`nto see what went wrong."
    exit 1
  }
}

$browser = Get-Browser
if ($browser -like '*firefox.exe') {
  Start-Process -FilePath $browser -ArgumentList '-new-window', $url
} elseif ($browser) {
  Start-Process -FilePath $browser -ArgumentList '--new-window', $url
} else {
  Start-Process $url
}
