$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$out = Join-Path $root 'portable-output'
$source = Join-Path $out 'NexusAI\NexusAI.exe'
if (!(Test-Path $source)) { throw 'Build and validate the portable app first' }
$compiler = Get-Command ISCC.exe -ErrorAction SilentlyContinue
if ($compiler) {
  $iscc = $compiler.Source
} else {
  $iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
}
if (!(Test-Path $iscc)) { throw 'Inno Setup compiler not found on runner' }
Write-Host "Inno Setup compiler: $((Get-Item $iscc).VersionInfo.FileVersion)"
& $iscc (Join-Path $PSScriptRoot 'installer.iss')
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed: $LASTEXITCODE" }
$setup = Join-Path $out 'NexusAI-Setup-x64.exe'
if (!(Test-Path $setup)) { throw 'Installer missing' }

# Test a clean per-user installation without touching any existing application.
$dest = Join-Path $env:RUNNER_TEMP ('NexusAI-install-' + [guid]::NewGuid().ToString('N'))
$profile = Join-Path $env:RUNNER_TEMP ('NexusAI-profile-' + [guid]::NewGuid().ToString('N'))
$install = Start-Process $setup -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',('/DIR="' + $dest + '"')) -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Installer exit code: $($install.ExitCode)" }
$exe = Join-Path $dest 'NexusAI.exe'
if (!(Test-Path $exe)) { throw 'Installed executable missing' }
if ((Get-FileHash $exe).Hash -ne (Get-FileHash $source).Hash) { throw 'Installed runtime differs from audited portable runtime' }
foreach ($name in @('resources/app/main.cjs','resources/app/preload.cjs','resources/app/package.json')) {
  if ((Get-FileHash (Join-Path $dest $name)).Hash -ne (Get-FileHash (Join-Path (Split-Path $source -Parent) $name)).Hash) { throw "Installed payload mismatch: $name" }
}
foreach ($run in 1..2) {
  $proc = Start-Process $exe -ArgumentList @('--force-renderer-accessibility', ('--user-data-dir="' + $profile + '"')) -PassThru
  try {
    $ready = $false
    foreach ($i in 1..60) {
      Start-Sleep -Milliseconds 500
      $proc.Refresh()
      if ($proc.HasExited) { throw 'Installed application exited during launch' }
      if ($proc.MainWindowTitle -eq 'NexusAI Desktop' -and $proc.Responding) { $ready = $true; break }
    }
    if (!$ready) { throw 'Installed application failed to open' }
    if ($run -eq 1) { & (Join-Path $PSScriptRoot 'installed-ui.ps1') -ProcessId $proc.Id }
    if (!$proc.CloseMainWindow() -or !$proc.WaitForExit(15000)) { throw 'Installed application failed to close' }
  } finally {
    if (!$proc.HasExited) { Stop-Process -Id $proc.Id -Force }
  }
}
$uninstaller = Get-ChildItem $dest -Filter 'unins*.exe' -File | Select-Object -First 1
if (!$uninstaller) { throw 'Uninstaller missing' }
$remove = Start-Process $uninstaller.FullName -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART') -Wait -PassThru
if ($remove.ExitCode -ne 0) { throw "Uninstall exit code: $($remove.ExitCode)" }
if (Test-Path $exe) { throw 'Uninstall left the application executable' }
$hash = Get-FileHash $setup -Algorithm SHA256
("$($hash.Hash.ToLower())  NexusAI-Setup-x64.exe") | Set-Content (Join-Path $out 'SHA256-INSTALLER.txt') -Encoding ascii
Write-Host 'Installer validated: installation, payload integrity, launch, restart, UI and uninstall.'
