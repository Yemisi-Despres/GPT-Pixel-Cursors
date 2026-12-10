$ErrorActionPreference = "Stop"
$buildSrc = $PSScriptRoot
$releaseRoot = Split-Path -Parent $buildSrc
$outDir = Join-Path $buildSrc "out"
$zipPath = Join-Path $outDir "cursors_bundle.zip"
$exePath = Join-Path $releaseRoot "白紫水晶龙娘动态像素指针_一键安装器.exe"
$icoPath = Join-Path $outDir "app_icon.ico"
$csPath = Join-Path $buildSrc "Installer.cs"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($sz in @("64x64", "48x48", "32x32")) {
    $dir = Join-Path $releaseRoot "Windows_单档备用\$sz"
    foreach ($f in (Get-ChildItem $dir -Filter "*.ani" -File)) {
      $entryName = "$sz/$($f.Name)"
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, $f.FullName, $entryName, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
  }
  $prevDir = Join-Path $outDir "frames64\01_normal"
  for ($i = 0; $i -lt 8; $i++) {
    $fp = Join-Path $prevDir "f$i.png"
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip, $fp, "preview/f$i.png", [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $zip.Dispose()
}

$fxDir = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
$csc = Join-Path $fxDir "csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe not found at $csc" }

& $csc `
  /nologo `
  /target:winexe `
  /optimize+ `
  /utf8output `
  "/out:$exePath" `
  "/win32icon:$icoPath" `
  "/resource:$zipPath,cursors_bundle.zip" `
  "/r:$fxDir\System.Windows.Forms.dll" `
  "/r:$fxDir\System.Drawing.dll" `
  "/r:$fxDir\System.IO.Compression.dll" `
  "/r:$fxDir\System.IO.Compression.FileSystem.dll" `
  $csPath

if ($LASTEXITCODE -ne 0) { throw "csc.exe compilation failed with exit code $LASTEXITCODE" }

$info = Get-Item $exePath
Write-Output ("Built EXE: {0} ({1:N0} bytes)" -f $info.FullName, $info.Length)

# Run non-destructive self-test
$proc = Start-Process -FilePath $exePath -ArgumentList "--self-test" -Wait -PassThru -NoNewWindow
Write-Output ("EXE --self-test exit code: " + $proc.ExitCode)
if ($proc.ExitCode -ne 0) { exit $proc.ExitCode }
