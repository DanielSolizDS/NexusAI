$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Push-Location (Join-Path $root 'portable')
try { $binary = node -p "require('electron')"; if ($LASTEXITCODE -ne 0) { throw 'Electron binary lookup failed' } } finally { Pop-Location }
$runtime = Split-Path $binary -Parent
$dest = Join-Path $root 'portable-output'
if (!(Test-Path (Join-Path $runtime 'electron.exe'))) { throw 'Electron runtime not installed' }
if (Test-Path $dest) { throw 'Use a clean portable-output directory' }
$app = Join-Path $dest 'NexusAI'
New-Item -ItemType Directory -Path $app -Force | Out-Null
Copy-Item (Join-Path $runtime '*') $app -Recurse
$resources = Join-Path $app 'resources'
$payload = Join-Path $resources 'app'
if (Test-Path (Join-Path $resources 'default_app.asar')) { Remove-Item (Join-Path $resources 'default_app.asar') }
New-Item -ItemType Directory -Path $payload | Out-Null
@{name='nexusai-desktop';version='0.1.0';main='main.cjs';private=$true} | ConvertTo-Json | Set-Content (Join-Path $payload 'package.json') -Encoding utf8
foreach ($name in @('main.cjs','preload.cjs','core','ui')) { Copy-Item (Join-Path $root $name) $payload -Recurse }
Get-ChildItem (Join-Path $payload 'core') -Recurse -Filter '*.test.cjs' | Remove-Item
Rename-Item (Join-Path $app 'electron.exe') 'NexusAI.exe'
$exe = Join-Path $app 'NexusAI.exe'
$profile = Join-Path $dest 'test-profile'
foreach ($run in 1..2) {
  $proc = Start-Process $exe -ArgumentList @('--force-renderer-accessibility', ('--user-data-dir="' + $profile + '"')) -PassThru
  try {
    $ready=$false
    foreach ($i in 1..60) {
      Start-Sleep -Milliseconds 500
      $proc.Refresh()
      if ($proc.HasExited) { throw 'Portable exited during launch' }
      if ($proc.MainWindowTitle -eq 'NexusAI Desktop' -and $proc.Responding) { $ready=$true; break }
    }
    if (!$ready) { throw 'Portable window failed to open' }
    if ($run -eq 1) { & (Join-Path $PSScriptRoot 'installed-ui.ps1') -ProcessId $proc.Id }
    if (!$proc.CloseMainWindow() -or !$proc.WaitForExit(15000)) { throw 'Portable failed to close' }
  } finally { if (!$proc.HasExited) { Stop-Process -Id $proc.Id -Force } }
}
$zip=Join-Path $dest 'NexusAI-Portable-x64.zip'
Compress-Archive -Path (Join-Path $app '*') -DestinationPath $zip
$hash=Get-FileHash $zip -Algorithm SHA256
("$($hash.Hash.ToLower())  NexusAI-Portable-x64.zip") | Set-Content (Join-Path $dest 'SHA256SUMS.txt') -Encoding ascii
