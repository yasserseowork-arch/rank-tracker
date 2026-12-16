# ينشئ اختصار «Rank Tracker» على سطح المكتب (شغّله مرة واحدة)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$target = Join-Path $here 'start.cmd'
$icon = Join-Path $here 'ui\icon.ico'
$desktop = [Environment]::GetFolderPath('Desktop')
$lnk = Join-Path $desktop 'Rank Tracker.lnk'

$sh = New-Object -ComObject WScript.Shell
$sc = $sh.CreateShortcut($lnk)
$sc.TargetPath = $target
$sc.WorkingDirectory = $here
$sc.Description = 'متعقّب ترتيب الكلمات المفتاحية على جوجل'
if (Test-Path $icon) { $sc.IconLocation = $icon }
$sc.WindowStyle = 7
$sc.Save()

Write-Host ""
Write-Host "  ✓ الاختصار اتعمل على سطح المكتب: Rank Tracker" -ForegroundColor Green
Write-Host ""
