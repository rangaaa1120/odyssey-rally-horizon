# Package standalone Windows Desktop application
param(
    [string]$OutputName = 'dist-windows',
    [string]$ArchiveName = 'Odyssey-Rally-Horizon-Windows-x64.zip',
    [switch]$SkipStandalone
)

$projectRoot = (Get-Item $PSScriptRoot).Parent.FullName
if ($OutputName -notmatch '^dist-windows(?:-[a-z0-9-]+)?$') { throw 'Output must be a named Windows build directory.' }
if ($ArchiveName -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*\.zip$') { throw 'ArchiveName must be a simple ZIP filename.' }
$distDir = [IO.Path]::GetFullPath((Join-Path $projectRoot $OutputName))
if ((Split-Path -Parent $distDir) -ne $projectRoot) { throw 'Build output escaped the project.' }
$zipFile = [IO.Path]::GetFullPath((Join-Path $projectRoot $ArchiveName))
if ((Split-Path -Parent $zipFile) -ne $projectRoot) { throw 'Archive output escaped the project.' }
if (Test-Path -LiteralPath $zipFile) { throw "Refusing to overwrite existing release archive: $zipFile" }
$electronZip = if ($env:ODYSSEY_ELECTRON_ZIP) { $env:ODYSSEY_ELECTRON_ZIP } else { Join-Path $projectRoot 'tools\electron-v44.4.5-win32-x64.zip' }
if (-not (Test-Path -LiteralPath $electronZip)) {
    throw "Electron runtime archive not found: $electronZip. Place it in tools\ or set ODYSSEY_ELECTRON_ZIP."
}
$outDir = "$projectRoot\out"

# Build the optional LAN host alongside the game; it uses the bundled Electron Node runtime.
Push-Location $projectRoot
try { npm.cmd run lan:build; if ($LASTEXITCODE -ne 0) { throw 'LAN server build failed' } }
finally { Pop-Location }

Write-Host "===============================================" -ForegroundColor Cyan
Write-Host "Packaging Odyssey Rally Horizon Windows Desktop" -ForegroundColor Cyan
Write-Host "===============================================" -ForegroundColor Cyan

# 1. Ensure Next.js export is ready
if (-not (Test-Path "$outDir\index.html")) {
    Write-Host "Building static assets..." -ForegroundColor Yellow
    npm.cmd run build -- --webpack
    if ($LASTEXITCODE -ne 0) { throw 'Web export failed' }
}

# 2. Re-create dist-windows directory
if (Test-Path $distDir) {
    Remove-Item -Recurse -Force $distDir
}
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

# 3. Extract Electron runtime binaries
Write-Host "[1/5] Extracting Electron runtime binaries..." -ForegroundColor Cyan
Expand-Archive -Path $electronZip -DestinationPath $distDir -Force

# 4. Rename executable
Write-Host "[2/5] Renaming executable to 'Odyssey Rally Horizon.exe'..." -ForegroundColor Cyan
Rename-Item -Path "$distDir\electron.exe" -NewName "Odyssey Rally Horizon.exe"

# 5. Remove default_app.asar and create resources/app
Write-Host "[3/5] Packaging game web assets and main script..." -ForegroundColor Cyan
if (Test-Path "$distDir\resources\default_app.asar") {
    Remove-Item -Force "$distDir\resources\default_app.asar"
}

$appDir = "$distDir\resources\app"
New-Item -ItemType Directory -Force -Path "$appDir\electron" | Out-Null
Copy-Item -Path "$projectRoot\electron\main.cjs" -Destination "$appDir\electron\main.cjs" -Force
Copy-Item -Path $outDir -Destination "$appDir\out" -Recurse -Force
Copy-Item -Path "$projectRoot\lan-server" -Destination $distDir -Recurse -Force
Copy-Item -LiteralPath "$projectRoot\Start-LAN-Server.cmd", "$projectRoot\LAN-PLAY.md" -Destination $distDir -Force

$miniPkg = @{
    name = "odyssey-rally-horizon"
    version = "1.0.0"
    main = "electron/main.cjs"
} | ConvertTo-Json

Set-Content -Path "$appDir\package.json" -Value $miniPkg

# 6. Create convenient zip archive
Write-Host "[4/5] Creating standalone distribution zip archive..." -ForegroundColor Cyan
Compress-Archive -Path "$distDir\*" -DestinationPath $zipFile -Force

# 7. Create single-file self-extracting SFX executable if 7z is available
$sevenZip = "C:\Program Files\7-Zip\7z.exe"
$sevenSfx = "C:\Program Files\7-Zip\7z.sfx"
if (-not $SkipStandalone -and (Test-Path $sevenZip) -and (Test-Path $sevenSfx)) {
    Write-Host "[5/5] Building single-file portable self-extracting executable..." -ForegroundColor Cyan
    $temp7z = "$projectRoot\temp_archive.7z"
    if (Test-Path $temp7z) { Remove-Item -Force $temp7z }
    & $sevenZip a -t7z -mx=5 $temp7z "$distDir\*" | Out-Null

    $sfxConfig = ";!@Install@!UTF-8!`r`nTitle=`"ODYSSEY: Rally Horizon`"`r`nBeginPrompt=`"Do you want to extract and launch ODYSSEY: Rally Horizon?`"`r`nRunProgram=`"Odyssey Rally Horizon.exe`"`r`n;!@InstallEnd@!`r`n"
    $sfxConfigFile = "$projectRoot\sfx_config.txt"
    Set-Content -Path $sfxConfigFile -Value $sfxConfig -Encoding OEM

    $singleExe = "$projectRoot\Odyssey-Rally-Horizon-Standalone.exe"
    if (Test-Path $singleExe) { throw "Refusing to overwrite existing standalone build: $singleExe" }
    cmd /c "copy /b `"$sevenSfx`" + `"$sfxConfigFile`" + `"$temp7z`" `"$singleExe`"" | Out-Null

    Remove-Item -Force $temp7z -ErrorAction SilentlyContinue
    Remove-Item -Force $sfxConfigFile -ErrorAction SilentlyContinue
}

Write-Host "===============================================" -ForegroundColor Green
Write-Host "SUCCESS! Windows Desktop App created at:" -ForegroundColor Green
Write-Host "Executable folder: $distDir\Odyssey Rally Horizon.exe" -ForegroundColor White
Write-Host "Standalone .exe:   $projectRoot\Odyssey-Rally-Horizon-Standalone.exe" -ForegroundColor White
Write-Host "Zip Archive:       $zipFile" -ForegroundColor White
Write-Host "===============================================" -ForegroundColor Green
