# Packs the built Windows app for the Microsoft Store: windows-msix.ps1 <folder for the package>
# Run after `npm run tauri build -- --no-bundle`. The package isn't signed: the Store signs it.
param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot
$store = Join-Path $root 'src-tauri/windows/store'
$tools = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1 -ExpandProperty DirectoryName
if (-not $tools) { throw 'The Windows SDK (makeappx.exe) is missing' }

function Invoke-Tool([string]$Name) {
  & (Join-Path $tools $Name) @args | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "$Name failed with code $LASTEXITCODE" }
}

# The Store refuses versions that start with 0, and keeps the fourth number for itself. Adding one to
# the first keeps every later version higher, 1.0.0 included: 0.6.35 is 1.6.35.0 there.
$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
$major, $minor, $patch = $version.Split('.')
$storeVersion = "$([int]$major + 1).$minor.$patch.0"

$work = Join-Path ([System.IO.Path]::GetTempPath()) "pagewright-msix-$PID"
$package = Join-Path $work 'package'
New-Item -ItemType Directory -Force $package, $Out | Out-Null

$manifest = [xml](Get-Content (Join-Path $store 'AppxManifest.xml') -Raw)
$manifest.Package.Identity.Version = $storeVersion
$manifest.Save((Join-Path $package 'AppxManifest.xml'))
Copy-Item -Recurse (Join-Path $store 'Assets') $package

# Lists the pictures by size, so Windows picks the sharp ones. Without <packaging>, they stay in one
# package instead of being split up by screen scale.
$config = Join-Path $work 'priconfig.xml'
Invoke-Tool makepri.exe createconfig /cf $config /dq en-US /o
$settings = [xml](Get-Content $config -Raw)
$packaging = $settings.SelectSingleNode('//packaging')
if ($packaging) { $packaging.ParentNode.RemoveChild($packaging) | Out-Null }
$settings.Save($config)
Invoke-Tool makepri.exe new /pr $package /cf $config /mn (Join-Path $package 'AppxManifest.xml') /of (Join-Path $package 'resources.pri') /o

Copy-Item (Join-Path $root 'src-tauri/target/release/pagewright.exe') $package
Copy-Item -Recurse (Join-Path $root 'src-tauri/classics') $package

$file = Join-Path (Resolve-Path $Out) "Pagewright_${version}_x64.msix"
Invoke-Tool makeappx.exe pack /d $package /p $file /o
Remove-Item -Recurse -Force $work
Write-Output $file
