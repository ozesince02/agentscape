# Creates an "Agentscape" shortcut on the desktop (npm run shortcut).
# Clicking it starts Agentscape if needed and opens it in a new browser window.

$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$root = (Resolve-Path (Join-Path $here '..\..')).Path
$icon = Join-Path $here 'agentscape.ico'

# Draw the app icon (navy tile, snowy peaks, sun) and save it as a PNG-based .ico.
if (-not (Test-Path $icon)) {
  Add-Type -AssemblyName System.Drawing
  $size = 256
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  $r = 56
  $tile = New-Object System.Drawing.Drawing2D.GraphicsPath
  $tile.AddArc(0, 0, $r * 2, $r * 2, 180, 90)
  $tile.AddArc($size - $r * 2 - 1, 0, $r * 2, $r * 2, 270, 90)
  $tile.AddArc($size - $r * 2 - 1, $size - $r * 2 - 1, $r * 2, $r * 2, 0, 90)
  $tile.AddArc(0, $size - $r * 2 - 1, $r * 2, $r * 2, 90, 90)
  $tile.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(27, 35, 64))), $tile)
  $g.SetClip($tile)

  $g.FillEllipse((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(242, 180, 90))), 172, 34, 52, 52)
  $P = { param($x, $y) New-Object System.Drawing.PointF $x, $y }
  $rock = [System.Drawing.PointF[]]@((& $P 16 212), (& $P 96 80), (& $P 128 132), (& $P 164 60), (& $P 244 212))
  $g.FillPolygon((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(123, 118, 132))), $rock)
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $g.FillPolygon($white, [System.Drawing.PointF[]]@((& $P 96 80), (& $P 121 121), (& $P 106 113), (& $P 89 126), (& $P 79 108)))
  $g.FillPolygon($white, [System.Drawing.PointF[]]@((& $P 164 60), (& $P 193 112), (& $P 174 101), (& $P 154 115), (& $P 145 92)))
  $g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(140, 154, 88))), 0, 212, $size, 44)
  $g.Dispose()

  $png = New-Object System.IO.MemoryStream
  $bmp.Save($png, [System.Drawing.Imaging.ImageFormat]::Png)
  $bytes = $png.ToArray()
  $out = [System.IO.File]::Create($icon)
  $w = New-Object System.IO.BinaryWriter $out
  $w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)          # header: icon, 1 image
  $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0) # 256x256, no palette
  $w.Write([UInt16]1); $w.Write([UInt16]32)                              # planes, bits per pixel
  $w.Write([UInt32]$bytes.Length); $w.Write([UInt32]22)                  # size, offset
  $w.Write($bytes)
  $w.Close()
  $bmp.Dispose()
}

$desktop = [Environment]::GetFolderPath('Desktop')
$lnkPath = Join-Path $desktop 'Agentscape.lnk'
$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($lnkPath)
$lnk.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
$lnk.Arguments = '"' + (Join-Path $here 'launch.vbs') + '"'
$lnk.WorkingDirectory = $root
$lnk.IconLocation = "$icon,0"
$lnk.Description = 'Open Agentscape: your Claude agents at work'
$lnk.Save()

Write-Host "Shortcut created: $lnkPath"
