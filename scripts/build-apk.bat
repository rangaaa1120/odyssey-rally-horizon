@echo off
setlocal
echo ==============================================
echo Building Odyssey Rally Horizon Android (.apk)
echo ==============================================

cd /d "%~dp0\.."

if not defined JAVA_HOME (
    echo Error: Install JDK 17 and set JAVA_HOME to its installation folder.
    exit /b 1
)
if not exist "%JAVA_HOME%\bin\java.exe" (
    echo Error: JAVA_HOME does not contain bin\java.exe: %JAVA_HOME%
    exit /b 1
)
set "PATH=%JAVA_HOME%\bin;%PATH%"

if not defined ANDROID_HOME if defined ANDROID_SDK_ROOT set "ANDROID_HOME=%ANDROID_SDK_ROOT%"
if not defined ANDROID_HOME (
    if exist "%LOCALAPPDATA%\Android\Sdk" (
        set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
    )
)
if not defined ANDROID_HOME (
    echo Error: Install Android SDK and set ANDROID_HOME or ANDROID_SDK_ROOT.
    exit /b 1
)

echo Java Home: %JAVA_HOME%
echo Android SDK: %ANDROID_HOME%

echo Step 1/3: Exporting web build...
call npm.cmd run build
if %errorlevel% neq 0 (
    echo Error: Next.js export failed.
    exit /b %errorlevel%
)

echo Step 2/3: Syncing Android web assets...
if exist "android\app\src\main\assets\public" (
    rd /s /q "android\app\src\main\assets\public"
)
xcopy /e /i /y "out" "android\app\src\main\assets\public"

echo Step 3/3: Compiling Android APK...
cd android
call gradlew.bat assembleDebug
if %errorlevel% neq 0 (
    echo Error: Gradle build failed.
    cd ..
    exit /b %errorlevel%
)
cd ..

echo.
echo ==============================================
echo Android APK build complete!
echo APK location: android\app\build\outputs\apk\debug\app-debug.apk
echo ==============================================
