$ErrorActionPreference = 'Stop'
# Monta o NexusAI Robo para Windows usando somente o runtime oficial do Electron e o Inno Setup,
# e testa o aplicativo aberto: a versao portatil e a instalada.
$app = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $app
node scripts/prepare.js; if ($LASTEXITCODE -ne 0) { throw 'prepare failed' }
$binary = node -p "require('electron')"; if ($LASTEXITCODE -ne 0) { throw 'Electron not installed' }
$runtime = Split-Path $binary -Parent
$out = Join-Path $app 'out'
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
$dest = Join-Path $out 'NexusAI'
New-Item -ItemType Directory -Path $dest -Force | Out-Null
Copy-Item (Join-Path $runtime '*') $dest -Recurse
$resources = Join-Path $dest 'resources'
$defaultApp = Join-Path $resources 'default_app.asar'
if (Test-Path $defaultApp) { Remove-Item $defaultApp }
$payload = Join-Path $resources 'app'
New-Item -ItemType Directory -Path $payload | Out-Null
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
@{ name = 'nexusai-robo'; productName = 'NexusAI Robo'; version = $version; main = 'main.cjs'; private = $true } |
  ConvertTo-Json | Set-Content (Join-Path $payload 'package.json') -Encoding ascii
foreach ($name in @('main.cjs', 'preload.cjs', 'core', 'ui', 'assets', 'shared')) { Copy-Item (Join-Path $app $name) $payload -Recurse }
Rename-Item (Join-Path $dest 'electron.exe') 'NexusAI.exe'

function Test-App([string]$exe, [string]$label) {
  $folder = Join-Path $out "test\$label"
  New-Item -ItemType Directory -Path $folder -Force | Out-Null
  $report = Join-Path $folder 'report.json'
  $proc = Start-Process $exe -ArgumentList ('--smoke-test="' + $report + '"') -PassThru
  $null = $proc.Handle   # sem isto o ExitCode pode vir vazio
  if (!$proc.WaitForExit(240000)) { Stop-Process -Id $proc.Id -Force; throw "$label did not finish" }
  if (!(Test-Path $report)) { throw "$label wrote no report (exit $($proc.ExitCode))" }
  Get-Content $report -Raw -Encoding utf8 | Write-Host
  if ($proc.ExitCode -ne 0) { throw "$label test failed (exit $($proc.ExitCode))" }
}

Test-App (Join-Path $dest 'NexusAI.exe') 'portatil'
$zip = Join-Path $out 'NexusAI-Robo-Portable-x64.zip'
Compress-Archive -Path (Join-Path $dest '*') -DestinationPath $zip

$iscc = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (!(Test-Path $iscc)) { throw 'Inno Setup compiler not found' }
& $iscc "/DAppVersion=$version" (Join-Path $PSScriptRoot 'installer.iss')
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed: $LASTEXITCODE" }
$setup = Join-Path $out 'NexusAI-Robo-Setup-x64.exe'
if (!(Test-Path $setup)) { throw 'Installer missing' }

# Instala numa pasta limpa, testa o aplicativo instalado e desinstala.
$target = Join-Path $env:RUNNER_TEMP ('nexus-install-' + [guid]::NewGuid().ToString('N'))
$install = Start-Process $setup -ArgumentList @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-', ('/DIR="' + $target + '"')) -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "Installer exit code: $($install.ExitCode)" }
$exe = Join-Path $target 'NexusAI.exe'
if (!(Test-Path $exe)) { throw 'Installed executable missing' }
Test-App $exe 'instalado'
$uninstaller = Get-ChildItem $target -Filter 'unins*.exe' -File | Select-Object -First 1
if (!$uninstaller) { throw 'Uninstaller missing' }
$remove = Start-Process $uninstaller.FullName -ArgumentList @('/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART') -Wait -PassThru
if ($remove.ExitCode -ne 0) { throw "Uninstall exit code: $($remove.ExitCode)" }
Start-Sleep -Seconds 2
if (Test-Path $exe) { throw 'Uninstall left the executable' }

$lines = foreach ($file in @($setup, $zip)) {
  "$((Get-FileHash $file -Algorithm SHA256).Hash.ToLower())  $([IO.Path]::GetFileName($file))"
}
$lines | Set-Content (Join-Path $out 'SHA256SUMS.txt') -Encoding ascii
Write-Host 'Portable and installed builds validated.'
