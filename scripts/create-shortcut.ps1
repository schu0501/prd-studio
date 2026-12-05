$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$vbsPath = Join-Path $root 'PRD-Studio.vbs'
$iconPath = Join-Path $root 'public\prd-studio.ico'
$desktopDir = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktopDir 'PRD Studio.lnk'

$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = "$env:WINDIR\System32\wscript.exe"
$shortcut.Arguments = "`"$vbsPath`""
$shortcut.WorkingDirectory = $root
if (Test-Path $iconPath) {
  $shortcut.IconLocation = "$iconPath,0"
}
$shortcut.Description = 'PRD Studio — 本地可视化 PRD 原型与标注工作台'
$shortcut.Save()

Write-Output "SHORTCUT_CREATED=$shortcutPath"
