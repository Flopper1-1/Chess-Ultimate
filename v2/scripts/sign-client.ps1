param(
    [Parameter(Mandatory = $true)][ValidatePattern('^[0-9A-Fa-f ]{40,}$')][string]$CertificateThumbprint,
    [string]$TimestampUrl = 'http://timestamp.digicert.com'
)

$ErrorActionPreference = 'Stop'
$thumbprint = $CertificateThumbprint.Replace(' ', '').ToUpperInvariant()
$certificate = Get-ChildItem Cert:\CurrentUser\My,Cert:\LocalMachine\My |
    Where-Object Thumbprint -eq $thumbprint | Select-Object -First 1
if (-not $certificate) { throw "Code-signing certificate not found: $thumbprint" }
if ($certificate.NotAfter -le (Get-Date)) { throw 'Code-signing certificate has expired' }
if (-not ($certificate.EnhancedKeyUsageList.ObjectId.Value -contains '1.3.6.1.5.5.7.3.3')) { throw 'Certificate is not valid for code signing' }

$signtool = Get-Command signtool.exe -ErrorAction Stop
$buildDirectory = 'C:\Temp\ChessUltimateV2Build\ChessUltimate-win32-x64'
$executable = Join-Path $buildDirectory 'ChessUltimate.exe'
if (-not (Test-Path -LiteralPath $executable)) { throw "Build first; missing $executable" }
& $signtool.Source sign /sha1 $thumbprint /fd SHA256 /tr $TimestampUrl /td SHA256 $executable
if ($LASTEXITCODE) { throw "signtool exited with $LASTEXITCODE" }
$signature = Get-AuthenticodeSignature -LiteralPath $executable
if ($signature.Status -ne 'Valid') { throw "Signature verification failed: $($signature.Status)" }

$root = Split-Path -Parent $PSScriptRoot
$archive = Join-Path $root 'dist-pkg\ChessUltimate-v2.0.0-win64.zip'
Compress-Archive -Path (Join-Path $buildDirectory '*') -DestinationPath $archive -Force
$clientHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash
$checksumFile = Join-Path $root 'dist-pkg\SHA256SUMS.txt'
$lines = Get-Content -LiteralPath $checksumFile | Where-Object { $_ -notmatch 'ChessUltimate-v2\.0\.0-win64\.zip$' }
@("$clientHash  ChessUltimate-v2.0.0-win64.zip") + $lines | Set-Content -LiteralPath $checksumFile -Encoding ascii
& (Join-Path $PSScriptRoot 'verify-release.ps1') -RequireSignature
Write-Output "Signed, repackaged, and verified: $archive"
