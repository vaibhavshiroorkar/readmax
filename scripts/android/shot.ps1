# Takes an emulator screenshot at reduced size, for reading in a Claude session.
# A full 1080x2400 capture costs about four times the tokens of a half-size one,
# and half size still shows UI text clearly.
# Tap coordinates stay in full-size pixels: multiply what you read by 1/Scale.
param(
    [Parameter(Mandatory = $true)][string]$Out,
    [double]$Scale = 0.5
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing

$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
$raw = [System.IO.Path]::GetTempFileName()
try {
    # exec-out gives the PNG bytes untouched; PowerShell pipes would mangle them.
    & cmd /c "`"$adb`" exec-out screencap -p > `"$raw`""
    if ($LASTEXITCODE -ne 0) { throw "adb screencap failed with exit code $LASTEXITCODE" }
    $src = [System.Drawing.Image]::FromFile($raw)
    try {
        $w = [int]($src.Width * $Scale)
        $h = [int]($src.Height * $Scale)
        $dst = New-Object System.Drawing.Bitmap $w, $h
        try {
            $g = [System.Drawing.Graphics]::FromImage($dst)
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.DrawImage($src, 0, 0, $w, $h)
            $g.Dispose()
            $dst.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
        } finally { $dst.Dispose() }
        Write-Output "$Out ${w}x$h (taps: multiply by $([math]::Round(1 / $Scale, 2)))"
    } finally { $src.Dispose() }
} finally {
    Remove-Item $raw -ErrorAction SilentlyContinue
}
