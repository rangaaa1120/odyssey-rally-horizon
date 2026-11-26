param([string]$Apk = 'Odyssey-Rally-Horizon.apk')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$project = (Get-Item $PSScriptRoot).Parent.FullName
$apkPath = [IO.Path]::GetFullPath((Join-Path $project $Apk))
$manifest = Get-Content -LiteralPath (Join-Path $project 'public/content-manifest.json') -Raw | ConvertFrom-Json
$zip = [IO.Compression.ZipFile]::OpenRead($apkPath)
try {
    $verified = 0
    foreach ($asset in @($manifest.materials) + @($manifest.audio)) {
        $name = 'assets/public' + $asset.url
        $entry = $zip.GetEntry($name)
        if (-not $entry -or $entry.Length -ne $asset.bytes) { throw "Missing/wrong-sized bundled asset: $name" }
        $stream = $entry.Open()
        $hasher = [Security.Cryptography.SHA256]::Create()
        try { $hash = [BitConverter]::ToString($hasher.ComputeHash($stream)).Replace('-','').ToLowerInvariant() }
        finally { $stream.Dispose(); $hasher.Dispose() }
        if ($hash -ne $asset.sha256) { throw "Corrupt bundled asset: $name" }
        $verified++
    }
    $publicRoot = [IO.Path]::GetFullPath((Join-Path $project 'out'))
    $expected = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    Get-ChildItem -LiteralPath $publicRoot -Recurse -File | ForEach-Object {
        [void]$expected.Add('assets/public/' + $_.FullName.Substring($publicRoot.Length + 1).Replace('\','/'))
    }
    $webEntries = @($zip.Entries | Where-Object { $_.FullName.StartsWith('assets/public/') -and -not $_.FullName.EndsWith('/') })
    foreach ($entry in $webEntries) { if (-not $expected.Contains($entry.FullName)) { throw "Stale bundled output: $($entry.FullName)" } }
    foreach ($name in $expected) { if (-not $zip.GetEntry($name)) { throw "Missing export entry: $name" } }
    if (@($webEntries.FullName | Select-Object -Unique).Count -ne $webEntries.Count) { throw 'Duplicate ZIP entries.' }
    [pscustomobject]@{APK=$apkPath;Bytes=(Get-Item -LiteralPath $apkPath).Length;MiB=[Math]::Round((Get-Item -LiteralPath $apkPath).Length/1MB,3);VerifiedContentAssets=$verified;WebEntries=$webEntries.Count;StaleEntries=0;DuplicateEntries=0} | ConvertTo-Json
} finally { $zip.Dispose() }
