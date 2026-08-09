$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$stockfishDir = Join-Path $projectRoot "vendor\stockfish-18"
$provenance = Get-Content -Raw (Join-Path $stockfishDir "PROVENANCE.json") | ConvertFrom-Json
$executable = Join-Path $stockfishDir "stockfish-windows-x86-64-avx2.exe"

if ((Test-Path -LiteralPath $executable) -and ((Get-FileHash -Algorithm SHA256 -LiteralPath $executable).Hash.ToLowerInvariant() -eq $provenance.executableSha256)) {
  Write-Output "Stockfish 18 already present and verified."
  exit 0
}

$temporaryRoot = Join-Path ([IO.Path]::GetTempPath()) ("chess-ultimate-stockfish-" + [guid]::NewGuid().ToString("N"))
$archive = Join-Path $temporaryRoot $provenance.distribution
$expanded = Join-Path $temporaryRoot "expanded"

try {
  New-Item -ItemType Directory -Path $expanded -Force | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri $provenance.downloadUrl -OutFile $archive
  $archiveHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
  if ($archiveHash -ne $provenance.distributionSha256) { throw "Stockfish archive checksum mismatch." }

  Expand-Archive -LiteralPath $archive -DestinationPath $expanded -Force
  $candidate = Get-ChildItem -LiteralPath $expanded -Recurse -File -Filter "stockfish-windows-x86-64-avx2.exe" | Select-Object -First 1
  if (-not $candidate) { throw "Stockfish executable was not present in the pinned archive." }
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $candidate.FullName).Hash.ToLowerInvariant() -ne $provenance.executableSha256) { throw "Stockfish executable checksum mismatch." }

  Copy-Item -LiteralPath $candidate.FullName -Destination $executable -Force
  Write-Output "Fetched and verified Stockfish 18."
}
finally {
  $resolvedTemporaryRoot = [IO.Path]::GetFullPath($temporaryRoot)
  if ($resolvedTemporaryRoot.StartsWith([IO.Path]::GetFullPath([IO.Path]::GetTempPath()), [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $resolvedTemporaryRoot)) {
    Remove-Item -LiteralPath $resolvedTemporaryRoot -Recurse -Force
  }
}
