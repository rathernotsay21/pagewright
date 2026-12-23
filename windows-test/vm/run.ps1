# Test only: runs inside the Windows 10 virtual machine once it has installed itself.
$share = '\\host.lan\Data'
for ($i = 0; $i -lt 60 -and -not (Test-Path $share); $i++) { Start-Sleep 5 }
Start-Transcript "$share\log.txt" -Force
function Show-WebView {
  Get-ChildItem 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients', 'HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients' -ErrorAction SilentlyContinue |
    ForEach-Object { "$($_.GetValue('name')) $($_.GetValue('pv'))" } | Out-Host
}
try {
  Get-ComputerInfo -Property OsName, OsVersion, WindowsVersion | Out-String | Write-Host
  Show-WebView
  $t = Get-Date
  Start-Process (Get-Item C:\OEM\*-setup.exe).FullName -ArgumentList /S -Wait
  Write-Host "Installed in $(((Get-Date) - $t).TotalSeconds) s"
  Show-WebView
  $env:TEST_OUT = 'C:\screens'
  $env:VM = '1'
  $env:ONLY = 'vietnamese'; $env:OPENKEY = 'C:\OEM\openkey\OpenKey64.exe'
  $env:UNIKEY = 'C:\OEM\unikey\UniKeyNT.exe'
  $list = New-WinUserLanguageList en-US; foreach ($l in 'vi-VN', 'zh-CN', 'ja-JP', 'ko-KR') { $list.Add($l) }; Set-WinUserLanguageList $list -Force
  Get-WinUserLanguageList | ForEach-Object { "$($_.LanguageTag) $($_.InputMethodTips)" } | Out-Host
  Set-Location C:\OEM\test
  foreach ($s in 'ime.mjs') { & C:\OEM\node.exe $s 2>&1 | Out-Host; Get-Process pagewright, UniKeyNT -ErrorAction SilentlyContinue | Stop-Process; Start-Sleep 3 }
  Copy-Item C:\screens $share -Recurse -Force
} catch { $_ | Out-String | Write-Host }
Stop-Transcript
New-Item "$share\done" -Force | Out-Null
