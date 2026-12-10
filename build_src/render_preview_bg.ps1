$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$releaseRoot = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $releaseRoot "build_src\out"
$manifest = Get-Content (Join-Path $outDir "manifest.json") -Raw -Encoding UTF8 | ConvertFrom-Json

# Layout constants (shared with build_previews.js!)
$W = 1044
$H = 636
$cols = 6
$cardW = 156
$cardH = 172
$gapX = 14
$gapY = 14
$marginX = 18
$startY = 82
$wellSize = 128

function New-RoundedPath([System.Drawing.Rectangle]$r, [int]$rad) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $rad * 2
  $p.AddArc($r.X, $r.Y, $d, $d, 180, 90)
  $p.AddArc($r.Right - $d, $r.Y, $d, $d, 270, 90)
  $p.AddArc($r.Right - $d, $r.Bottom - $d, $d, $d, 0, 90)
  $p.AddArc($r.X, $r.Bottom - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Render-PreviewTemplate([string]$mode, [string]$outFile) {
  $bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  # Background obsidian-violet gradient
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point(0, $H)),
    [System.Drawing.Color]::FromArgb(24, 20, 48),
    [System.Drawing.Color]::FromArgb(14, 12, 30))
  $g.FillRectangle($bgBrush, 0, 0, $W, $H)

  # Header title & subtitle
  $titleFont = New-Object System.Drawing.Font("Microsoft YaHei UI", 18, [System.Drawing.FontStyle]::Bold)
  $subFont   = New-Object System.Drawing.Font("Microsoft YaHei UI", 9.5, [System.Drawing.FontStyle]::Regular)
  $cnFont    = New-Object System.Drawing.Font("Microsoft YaHei UI", 9.5, [System.Drawing.FontStyle]::Bold)
  $enFont    = New-Object System.Drawing.Font("Segoe UI", 8, [System.Drawing.FontStyle]::Regular)

  $titleBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(18, 14)),
    (New-Object System.Drawing.Point(780, 14)),
    [System.Drawing.Color]::FromArgb(214, 240, 255),
    [System.Drawing.Color]::FromArgb(236, 184, 255))
  $subBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(172, 166, 218))
  $cnBrush  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(244, 240, 255))
  $enBrush  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(156, 150, 204))

  $titleText = if ($mode -eq "split") {
    "✦ GPT 娘（白紫水晶龙娘）· 18 枚动态像素鼠标光标 · Windows 发布版"
  } else {
    "✦ GPT 娘（白紫水晶龙娘）· 18 枚动态像素鼠标光标 · 透明棋盘底预览"
  }
  $subText = "64×64 / 48×48 / 32×32 三档锐利像素 · 8 帧 140ms 丝滑循环 · 含原生一键安装器 (.exe) + 三档 .ani/.cur/.inf"
  $g.DrawString($titleText, $titleFont, $titleBrush, 18, 16)
  $g.DrawString($subText, $subFont, $subBrush, 20, 50)

  $cardBrush  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 23, 52))
  $cardPen    = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(64, 56, 112), 1)
  $wellPen    = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(72, 64, 124), 1)
  $lightBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(245, 246, 250))
  $darkBrush  = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(25, 28, 42))
  $chkA       = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(234, 236, 244))
  $chkB       = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(204, 208, 222))

  $sfCenter = New-Object System.Drawing.StringFormat
  $sfCenter.Alignment = [System.Drawing.StringAlignment]::Center

  for ($i = 0; $i -lt $manifest.Count; $i++) {
    $c = $manifest[$i]
    $col = $i % $cols
    $row = [Math]::Floor($i / $cols)
    $cx = $marginX + $col * ($cardW + $gapX)
    $cy = $startY + $row * ($cardH + $gapY)

    $cardRect = New-Object System.Drawing.Rectangle($cx, $cy, $cardW, $cardH)
    $path = New-RoundedPath $cardRect 10
    $g.FillPath($cardBrush, $path)
    $g.DrawPath($cardPen, $path)
    $path.Dispose()

    $wx = $cx + [int](($cardW - $wellSize) / 2)
    $wy = $cy + 8
    if ($mode -eq "split") {
      $g.FillRectangle($lightBrush, $wx, $wy, [int]($wellSize / 2), $wellSize)
      $g.FillRectangle($darkBrush, $wx + [int]($wellSize / 2), $wy, $wellSize - [int]($wellSize / 2), $wellSize)
    } else {
      $tile = 8
      for ($ty = 0; $ty -lt $wellSize; $ty += $tile) {
        for ($tx = 0; $tx -lt $wellSize; $tx += $tile) {
          $br = if (((($tx / $tile) + ($ty / $tile)) % 2) -eq 0) { $chkA } else { $chkB }
          $g.FillRectangle($br, $wx + $tx, $wy + $ty, $tile, $tile)
        }
      }
    }
    $g.DrawRectangle($wellPen, $wx, $wy, $wellSize - 1, $wellSize - 1)

    $cnRect = New-Object System.Drawing.RectangleF($cx, ($wy + $wellSize + 5), $cardW, 18)
    $enRect = New-Object System.Drawing.RectangleF($cx, ($wy + $wellSize + 22), $cardW, 15)
    $g.DrawString("$($c.num) $($c.cn)", $cnFont, $cnBrush, $cnRect, $sfCenter)
    $g.DrawString($c.en, $enFont, $enBrush, $enRect, $sfCenter)
  }

  $bmp.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

Render-PreviewTemplate "split" (Join-Path $outDir "preview_bg_split.png")
Render-PreviewTemplate "check" (Join-Path $outDir "preview_bg_check.png")
Write-Output "Rendered preview background templates successfully."
