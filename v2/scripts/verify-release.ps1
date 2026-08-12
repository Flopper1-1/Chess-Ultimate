param([switch]$RequireSignature)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$packageDirectory = Join-Path $root 'dist-pkg'
$checksumFile = Join-Path $packageDirectory 'SHA256SUMS.txt'

foreach ($line in Get-Content -LiteralPath $checksumFile) {
    if ($line -notmatch '^([0-9A-F]{64})  (.+)$') { throw "Invalid checksum line: $line" }
    $file = Join-Path $packageDirectory $Matches[2]
    if (-not (Test-Path -LiteralPath $file)) { throw "Missing release file: $file" }
    $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    if ($actual -ne $Matches[1]) { throw "Checksum mismatch: $file" }
}

$client = Join-Path $packageDirectory 'ChessUltimate-v2.0.0-win64.zip'
$temporary = Join-Path ([System.IO.Path]::GetTempPath()) ("chess-ultimate-verify-" + [guid]::NewGuid())
try {
    New-Item -ItemType Directory -Path $temporary | Out-Null
    Expand-Archive -LiteralPath $client -DestinationPath $temporary
    $executable = Get-ChildItem -LiteralPath $temporary -Filter 'ChessUltimate.exe' -Recurse | Select-Object -First 1
    if (-not $executable) { throw 'ChessUltimate.exe is missing from the client archive' }
    $signature = Get-AuthenticodeSignature -LiteralPath $executable.FullName
    if ($RequireSignature -and $signature.Status -ne 'Valid') { throw "Invalid Authenticode signature: $($signature.Status)" }
    Write-Output "Checksums valid. Authenticode status: $($signature.Status)."
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Recurse -Force }
}
