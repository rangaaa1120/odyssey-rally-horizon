# Refresh generated web staging only. Never delete source or player save data.
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Get-Item $PSScriptRoot).Parent.FullName)
$export = Join-Path $project 'out'
$destination = [IO.Path]::GetFullPath((Join-Path $project 'android/app/src/main/assets/public'))
$expected = $project + '\android\app\src\main\assets\public'
if ($destination -ne $expected -or -not (Test-Path -LiteralPath (Join-Path $export 'index.html'))) { throw 'Invalid generated staging/export path.' }
if (-not (Test-Path -LiteralPath (Join-Path $export 'content-manifest.json'))) { throw 'Content manifest missing from export.' }
# Unreferenced starter-template images are left in source, but not shipped.
foreach ($name in @('placeholder-logo.png','placeholder-logo.svg','placeholder-user.jpg','placeholder.jpg','placeholder.svg')) {
    $unused = Join-Path $export $name
    if (Test-Path -LiteralPath $unused) { Remove-Item -LiteralPath $unused -Force }
}
if (Test-Path -LiteralPath $destination) { Remove-Item -LiteralPath $destination -Recurse -Force }
Copy-Item -LiteralPath $export -Destination $destination -Recurse
Write-Host 'Fresh Android web staging copied from the production export.'
