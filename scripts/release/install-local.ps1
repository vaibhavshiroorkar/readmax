# Installs a published Readmax release on this PC: the last release step.
# Usage: powershell -File scripts/release/install-local.ps1 0.4.35
param([Parameter(Mandatory)][string]$Version)
$ErrorActionPreference = "Stop"
$Version = $Version.TrimStart("v")

$installDir = Join-Path $env:LOCALAPPDATA "ReadMax"
$exe = Join-Path $installDir "readmax.exe"
$setupName = "Readmax_${Version}_x64-setup.exe"
$download = Join-Path $env:TEMP "readmax-install-$Version"

# Debug builds are also called readmax.exe; only the installed one counts.
function Get-InstalledReadmax {
  Get-Process readmax -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -eq $exe }
}

if (Test-Path $download) { Remove-Item -Recurse -Force $download }
New-Item -ItemType Directory $download | Out-Null
gh release download "v$Version" -R vaibhavshiroorkar/readmax-releases `
  -p $setupName -D $download
if ($LASTEXITCODE -ne 0) { throw "Could not download $setupName" }

$wasRunning = [bool](Get-InstalledReadmax)
# The installer closes a running Readmax itself in silent mode.
$setup = Start-Process (Join-Path $download $setupName) -ArgumentList "/S" `
  -Wait -PassThru
if ($setup.ExitCode -ne 0) { throw "Installer exited with $($setup.ExitCode)" }

$installed = (Get-Item $exe).VersionInfo.ProductVersion
if ($installed -ne $Version) {
  throw "Installed version is $installed, expected $Version"
}
Remove-Item -Recurse -Force $download
Write-Output "Readmax $installed is installed."

if ($wasRunning -and -not (Get-InstalledReadmax)) {
  Start-Process $exe
  Write-Output "Readmax was open, so it was started again."
}
