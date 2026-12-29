@echo off
title K1 San Diego practice sim
cd /d "%~dp0ffb"
set CSC=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe
if not exist FfbServer.exe goto build
for /f %%i in ('dir /b /o:d FfbServer.exe FfbServer.cs') do set NEWEST=%%i
if /i "%NEWEST%"=="FfbServer.cs" goto build
goto run
:build
echo Setting up (first run only)...
"%CSC%" /nologo /optimize+ /platform:x64 /out:FfbServer.exe /r:System.Windows.Forms.dll FfbServer.cs
if errorlevel 1 (
  echo.
  echo The force feedback helper could not be built. Opening the sim without it.
  start "" "%~dp0index.html"
  pause
  exit /b 1
)
:run
"%~dp0ffb\FfbServer.exe" %*
