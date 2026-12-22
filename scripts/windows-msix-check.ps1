# Installs the Microsoft Store package, opens it, checks that its window appears and stays, then
# uninstalls it. Used by the Microsoft Store workflow: windows-msix-check.ps1 <package.msix> <name>
# Needs an administrator, and is meant for a throwaway computer: it signs the package with a
# certificate made here and has Windows trust that. Leaves a screenshot in screens/.
param([Parameter(Mandatory)][string]$Msix, [Parameter(Mandatory)][string]$Name)
$ErrorActionPreference = 'Stop'

function Wait-Until([int]$Seconds, [scriptblock]$Test) {
  $end = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $end) {
    if (& $Test) { return $true }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Save-Screenshot([string]$Path) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $area = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = New-Object System.Drawing.Bitmap $area.Width, $area.Height
  [System.Drawing.Graphics]::FromImage($picture).CopyFromScreen($area.Location, [System.Drawing.Point]::Empty, $area.Size)
  $picture.Save($Path)
}

$work = New-Item -ItemType Directory -Force (Join-Path ([System.IO.Path]::GetTempPath()) "pagewright-check-$PID")
$signed = Copy-Item $Msix $work -PassThru
$zip = [System.IO.Compression.ZipFile]::OpenRead($signed.FullName)
$reader = New-Object System.IO.StreamReader $zip.GetEntry('AppxManifest.xml').Open()
$identity = ([xml]$reader.ReadToEnd()).Package.Identity
$zip.Dispose()

# Windows only installs a signed package whose certificate names the same publisher.
$certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject $identity.Publisher -CertStoreLocation Cert:\CurrentUser\My
$public = Join-Path $work 'check.cer'
Export-Certificate -Cert $certificate -FilePath $public | Out-Null
Import-Certificate -FilePath $public -CertStoreLocation Cert:\LocalMachine\TrustedPeople | Out-Null
$signtool = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Select-Object -Last 1
& $signtool.FullName sign /fd SHA256 /sha1 $certificate.Thumbprint $signed.FullName | Out-Host
if ($LASTEXITCODE -ne 0) { throw "Signing for the check failed with code $LASTEXITCODE" }

Add-AppxPackage -Path $signed.FullName
$package = Get-AppxPackage -Name $identity.Name
if (-not $package) { throw "The package didn't install" }

Start-Process "shell:AppsFolder\$($package.PackageFamilyName)!Pagewright"
$opened = Wait-Until 60 { $script:app = Get-Process pagewright -ErrorAction SilentlyContinue | Where-Object MainWindowTitle -eq 'Pagewright'; $script:app }
Start-Sleep -Seconds 10
New-Item -ItemType Directory -Force screens | Out-Null
Save-Screenshot (Join-Path (Resolve-Path screens) "$Name.png")
if (-not $opened) { throw "No Pagewright window on $Name" }
$app.Refresh()
if ($app.HasExited) { throw "Pagewright quit on $Name with code $($app.ExitCode)" }
if (-not $app.Path.StartsWith($package.InstallLocation)) { throw "$($app.Path) isn't the package's own copy" }
$webview = Get-CimInstance Win32_Process -Filter "ParentProcessId = $($app.Id) AND Name = 'msedgewebview2.exe'"
if (-not $webview) { throw "Pagewright's window has no web view on $Name" }
$data = Join-Path $env:LOCALAPPDATA "Packages\$($package.PackageFamilyName)\LocalState"
if (-not (Test-Path (Join-Path $data 'library.sqlite3'))) { throw "The library isn't in the package's folder, $data" }

$app.CloseMainWindow() | Out-Null
if (-not $app.WaitForExit(15000)) { throw "Pagewright didn't close on $Name" }

Remove-AppxPackage $package.PackageFullName
if (Get-AppxPackage -Name $identity.Name) { throw "The package didn't uninstall" }
Remove-Item -Recurse -Force $work
Write-Output "The Microsoft Store package installed, opened and uninstalled on $Name"
