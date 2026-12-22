# Test only: signs and installs the package next to a pretend setup-program library, then drives it.
$ErrorActionPreference = 'Stop'
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=0881EB5E-52C0-4ABA-A280-11C1DFE20336' -CertStoreLocation Cert:\CurrentUser\My
Export-Certificate -Cert $cert -FilePath t.cer | Out-Null
Import-Certificate -FilePath t.cer -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Select-Object -Last 1
$msix = (Get-Item msix/*.msix).FullName
& $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $msix
Add-AppxPackage -Path $msix
Get-AppxPackage Pagewright.PagewrightTyping | Format-List Name, Version, PackageFamilyName, InstallLocation, SignatureKind
"DEFAULTS: txt=$((Get-ItemProperty 'Registry::HKEY_CURRENT_USER\Software\Classes\.txt' -EA SilentlyContinue).'(default)')"
Get-Item 'Registry::HKEY_CURRENT_USER\Software\Classes\.epub\OpenWithProgids', 'Registry::HKEY_CURRENT_USER\Software\Classes\.txt\OpenWithProgids' -EA SilentlyContinue | ForEach-Object { "$($_.Name): $($_.Property -join ',')" }
# The setup program's copy's folders, which the package must leave alone.
$old = "$env:APPDATA\io.github.rathernotsay21.pagewright"
New-Item -ItemType Directory -Force $old, "$env:LOCALAPPDATA\io.github.rathernotsay21.pagewright\EBWebView" | Out-Null
Set-Content "$old\library.sqlite3" 'the other copy'
node windows-test/drive.mjs
$code = $LASTEXITCODE
"OTHER COPY: $(Get-Content "$old\library.sqlite3")"
Get-ChildItem -Recurse $old, "$env:LOCALAPPDATA\io.github.rathernotsay21.pagewright" | ForEach-Object FullName
'PACKAGE FOLDER:'
Get-ChildItem -Recurse -Depth 3 "$env:LOCALAPPDATA\Packages\Pagewright.PagewrightTyping_erm2w7xfkr54t" | ForEach-Object { "$($_.FullName) $($_.Length)" }
exit $code
