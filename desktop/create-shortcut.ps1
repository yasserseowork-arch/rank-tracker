# Creates a "Rank Tracker" shortcut on the Desktop (run once).
# ASCII only on purpose: Windows PowerShell 5.1 reads non-ASCII script
# files as ANSI, which turns Arabic text into garbage.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = Join-Path $here 'start.cmd'
$icon = Join-Path $here 'ui\icon.ico'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Rank Tracker.lnk'

if (-not (Test-Path $target)) {
  Write-Host ""
  Write-Host "  start.cmd was not found next to this script." -ForegroundColor Red
  Write-Host ""
  exit 1
}

$sh = New-Object -ComObject WScript.Shell
$sc = $sh.CreateShortcut($lnk)
$sc.TargetPath = $target
$sc.WorkingDirectory = $here
$sc.Description = 'Google rank tracker'
if (Test-Path $icon) { $sc.IconLocation = $icon }
$sc.WindowStyle = 7
$sc.Save()

Write-Host ""
Write-Host "  Done. A 'Rank Tracker' shortcut is now on your Desktop." -ForegroundColor Green
Write-Host ""
