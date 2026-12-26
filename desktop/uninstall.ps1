# Takes Ondarco off this computer: the program, its shortcuts and what it asked of Windows. The library stays in
# %APPDATA%\Ondarco, as it was, for the day it comes back.
$folder = $PSScriptRoot
$program = Join-Path $folder 'Ondarco.exe'
if ((Split-Path $folder -Leaf) -ne 'Ondarco' -or -not (Test-Path -LiteralPath $program)) { exit 1 }

# It closes by itself, after writing down where it was.
Start-Process -FilePath $program -ArgumentList '--quit' -Wait
$limit = (Get-Date).AddSeconds(15)
while ((Get-Process -Name Ondarco -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program }) -and (Get-Date) -lt $limit) { Start-Sleep -Milliseconds 300 }

foreach ($shortcut in (Join-Path ([Environment]::GetFolderPath('Programs')) 'Ondarco.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Ondarco.lnk')) {
  Remove-Item -LiteralPath $shortcut -ErrorAction SilentlyContinue
}
# What opens with the session, in the one name the app gives itself (main/index.js).
foreach ($key in 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run') {
  Remove-ItemProperty -LiteralPath $key -Name 'fm.folio.listener' -ErrorAction SilentlyContinue
}
$links = 'HKCU:\Software\Classes\ondarco'
if ((Get-ItemProperty -LiteralPath "$links\shell\open\command" -ErrorAction SilentlyContinue).'(default)' -like "*$program*") { Remove-Item -LiteralPath $links -Recurse }
Remove-Item -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\Ondarco' -Recurse -ErrorAction SilentlyContinue
Set-Location $env:TEMP
Remove-Item -LiteralPath $folder -Recurse -Force
