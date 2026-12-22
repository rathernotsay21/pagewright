# Installs Pagewright from its Windows setup program, opens it, checks that its window appears and
# stays, then uninstalls it. Used by the Release workflow: windows-open-check.ps1 <setup.exe> <name>
# Leaves a screenshot in screens/.
param([Parameter(Mandatory)][string]$Setup, [Parameter(Mandatory)][string]$Name)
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

$folder = Join-Path $env:LOCALAPPDATA 'Pagewright'
$program = Join-Path $folder 'pagewright.exe'
# What opens .txt files must be the same afterwards: Pagewright only offers itself in Open With.
$classes = 'Registry::HKEY_CURRENT_USER\Software\Classes'
$opensText = (Get-ItemProperty "$classes\.txt" -ErrorAction SilentlyContinue).'(default)'

$install = Start-Process -FilePath (Resolve-Path $Setup) -ArgumentList '/S' -Wait -PassThru
if ($install.ExitCode -ne 0) { throw "The setup program failed with code $($install.ExitCode)" }
if (-not (Test-Path $program)) { throw "The setup program left no $program" }
if ((Get-ItemProperty "$classes\.txt" -ErrorAction SilentlyContinue).'(default)' -ne $opensText) {
  throw 'The setup program changed which app opens .txt files'
}
if ((Get-Item "$classes\.epub\OpenWithProgids").Property -notcontains 'Pagewright.Book') {
  throw "Pagewright isn't offered for .epub files"
}

$app = Start-Process -FilePath $program -PassThru
$opened = Wait-Until 60 { $app.Refresh(); $app.HasExited -or $app.MainWindowTitle -eq 'Pagewright' }
Start-Sleep -Seconds 10
New-Item -ItemType Directory -Force screens | Out-Null
Save-Screenshot (Join-Path (Resolve-Path screens) "$Name.png")
$app.Refresh()
if ($app.HasExited) { throw "Pagewright quit on $Name with code $($app.ExitCode)" }
if (-not $opened) { throw "No Pagewright window on $Name" }
$webview = Get-CimInstance Win32_Process -Filter "ParentProcessId = $($app.Id) AND Name = 'msedgewebview2.exe'"
if (-not $webview) { throw "Pagewright's window has no web view on $Name" }

$app.CloseMainWindow() | Out-Null
if (-not $app.WaitForExit(15000)) { throw "Pagewright didn't close on $Name" }

# The uninstaller carries on from a copy of itself, so it returns before it's done.
Start-Process -FilePath (Join-Path $folder 'uninstall.exe') -ArgumentList '/S' -Wait
if (-not (Wait-Until 60 { -not (Test-Path $folder) })) { throw "Uninstalling left $folder behind" }
if (Test-Path "$classes\Pagewright.Book") { throw 'Uninstalling left Pagewright in Open With' }
if (-not (Test-Path (Join-Path $env:APPDATA 'io.github.rathernotsay21.pagewright\library.sqlite3'))) {
  throw 'The library is gone after uninstalling'
}
Write-Output "Pagewright installed, opened and uninstalled on $Name"
